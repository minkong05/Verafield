import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, clearSession, getSession, households, login, me, mills, plots, rule, type Session } from "./api";
import { cacheHouseholds, cacheMills, cachePlots, cacheRule, cachedHouseholds, cachedMills, cachedPlots, cachedRules, listOutbox, queue, saveItem, serverId } from "./store";
import { syncOutbox } from "./sync";
import CaptureForms from "./CaptureForms";
import OutboxRow from "./OutboxRow";
import type { HouseholdCreate, HouseholdSummary, LandType, Mill, OutboxItem, PlotRecord, UUID, User } from "./types";

const SABAH: LandType[] = ["native_title", "country_lease", "field_register", "leased", "untransferred_inheritance", "scheme_land"];
const SARAWAK: LandType[] = ["provisional_lease", "native_customary_rights", "leased", "untransferred_inheritance", "scheme_land"];
const MILL_KEY = "tapak.field.mill";

export default function App() {
  const [session, setSession] = useState<Session | null>(getSession);
  const [user, setUser] = useState<User | null>(null);
  const [millList, setMillList] = useState<Mill[]>([]);
  const [millId, setMillId] = useState<UUID>(localStorage.getItem(MILL_KEY) ?? "");
  const editorRef = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState<OutboxItem | null>(null);
  const [items, setItems] = useState<OutboxItem[]>([]);
  const [householdList, setHouseholdList] = useState<HouseholdSummary[]>([]);
  const [selectedHouseholdId, setSelectedHouseholdId] = useState<UUID>("");
  const [plotList, setPlotList] = useState<PlotRecord[]>([]);
  const [rulesCount, setRulesCount] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [lastSync, setLastSync] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setMillList(await cachedMills());
    setRulesCount((await cachedRules()).length);
    if (millId) { setItems(await listOutbox(millId)); setHouseholdList(await cachedHouseholds(millId)); }
  }, [millId]);

  useEffect(() => {
    if (editing) editorRef.current?.focus();
  }, [editing]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const change = () => setOnline(navigator.onLine);
    window.addEventListener("online", change); window.addEventListener("offline", change);
    return () => { window.removeEventListener("online", change); window.removeEventListener("offline", change); };
  }, []);
  useEffect(() => {
    if (!session || !navigator.onLine) return;
    me().then(setUser).catch((error: unknown) => { if (error instanceof ApiError && error.status === 401) { clearSession(); setSession(null); } });
    mills().then(async (values) => { await cacheMills(values); await refresh(); }).catch(() => {});
  }, [session, refresh]);
  useEffect(() => {
    if (!millId || !session || !online) return;
    households(millId).then(async (values) => { await cacheHouseholds(values); await refresh(); }).catch(() => {});
  }, [millId, session, online, refresh]);
  useEffect(() => {
    let active = true;
    if (!selectedHouseholdId) { setPlotList([]); return; }
    (async () => {
      const mapped = await serverId(selectedHouseholdId);
      if (mapped && session && online) {
        try { await cachePlots(await plots(millId, mapped)); } catch { /* cached plots remain available */ }
      }
      const cached = await cachedPlots(millId, mapped ?? selectedHouseholdId);
      if (active) setPlotList(cached);
    })();
    return () => { active = false; };
  }, [selectedHouseholdId, millId, session, online, items]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const data = new FormData(event.currentTarget);
    try {
      const next = await login(String(data.get("email")), String(data.get("password")));
      const principal = await me();
      if (principal.role !== "admin") { clearSession(); setMessage("Field evidence collection requires a TAPAK admin account."); return; }
      setUser(principal); setSession(next);
      const values = await mills(); await cacheMills(values); await refresh();
    } catch (error) { clearSession(); setMessage(error instanceof Error ? error.message : "Unable to sign in."); }
    finally { setBusy(false); }
  }

  async function cacheAllRules() {
    setBusy(true); setMessage("");
    let count = 0;
    try {
      for (const [state, types] of [["sabah", SABAH], ["sarawak", SARAWAK]] as const) for (const type of types) {
        try { await cacheRule(await rule(state, type)); count++; }
        catch (error) { if (!(error instanceof ApiError && error.status === 404)) throw error; }
      }
      await refresh(); setMessage(`Cached ${count} land rules for offline use.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not cache rules."); }
    finally { setBusy(false); }
  }

  async function addHousehold(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget; const data = new FormData(form);
    const payload: HouseholdCreate = { name: String(data.get("name")), postal_address: String(data.get("postal_address")), email: String(data.get("email")), district: String(data.get("district")) };
    const edit = editing?.kind === "household" ? editing : null;
    const localId = edit?.localHouseholdId ?? crypto.randomUUID();
    if (edit?.status === "synced" || edit?.status === "conflict" || edit?.correction) {
      const reason = String(data.get("reason") ?? "").trim();
      if (!reason) { setMessage("Enter a reason for the correction."); return; }
      if (edit.correction && edit.status !== "synced") {
        await saveItem({ ...edit, payload, status: "queued", error: undefined, correction: { ...edit.correction, reason } });
      } else {
        await queue(millId, "household", localId, payload, undefined, { reason, sourceId: edit.correction?.sourceId ?? edit.id });
      }
    } else if (edit) {
      await saveItem({ ...edit, payload, status: "queued", error: undefined });
    } else {
      await queue(millId, "household", localId, payload);
    }
    setEditing(null);
    setSelectedHouseholdId(localId);
    form.reset(); await refresh(); setMessage("Household saved to the outbox on this device.");
  }

  async function sync() {
    setBusy(true); setMessage("");
    try {
      const before = await listOutbox(millId);
      await syncOutbox(millId);
      const after = await listOutbox(millId);
      const syncedBefore = new Set(before.filter((item) => item.status === "synced").map((item) => item.id));
      const synced = after.filter((item) => item.status === "synced" && !syncedBefore.has(item.id));
      const needsAttention = after.filter((item) => item.status === "error" || item.status === "conflict");
      const waiting = after.filter((item) => item.status === "queued" || item.status === "syncing");
      setLastSync(new Date().toLocaleTimeString());
      setMessage(`${synced.length} sent · ${needsAttention.length} need attention · ${waiting.length} waiting`);
      try { await cacheHouseholds(await households(millId)); }
      catch { setMessage((summary) => `${summary}. Could not refresh households.`); }
    }
    catch (error) {
      if (error instanceof ApiError && error.status === 401) setSession(null);
      setMessage(error instanceof ApiError && error.status === 401
        ? "Sign in again to sync. Your records are saved on this device."
        : error instanceof Error ? error.message : "Sync failed.");
    }
    finally { await refresh(); setBusy(false); }
  }

  const selected = millList.find((mill) => mill.id === millId);
  const localHouseholds = items.filter((item) => item.kind === "household" && !item.correction);
  const allHouseholds = [
    ...localHouseholds.map((item) => ({ id: item.localHouseholdId, name: (item.payload as HouseholdCreate).name, district: (item.payload as HouseholdCreate).district, status: item.status })),
    ...householdList.filter((item) => !localHouseholds.some((local) => local.serverId === item.household_id)).map((item) => ({ id: item.household_id, name: item.name, district: item.district, status: item.status })),
  ];
  const selectedHousehold = allHouseholds.find((item) => item.id === selectedHouseholdId);

  if (!session) return <main className="shell"><h1>TAPAK Field Collector</h1><p>Sign in online to prepare this device for offline field work.</p><form onSubmit={signIn}><label>Email<input name="email" type="email" required /></label><label>Password<input name="password" type="password" required /></label><button disabled={busy || !online}>Sign in</button></form>{message && <p role="alert">{message}</p>}</main>;
  if (user?.role === "mill_user") return <main className="shell"><h1>Admin access required</h1><button onClick={() => { clearSession(); setSession(null); setUser(null); }}>Sign out</button></main>;
  return <main className="shell">
    <header><div><p className="eyebrow">TAPAK</p><h1>Field Collector</h1><p>{session.email} · {online ? "Online" : "Offline"}</p></div><button className="secondary" onClick={() => { clearSession(); setSession(null); setUser(null); }}>Sign out</button></header>
    <section><h2>Mill</h2><label>Select a mill<select value={millId} onChange={(event) => { localStorage.setItem(MILL_KEY, event.target.value); setMillId(event.target.value); setSelectedHouseholdId(""); setEditing(null); }}><option value="">Select…</option>{millList.filter((mill) => mill.is_active).map((mill) => <option value={mill.id} key={mill.id}>{mill.name}</option>)}</select></label><p>{selected ? `${selected.name} · ${selected.state}` : "Connect online to cache mills, then choose one."}</p></section>
    <section><h2>Offline preparation</h2><p>{rulesCount} land rules cached.</p><button onClick={cacheAllRules} disabled={!online || busy || !millId}>Cache Sabah & Sarawak rules</button></section>
    {millId && <><section><h2>Households</h2><div className="household-list">{allHouseholds.map((household) => <button key={household.id} type="button" className={selectedHouseholdId === household.id ? "active" : "secondary"} onClick={() => setSelectedHouseholdId(household.id)}><strong>{household.name}</strong><small>{household.district} · {household.status}</small></button>)}</div>{allHouseholds.length === 0 && <p>No households yet.</p>}</section>
    {editing?.kind !== "household" && <section>
      <h2>New household</h2>
      <HouseholdForm onSubmit={addHousehold} />
    </section>}
    {selectedHousehold && <section><div className="section-heading"><div><h2>{selectedHousehold.name}</h2><p>{selectedHousehold.district} · {selectedHousehold.status}</p></div></div><CaptureForms millId={millId} householdId={selectedHouseholdId} email={session.email} items={items} plots={plotList} onSaved={refresh} /></section>}
    <section>
      <h2>Sync</h2>
      <p>{items.filter((item) => item.status !== "synced").length} to send or fix{lastSync && ` · Last checked at ${lastSync}`}</p>
      <button onClick={sync} disabled={!online || busy || !!editing}>{busy ? "Syncing…" : "Sync now"}</button>
      {editing && <div className="correction-editor" ref={editorRef} tabIndex={-1} key={editing.id}>
        {editing.kind === "household" ? <HouseholdForm edit={editing} onSubmit={addHousehold} onCancel={() => setEditing(null)} /> :
          <CaptureForms millId={millId} householdId={editing.localHouseholdId} email={session.email}
            items={items} plots={[]} onSaved={refresh} edit={editing} onCancel={() => setEditing(null)} />}
      </div>}
      <ul>{items.map((item) => <OutboxRow key={item.id} item={item} onEdit={(record) => {
        if (!busy) setEditing(record);
      }} />)}</ul>
    </section></>}
    {message && <p role="status">{message}</p>}
  </main>;
}

function HouseholdForm({ edit, onSubmit, onCancel }: {
  edit?: OutboxItem;
  onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  onCancel?: () => void;
}) {
  const values = edit?.payload as HouseholdCreate | undefined;
  const needsReason = edit?.status === "synced" || edit?.status === "conflict" || !!edit?.correction;
  return <form onSubmit={onSubmit}>
    {edit && <h3>Edit household</h3>}
    {edit?.error && <p role="alert">{edit.error}</p>}
    <label>Name<input name="name" aria-invalid={edit?.invalidFields?.includes("name")} defaultValue={values?.name} required /></label>
    <label>Postal address<input name="postal_address" aria-invalid={edit?.invalidFields?.includes("postal_address")} defaultValue={values?.postal_address} required /></label>
    <label>Email<input name="email" type="email" aria-invalid={edit?.invalidFields?.includes("email")} defaultValue={values?.email} required /></label>
    <label>District<input name="district" aria-invalid={edit?.invalidFields?.includes("district")} defaultValue={values?.district} required /></label>
    {needsReason && <label>Reason for correction<textarea name="reason" maxLength={1000} required /></label>}
    {edit && <button type="button" className="secondary" onClick={onCancel}>Cancel</button>}
    <button>{needsReason ? "Save for review" : "Save household"}</button>
  </form>;
}
