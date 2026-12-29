import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, clearSession, fieldEvidence, fieldEvidenceDetail, getSession, households, login, me, mills, plots, rule, type Session } from "./api";
import {
  cacheHouseholds, cacheMills, cachePlots, cachedHouseholds, cachedMills, cachedPlots,
  cachedRules, cachedVisit, listOutbox, queue, saveItem, serverId, type OfflineVisit,
} from "./store";
import { canOpenVisit, forgetOfficer, rememberOfficer, rememberedOfficer } from "./offlineAccess";
import { prepareVisit, ruleKeys } from "./offline";
import { syncOutbox } from "./sync";
import CaptureForms from "./CaptureForms";
import FieldIcon from "./FieldIcon";
import { DraftLoader, useFormDraft } from "./DraftForm";
import type { FormDraft } from "./store";
import { evidenceNames, syncLabels } from "./OutboxRow";
import SyncWorkspace, { groupSyncItems } from "./SyncWorkspace";
import type { ExistingEvidence, HouseholdEvidence, HouseholdCreate, HouseholdSummary, Mill, OutboxItem, OutboxKind, PlotRecord, UUID, User } from "./types";

type Step = "mill" | "households" | "capture" | "sync";
const MILL_KEY = "tapak.field.mill";

export default function App() {
  const [session, setSession] = useState<Session | null>(getSession);
  const [user, setUser] = useState<User | null>(null);
  const [signingInAgain, setSigningInAgain] = useState(false);
  const [captureEdit, setCaptureEdit] = useState<OutboxItem | null>(null);
  const [captureSection, setCaptureSection] = useState<OutboxKind>();
  const [remoteEvidence, setRemoteEvidence] = useState<{ millId: UUID; evidence: HouseholdEvidence }>();
  const [evidenceVersion, setEvidenceVersion] = useState(0);
  const [accessClock, updateAccessClock] = useState(0);
  const [millList, setMillList] = useState<Mill[]>([]);
  const [millId, setMillId] = useState<UUID>(localStorage.getItem(MILL_KEY) ?? "");
  const activeMill = useRef(millId);
  const editorRef = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState<OutboxItem | null>(null);
  const [items, setItems] = useState<OutboxItem[]>([]);
  const [householdList, setHouseholdList] = useState<HouseholdSummary[]>([]);
  const [selectedHouseholdId, setSelectedHouseholdId] = useState<UUID>("");
  const [plotList, setPlotList] = useState<PlotRecord[]>([]);
  const [step, setStep] = useState<Step>(() => millId ? "households" : "mill");
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [prepared, setPrepared] = useState<{ millId: UUID; visit?: OfflineVisit; rules: number }>();
  const [appCached, setAppCached] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [loadingMills, setLoadingMills] = useState(false);
  const [loadingDirectory, setLoadingDirectory] = useState(false);
  const [directoryError, setDirectoryError] = useState("");
  const [online, setOnline] = useState(navigator.onLine);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    const [outbox, directory, visit, rules] = await Promise.all([
      listOutbox(millId), cachedHouseholds(millId), cachedVisit(millId), cachedRules(),
    ]);
    const ruleCount = ruleKeys.filter(({ state, type }) =>
      rules.some((entry) => entry.state === state && entry.land_type === type),
    ).length;
    if (activeMill.current !== millId) return;
    setItems(outbox);
    setHouseholdList(directory);
    setPrepared({ millId, visit, rules: ruleCount });
  }, [millId]);

  useEffect(() => {
    if (editing) editorRef.current?.focus();
  }, [editing]);
  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const check = () => setAppCached(Boolean(navigator.serviceWorker.controller));
    check();
    navigator.serviceWorker.addEventListener("controllerchange", check);
    return () => navigator.serviceWorker.removeEventListener("controllerchange", check);
  }, []);

  useEffect(() => {
    const change = () => setOnline(navigator.onLine);
    window.addEventListener("online", change); window.addEventListener("offline", change);
    return () => { window.removeEventListener("online", change); window.removeEventListener("offline", change); };
  }, []);
  const reloadMills = useCallback(async () => {
    setLoadingMills(true);
    try {
      const values = await mills();
      await cacheMills(values);
      setMillList(values);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setSession(null);
      setMessage("Could not refresh mills.");
    } finally {
      setLoadingMills(false);
    }
  }, []);

  useEffect(() => {
    void cachedMills().then(setMillList);
  }, []);
  useEffect(() => {
    if (!session || !online) return;
    let active = true;
    me().then((principal) => {
      if (!active) return;
      setUser(principal);
      if (principal.role === "admin") { rememberOfficer(principal); void reloadMills(); }
      else forgetOfficer();
    }).catch((error: unknown) => {
      if (active && error instanceof ApiError && error.status === 401) setSession(null);
    });
    return () => { active = false; };
  }, [session, online, reloadMills]);
  useEffect(() => {
    if (!millId || !session || !online || preparing) return;
    let active = true;
    setLoadingDirectory(true);
    setDirectoryError("");
    households(millId).then(async (values) => {
      if (!active) return;
      await cacheHouseholds(millId, values);
      if (active) await refresh();
    }).catch(() => {
      if (active) setDirectoryError("Could not refresh households.");
    }).finally(() => {
      if (active) setLoadingDirectory(false);
    });
    return () => { active = false; };
  }, [millId, session, online, refresh, preparing]);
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
      if (signingInAgain && officer && principal.id !== officer.id) {
        clearSession();
        setMessage("Sign in with the account that prepared this visit.");
        return;
      }
      rememberOfficer(principal);
      setUser(principal); setSession({ ...next, email: principal.email });
      setSigningInAgain(false);

    } catch (error) { clearSession(); setMessage(error instanceof Error ? error.message : "Unable to sign in."); }
    finally { setBusy(false); }
  }

  function chooseMill(id: UUID) {
    localStorage.setItem(MILL_KEY, id);
    if (millId !== id) {
      setItems([]);
      setHouseholdList([]);
      setPrepared(undefined);
    }
    activeMill.current = id;
    setMillId(id);
    setPlotList([]);
    setSelectedHouseholdId("");
    setDirectoryError("");
    navigate("households");
  }

  function navigate(next: Step) {
    setMessage("");
    setEditing(null);
    setCaptureEdit(null);
    setCaptureSection(undefined);
    setAdding(false);
    if (next === "households") setSearch("");
    setStep(next);
  }

  function openEvidenceList() {
    setMessage("");
    setCaptureEdit(null);
    setCaptureSection(undefined);
  }

  function backFromCapture() {
    setMessage("");
    if (captureEdit) setCaptureEdit(null);
    else if (captureSection) openEvidenceList();
    else navigate("households");
  }

  function openHousehold(id: UUID) {
    if (id !== selectedHouseholdId) setPlotList([]);
    setSelectedHouseholdId(id);
    navigate("capture");
  }

  async function prepareForField() {
    setPreparing(true);
    setMessage("");
    try {
      await prepareVisit(millId);
      await refresh();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setSession(null);
      setMessage("Download failed. Try again when connected.");
    } finally {
      setPreparing(false);
    }
  }

  async function addHousehold(event: FormEvent<HTMLFormElement>, draftKey: string) {
    event.preventDefault();
    const form = event.currentTarget; const data = new FormData(form);
    const payload: HouseholdCreate = { name: String(data.get("name")), postal_address: String(data.get("postal_address")), email: String(data.get("email")), district: String(data.get("district")) };
    const edit = editing?.kind === "household" ? editing : null;
    const localId = edit?.localHouseholdId ?? crypto.randomUUID();
    if (edit?.status === "synced" || edit?.status === "conflict" || edit?.correction) {
      const reason = String(data.get("reason") ?? "").trim();
      if (!reason) { setMessage("Enter a reason for the correction."); return; }
      if (edit.correction && edit.status !== "synced") {
        await saveItem({ ...edit, payload, status: "queued", error: undefined, correction: { ...edit.correction, reason } }, draftKey);
      } else {
        await queue(millId, "household", localId, payload, undefined, { reason, sourceId: edit.correction?.sourceId ?? edit.id }, draftKey);
      }
    } else if (edit) {
      await saveItem({ ...edit, payload, status: "queued", error: undefined }, draftKey);
    } else {
      await queue(millId, "household", localId, payload, undefined, undefined, draftKey);
    }
    setEditing(null);
    form.reset();
    await refresh();
    if (!edit) openHousehold(localId);
    setMessage("Saved on this device.");
  }

  async function sync() {
    if (!getSession()) { setSession(null); setSigningInAgain(true); return; }
    setBusy(true); setMessage("");
    try {
      const before = await listOutbox(millId);
      await syncOutbox(millId);
      const after = await listOutbox(millId);
      const syncedBefore = new Set(before.filter((item) => item.status === "synced").map((item) => item.id));
      const synced = after.filter((item) => item.status === "synced" && !syncedBefore.has(item.id));
      const { attention, waiting } = groupSyncItems(after);
      setEvidenceVersion((value) => value + 1);
      const result = [
        synced.length ? `${synced.length} sent` : "",
        attention.length ? `${attention.length} to fix` : "",
        waiting.length ? `${waiting.length} waiting` : "",
      ].filter(Boolean).join(" · ");
      setMessage(result || "Review status checked.");
      try { await cacheHouseholds(millId, await households(millId)); }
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

  const saved = prepared?.millId === millId ? prepared : undefined;
  const visit = saved?.visit;
  const readyIds = new Set(visit?.householdIds);
  const directoryReady = !!visit?.evidence && householdList.every((household) => readyIds.has(household.household_id));
  const downloaded = visit?.householdIds.length ?? 0;
  const rulesReady = saved?.rules === ruleKeys.length;
  const ready = appCached && directoryReady && rulesReady && canOpenVisit(rememberedOfficer(), visit?.access);
  const syncGroups = groupSyncItems(items);
  const pending = syncGroups.waiting.length + syncGroups.attention.length;
  const term = search.trim().toLocaleLowerCase();
  const results = allHouseholds.filter(({ name, district }) =>
    `${name} ${district}`.toLocaleLowerCase().includes(term),
  );
  const officer = rememberedOfficer();
  const access = canOpenVisit(officer, visit?.access) ? visit?.access : undefined;
  const offlineOnly = !session && Boolean(access) && Boolean(selected);
  const canUseNetwork = online && Boolean(session);
  const authorEmail = session?.email ?? officer?.email ?? "";
  const householdServerId = selectedHousehold
    ? localHouseholds.find((item) => item.localHouseholdId === selectedHousehold.id)?.serverId
      ?? (householdList.some((row) => row.household_id === selectedHousehold.id) ? selectedHousehold.id : undefined)
    : undefined;
  const currentEvidence = remoteEvidence?.millId === millId
    && remoteEvidence.evidence.household_id === householdServerId ? remoteEvidence.evidence : undefined;
  const evidence = currentEvidence ?? visit?.evidence?.find((entry) => entry.household_id === householdServerId);
  const locked = busy || preparing;
  const choosingMill = step === "mill" || !selected;
  const prepareLabel = visit ? "Update offline data" : "Prepare for offline";

  useEffect(() => { window.scrollTo(0, 0); }, [step, adding]);

  useEffect(() => {
    const expiry = Math.min(
      session ? Date.parse(session.expiresAt) : Infinity,
      access ? Date.parse(access.until) : Infinity,
    );
    if (!Number.isFinite(expiry)) return;
    function checkAccess() {
      if (session && !getSession()) setSession(null);
      if (Date.now() >= expiry) updateAccessClock((value) => value + 1);
    }
    const timer = window.setTimeout(checkAccess, Math.max(0, expiry - Date.now()) + 10);
    window.addEventListener("focus", checkAccess);
    return () => { window.clearTimeout(timer); window.removeEventListener("focus", checkAccess); };
  }, [session, access?.until, accessClock]);

  useEffect(() => {
    if (!householdServerId || !canUseNetwork) return;
    let active = true;
    fieldEvidence(millId, householdServerId).then(([result]) => {
      if (active && result) setRemoteEvidence({ millId, evidence: result });
    }).catch((error: unknown) => {
      if (active && error instanceof ApiError && error.status === 401) setSession(null);
    });
    return () => { active = false; };
  }, [millId, householdServerId, canUseNetwork, evidenceVersion]);

  async function openExistingEvidence(record: ExistingEvidence) {
    if (!householdServerId || !canUseNetwork) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await fieldEvidenceDetail(millId, householdServerId, record.kind, record.plot_id ?? undefined);
      setCaptureEdit({
        ...result, millId, kind: record.kind, status: "synced",
        localHouseholdId: selectedHousehold!.id, localPlotId: record.plot_id ?? undefined, createdAt: "",
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setSession(null);
      else setMessage("Could not open this record. Try again.");
    } finally { setBusy(false); }
  }
  const signOut = () => {
    clearSession();
    forgetOfficer();
    setSigningInAgain(false);
    setSession(null);
    setUser(null);
    navigate("mill");
  };

  if (!session && officer && millId && !prepared && !signingInAgain) {
    return <main className="shell login-shell"><p role="status">Opening saved visit…</p></main>;
  }
  if ((!session && !offlineOnly) || signingInAgain) return <main className="shell login-shell">
    <section className="field-panel">
      <h1>{signingInAgain ? "Sign in to sync" : "TAPAK Field Collector"}</h1>
      {!online && <p>{officer && visit?.access && !access ? "Offline access ended. Connect to sign in." : "Connect to sign in."}</p>}
      <form onSubmit={signIn}>
        <label>Email<input name="email" type="email" autoComplete="username" defaultValue={signingInAgain ? officer?.email : undefined} required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        <button disabled={busy || !online}>Sign in</button>
        {signingInAgain && offlineOnly && <button className="secondary" type="button" onClick={() => setSigningInAgain(false)}>Back to visit</button>}
      </form>
      {message && <p className="notice" role="alert">{message}</p>}
    </section>
  </main>;
  if (user?.role === "mill_user") return <main className="shell">
    <section className="field-panel"><h1>Admin access required</h1><button onClick={signOut}>Sign out</button></section>
  </main>;

  const notice = message && <p className="notice" role="status">{message}</p>;
  const masthead = !choosingMill && (
    <div className="field-masthead">
      <div className="field-identity">
        <span className="field-identity__mark" aria-hidden="true">T</span>
        <div>
          {selected && <strong>{selected.name}</strong>}
        </div>
      </div>
      <div className="field-tools">
        {(offlineOnly || !online || directoryError) && <span className="field-connection">
          {offlineOnly ? "Offline access" : !online ? "Offline" : "Server unavailable"}
        </span>}
        <details className="field-account">
          <summary aria-label="Account"><FieldIcon name="account" /></summary>
          <div className="field-account__menu">
            <span>{authorEmail}</span>
            {!offlineOnly && <button className="secondary" type="button" disabled={locked} onClick={() => navigate("mill")}>Change mill</button>}
            <button className="secondary" type="button" onClick={signOut} disabled={locked}>Sign out</button>
          </div>
        </details>
      </div>
    </div>
  );

  return <main className="shell field-workspace">
    {!choosingMill && step === "households" && !adding && <header className="field-hero household-hero">
      {masthead}
      <div className="field-page-heading">
        <h1 id="households-heading">Households</h1>
        <button type="button" className="field-page-add" aria-label="Add household" disabled={locked}
          onClick={() => setAdding(true)}><FieldIcon name="plus" /> Add</button>
      </div>
      <label className="household-search">
        <FieldIcon name="search" />
        <input type="search" aria-label="Search by name or district" placeholder="Search name or district"
          value={search} onChange={(event) => setSearch(event.target.value)} />
      </label>
    </header>}

    {choosingMill && <section className="field-screen mill-screen" aria-labelledby="mill-heading">
      <header className="field-hero mill-screen__intro">
        {selected ? <button type="button" className="field-back" onClick={() => navigate("households")}>
          <FieldIcon name="back" /> Back to households
        </button> : <>
          <span className="mill-screen__icon"><FieldIcon name="mill" /></span>
          <button type="button" className="field-text-button" onClick={signOut}>Sign out</button>
        </>}
        <h1 id="mill-heading">{selected ? "Change mill" : "Choose a mill"}</h1>
      </header>
      {notice}
      <ul className="field-choices" aria-label="Available mills">
        {millList.filter((mill) => mill.is_active).map((mill) => (
          <li key={mill.id}>
            <button type="button" className="field-choice" disabled={locked} onClick={() => chooseMill(mill.id)}>
              <span className="field-tile-icon"><FieldIcon name="mill" /></span>
              <span className="field-choice__body"><strong>{mill.name}</strong><small>{mill.state === "sabah" ? "Sabah" : "Sarawak"}</small></span>
              {mill.id === millId && <span className="field-choice__status">{pending ? `${pending} to sync` : "Current"}</span>}
              <FieldIcon name={mill.id === millId ? "check" : "forward"} />
            </button>
          </li>
        ))}
      </ul>
      {!millList.some((mill) => mill.is_active) && <p className="field-feedback" role="status">
        {loadingMills ? "Loading mills…" : online ? "No mills available." : "Connect to load mills."}
      </p>}
      {!millList.some((mill) => mill.is_active) && online && !loadingMills && (
        <button type="button" className="secondary" onClick={() => void reloadMills()}>Try again</button>
      )}
    </section>}

    {selected && step === "households" && (
      adding ? <section className="field-screen">
        <header className="field-hero">
          {masthead}
          <button type="button" className="field-back" onClick={() => setAdding(false)} disabled={locked}>
            <FieldIcon name="back" /> Back to households
          </button>
          <h1>Add household</h1>
        </header>
        {notice}
        <HouseholdDraft email={authorEmail} millId={millId} onSubmit={addHousehold} />
      </section> : <section className="household-screen" aria-labelledby="households-heading">
        {notice}
        <div className="visit-prep" data-ready={ready}>
          <details className="visit-prep__details">
            <summary>
              <FieldIcon name={ready ? "check" : "download"} />
              <span role="status">{preparing ? "Downloading visit…" : ready ? "Ready offline" : appCached ? "Offline visit" : "Offline reopening unavailable"}</span>
              <FieldIcon name="down" />
            </summary>
            <div className="visit-prep__body">
              {ready && access ? <>
                <p>{downloaded} {downloaded === 1 ? "household" : "households"} saved with evidence and land rules.</p>
                <p>Available until {new Date(access.until).toLocaleString()}.</p>
                {canUseNetwork && <button className="field-text-button" type="button" disabled={locked} onClick={prepareForField}>Update offline data</button>}
              </> : <p>{!appCached ? "Open the installed app or production site to prepare this device."
                : !canUseNetwork ? "Connect to download the visit." : "Download households and evidence before leaving coverage."}</p>}
            </div>
          </details>
          {!ready && appCached && canUseNetwork && <button className="secondary visit-prep__action" type="button"
            aria-label={prepareLabel} onClick={prepareForField} disabled={locked}>{visit ? "Update" : "Download"}</button>}
        </div>

        {directoryError && <p className="notice" role="status">{directoryError} Showing saved households.</p>}
        {results.length > 0 ? <ul className="household-results" aria-label="Households">
          {results.map((household) => (
            <li key={household.id}>
              <button type="button" className="household-result" disabled={locked} onClick={() => openHousehold(household.id)}>
                <span className="field-tile-icon"><FieldIcon name="households" /></span>
                <span className="household-result__identity"><strong>{household.name}</strong><small>{household.district}</small></span>
                {household.status !== "pending" && household.status !== "synced" && (
                  <small className="household-result__status">
                    {household.status in syncLabels ? syncLabels[household.status as keyof typeof syncLabels] : household.status[0].toUpperCase() + household.status.slice(1)}
                  </small>
                )}
                <FieldIcon name="forward" />
              </button>
            </li>
          ))}
        </ul> : <div className="field-empty" role="status">
          <span className="field-tile-icon"><FieldIcon name={term ? "search" : "households"} /></span>
          <p>{loadingDirectory ? "Loading households…" : term ? "No households match your search" : "No households yet"}</p>
        </div>}
      </section>
    )}

    {selected && selectedHousehold && step === "capture" && <section className="field-screen">
      <header className="field-hero">
        {masthead}
        <div className="evidence-navigation">
          <button type="button" className="breadcrumb-back" onClick={backFromCapture} disabled={locked}
            aria-label={captureEdit ? "Back to record" : captureSection ? "Back to evidence" : "Back to households"}>
            <FieldIcon name="back" />
          </button>
          <nav className="evidence-breadcrumbs" aria-label="Breadcrumb">
            <ol>
              <li><button type="button" onClick={() => navigate("households")} disabled={locked}>Households</button></li>
              <li>
                <span className="breadcrumb-separator" aria-hidden="true">/</span>
                {captureSection ? (
                  <button type="button" onClick={openEvidenceList} disabled={locked}>Evidence</button>
                ) : <span aria-current="page">Evidence</span>}
              </li>
              {captureSection && <li>
                <span className="breadcrumb-separator" aria-hidden="true">/</span>
                <span aria-current="page">{captureEdit ? "Edit record" : captureSection === "plot" ? "Plots" : evidenceNames[captureSection]}</span>
              </li>}
            </ol>
          </nav>
        </div>
        <div className="field-page-heading">
          <div><h1>{selectedHousehold.name}</h1><p>{selectedHousehold.district}</p></div>
        </div>
      </header>
      {notice}
      <CaptureForms key={selectedHousehold.id} millId={millId} householdId={selectedHousehold.id}
        email={authorEmail} items={items} plots={plotList} onSaved={refresh}
        section={captureSection} onSelectSection={setCaptureSection}
        edit={captureEdit ?? undefined} onCancel={() => setCaptureEdit(null)}
        evidence={evidence?.records} evidenceUnknown={Boolean(householdServerId) && !evidence}
        openingExisting={locked} onOpenExisting={canUseNetwork ? openExistingEvidence : undefined} />
    </section>}

    {selected && step === "sync" && (
      <SyncWorkspace masthead={masthead} groups={syncGroups} householdNames={new Map(allHouseholds.map(({ id, name }) => [id, name]))}
        online={online} offlineOnly={offlineOnly} busy={busy} locked={locked}
        message={message} onSync={sync} onSignIn={() => { setMessage(""); setSigningInAgain(true); }}
        onEditBack={() => { setEditing(null); setMessage(""); }}
        onEdit={(record) => { if (!locked) { setMessage(""); setEditing(record); } }}
        editor={editing && <div className="correction-editor" ref={editorRef} tabIndex={-1} key={editing.id}>
          <p className="muted">{allHouseholds.find(({ id }) => id === editing.localHouseholdId)?.name}</p>
          {editing.kind === "household" ? <HouseholdDraft email={authorEmail} millId={millId} edit={editing} onSubmit={addHousehold} /> :
            <CaptureForms millId={millId} householdId={editing.localHouseholdId} email={authorEmail}
              items={items} plots={[]} onSaved={refresh} edit={editing} onCancel={() => setEditing(null)} />}
        </div>}
      />
    )}

    {!choosingMill && <nav className="field-dock" aria-label="Field visit">
      <button className="field-dock__item" type="button" aria-current={step !== "sync" ? "page" : undefined}
        disabled={locked} onClick={() => navigate("households")}><FieldIcon name="households" /> Households</button>
      <button className="field-dock__item" type="button" aria-current={step === "sync" ? "page" : undefined}
        aria-label={pending ? `Sync (${pending})` : "Sync"} disabled={locked} onClick={() => navigate("sync")}>
        <FieldIcon name="sync" /> Sync{pending > 0 && <span className="field-dock__count" aria-hidden="true">{pending}</span>}
      </button>
    </nav>}
  </main>;
}

interface HouseholdFormProps {
  edit?: OutboxItem;
  onSubmit: (event: FormEvent<HTMLFormElement>, draftKey: string) => Promise<void>;
}

function HouseholdDraft({ email, millId, ...props }: HouseholdFormProps & { email: string; millId: UUID }) {
  const draftKey = JSON.stringify([email, millId, "household", props.edit?.id]);
  return <DraftLoader key={draftKey} draftKey={draftKey}>
    {(initial) => <HouseholdForm {...props} initial={initial} draftKey={draftKey} />}
  </DraftLoader>;
}

function HouseholdForm({ edit, onSubmit, initial, draftKey }: HouseholdFormProps & {
  initial?: FormDraft; draftKey: string;
}) {
  const draft = useFormDraft(draftKey, initial);
  const saving = useRef(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    saving.current = true;
    setMessage("");
    try {
      await onSubmit(event, draftKey);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save household.");
    } finally {
      saving.current = false;
    }
  }
  const values = edit?.payload as HouseholdCreate | undefined;
  const needsReason = edit?.status === "synced" || edit?.status === "conflict" || !!edit?.correction;
  return <form ref={draft.form} onSubmit={submit} onChange={() => { if (!saving.current) draft.save(); }}>
    {edit && <h3>Edit household</h3>}
    {edit?.error && <p role="alert">{edit.error}</p>}
    <label>Name<input name="name" aria-invalid={edit?.invalidFields?.includes("name")} defaultValue={draft.value("name", values?.name)} required /></label>
    <label>Postal address<input name="postal_address" aria-invalid={edit?.invalidFields?.includes("postal_address")} defaultValue={draft.value("postal_address", values?.postal_address)} required /></label>
    <label>Email<input name="email" type="email" aria-invalid={edit?.invalidFields?.includes("email")} defaultValue={draft.value("email", values?.email)} required /></label>
    <label>District<input name="district" aria-invalid={edit?.invalidFields?.includes("district")} defaultValue={draft.value("district", values?.district)} required /></label>
    {needsReason && <label>Reason for correction<textarea name="reason" defaultValue={draft.value("reason", edit?.correction?.reason)} maxLength={1000} required /></label>}
    <button>{needsReason ? "Save correction" : "Save household"}</button>
    {(message || draft.status) && <p role="status">{message || draft.status}</p>}
  </form>;
}
