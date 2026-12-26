import { useEffect, useState, type FormEvent } from "react";
import * as exifr from "exifr";
import { fixed, localDateTimeToIso, parsePolygon, polygonMetrics } from "./geo";
import { cachedRules, queue, saveItem } from "./store";
import type { ConsentRecordCreate, DocumentType, EvidenceCategory, FieldVerificationCheckCreate, GapAssessmentCreate, LabourDeclarationCreate, LandDocumentRule, LandOwnershipAssessmentCreate, LandType, MalaysiaState, OutboxItem, OutboxPayload, OutboxKind, PlotCreate, PlotRecord, UUID } from "./types";

import { evidenceNames, syncLabels } from "./OutboxRow";

const CATEGORIES: EvidenceCategory[] = ["product_quantity", "geolocation", "land_ownership", "deforestation_proof", "labour_consent", "documentation_pack"];
const TYPES: Record<MalaysiaState, LandType[]> = {
  sabah: ["native_title", "country_lease", "field_register", "leased", "untransferred_inheritance", "scheme_land"],
  sarawak: ["provisional_lease", "native_customary_rights", "leased", "untransferred_inheritance", "scheme_land"],
};
const sections: Array<[OutboxKind, string]> = [["gap", "Gap checklist"], ["land", "Land ownership"], ["labour", "Labour declaration"], ["consent", "Consent"], ["plot", "Plots"], ["field", "Field check"]];
const label = (value: string) => value.replaceAll("_", " ").replace(/^\w/, (letter) => letter.toUpperCase());
const formValue = (data: FormData, key: string) => String(data.get(key) ?? "");

interface Props { millId: UUID; householdId: UUID; email: string; items: OutboxItem[]; plots: PlotRecord[]; onSaved: () => Promise<void>; edit?: OutboxItem; onCancel?: () => void; }
export default function CaptureForms({ millId, householdId, email, items, plots, onSaved, edit, onCancel }: Props) {
  const invalid = (...fields: string[]) => fields.some((name) => edit?.invalidFields?.includes(name)) || undefined;
  const previous = edit?.payload;
  const field = edit?.kind === "field" ? previous as FieldVerificationCheckCreate : undefined;
  const labour = edit?.kind === "labour" ? previous as LabourDeclarationCreate : undefined;
  const consent = edit?.kind === "consent" ? previous as ConsentRecordCreate : undefined;
  const land = edit?.kind === "land" ? previous as LandOwnershipAssessmentCreate : undefined;
  const gap = edit?.kind === "gap" ? previous as GapAssessmentCreate : undefined;
  const plot = edit?.kind === "plot" ? previous as PlotCreate : undefined;
  const needsReason = edit?.status === "synced" || edit?.status === "conflict" || !!edit?.correction;
  const [kind, setKind] = useState<OutboxKind>(edit?.kind ?? "gap");
  const [state, setState] = useState<MalaysiaState>(land?.state ?? "sabah");
  const [landType, setLandType] = useState<LandType>(land?.land_type ?? "native_title");
  const [rules, setRules] = useState<LandDocumentRule[]>([]);
  const [polygonText, setPolygonText] = useState(plot?.polygon.map((point) => point.join(", ")).join("\n") ?? "");
  const [plotId, setPlotId] = useState<UUID>(edit?.localPlotId ?? "");
  const [checkin, setCheckin] = useState<{ lat: number; lon: number; at: string } | null>(null);
  const [photo, setPhoto] = useState<{ lat: number; lon: number; at: string } | null>(null);
  const [checkinLat, setCheckinLat] = useState(field?.gnss_checkin_lat ?? "");
  const [checkinLon, setCheckinLon] = useState(field?.gnss_checkin_lon ?? "");
  const [checkinAt, setCheckinAt] = useState(field ? toLocalInput(field.gnss_checkin_at) : "");
  const [photoLat, setPhotoLat] = useState(field?.photo_lat ?? "");
  const [photoLon, setPhotoLon] = useState(field?.photo_lon ?? "");
  const [photoAt, setPhotoAt] = useState(field ? toLocalInput(field.photo_taken_at) : "");
  const [message, setMessage] = useState("");
  const [landDispute, setLandDispute] = useState(labour?.has_land_dispute ?? false);
  useEffect(() => { cachedRules().then(setRules); }, []);
  useEffect(() => { if (edit) return; setPlotId(plots[0]?.id ?? items.find((item) => item.kind === "plot" && item.localHouseholdId === householdId)?.localPlotId ?? ""); }, [plots, items, householdId, edit]);

  const householdItems = items.filter((item) => item.localHouseholdId === householdId && !item.correction);
  const localPlots = householdItems.filter((item) => item.kind === "plot" && item.localPlotId).map((item) => ({ id: item.localPlotId!, label: `Local plot ${item.localPlotId!.slice(0, 8)}`, status: item.status }));
  const plotOptions = [...plots.map((plot, index) => ({ id: plot.id, label: `Server plot ${index + 1} · ${plot.id.slice(0, 8)}`, status: "synced" })), ...localPlots.filter((plot) => plot.status !== "synced" || plots.length === 0)];
  const rule = rules.find((entry) => entry.state === state && entry.land_type === landType);
  const existing = kind === "plot" ? false : householdItems.some((item) => item.kind === kind && (kind !== "field" || item.localPlotId === plotId || householdItems.some((plot) => plot.kind === "plot" && plot.localPlotId === item.localPlotId && plot.serverId === plotId)));

  async function persist(payload: OutboxPayload, data: FormData, localPlotId?: UUID) {
    if (!edit) {
      await queue(millId, kind, householdId, payload, localPlotId);
      return;
    }
    if ("collected_at" in payload && "collected_at" in edit.payload) {
      payload.collected_at = edit.payload.collected_at;
    }
    if (needsReason) {
      const reason = formValue(data, "reason").trim();
      if (!reason) throw new Error("Enter a reason for the correction.");
      if (edit.correction && edit.status !== "synced") {
        await saveItem({ ...edit, payload, status: "queued", error: undefined, correction: { ...edit.correction, reason } });
      } else {
        await queue(millId, kind, householdId, payload, edit.localPlotId, { reason, sourceId: edit.correction?.sourceId ?? edit.id });
      }
      return;
    }
    await saveItem({ ...edit, payload, status: "queued", error: undefined });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    const form = event.currentTarget; const data = new FormData(form);
    try {
      if (kind === "gap") {
        const payload: GapAssessmentCreate = { assessed_by: email, items: CATEGORIES.map((category) => ({ category, status: formValue(data, `status_${category}`) as GapAssessmentCreate["items"][number]["status"], notes: formValue(data, `notes_${category}`) || null })) };
        await persist(payload, data);
      } else if (kind === "land") {
        if (!rule) throw new Error("Cache the land rule for this state and tenure before recording an assessment.");
        const payload: LandOwnershipAssessmentCreate = { state, land_type: landType, assessed_by: email, documents_collected: data.getAll("documents").map(String) as DocumentType[] };
        await persist(payload, data);
      } else if (kind === "labour") {
        const payload: LabourDeclarationCreate = { labour_arrangement_description: formValue(data, "arrangement"), no_child_labour_confirmed: data.has("no_child_labour"), has_land_dispute: data.has("dispute"), land_dispute_notes: data.has("dispute") ? formValue(data, "dispute_notes") : null, signature_method: formValue(data, "signature") as LabourDeclarationCreate["signature_method"], collected_by: email, collected_at: new Date().toISOString() };
        if (payload.has_land_dispute && !payload.land_dispute_notes) throw new Error("Describe the land dispute.");
        await persist(payload, data);
      } else if (kind === "consent") {
        const last4 = formValue(data, "mykad_last4");
        if (!/^\d{4}$/.test(last4)) throw new Error("Enter only the last four MyKad digits.");
        const payload: ConsentRecordCreate = { mykad_last4: last4, credit_referral_consent_given: data.has("credit_consent"), signature_method: formValue(data, "signature") as ConsentRecordCreate["signature_method"], collected_by: email, collected_at: new Date().toISOString() };
        await persist(payload, data);
      } else if (kind === "plot") {
        const polygon = parsePolygon(polygonText);
        const payload: PlotCreate = { polygon, ...polygonMetrics(polygon), collected_by: email, collected_at: new Date().toISOString() };
        const localPlotId = edit?.localPlotId ?? crypto.randomUUID();
        await persist(payload, data, localPlotId);
        setPolygonText(""); setPlotId(localPlotId);
      } else if (kind === "field") {
        if (!plotId) throw new Error("Add or select a plot first.");
        const lat = Number(checkinLat); const lon = Number(checkinLon);
        const imageLat = Number(photoLat); const imageLon = Number(photoLon);
        if ([lat, lon, imageLat, imageLon].some((value) => !Number.isFinite(value))) throw new Error("Enter GNSS and photo coordinates.");
        const payload: FieldVerificationCheckCreate = {
          gnss_checkin_lat: fixed(lat, 6), gnss_checkin_lon: fixed(lon, 6),
          gnss_checkin_at: checkin?.at ?? (field && checkinAt === toLocalInput(field.gnss_checkin_at) ? field.gnss_checkin_at : localDateTimeToIso(checkinAt)),
          photo_lat: fixed(imageLat, 6), photo_lon: fixed(imageLon, 6),
          photo_taken_at: photo?.at ?? (field && photoAt === toLocalInput(field.photo_taken_at) ? field.photo_taken_at : localDateTimeToIso(photoAt)),
          title_area_ha: fixed(Number(formValue(data, "title_area")), 4), recorded_by: email,
        };
        await persist(payload, data, plotId);
      }
      form.reset(); await onSaved(); if (edit) onCancel?.(); setMessage("Saved on this device. Sync when online.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save this record."); }
  }

  function capturePosition() {
    if (!navigator.geolocation) { setMessage("This browser has no location access. Enter coordinates manually."); return; }
    navigator.geolocation.getCurrentPosition((position) => {
      const sample = { lat: position.coords.latitude, lon: position.coords.longitude, at: new Date(position.timestamp).toISOString() };
      if (kind === "plot") setPolygonText((current) => `${current}${current ? "\n" : ""}${fixed(sample.lon, 6)}, ${fixed(sample.lat, 6)}`);
      else { setCheckin(sample); setCheckinLat(fixed(sample.lat, 6)); setCheckinLon(fixed(sample.lon, 6)); setCheckinAt(toLocalInput(sample.at)); }
    }, (error) => setMessage(`${error.message} Enter coordinates manually.`), { enableHighAccuracy: true, timeout: 15000 });
  }

  async function readPhoto(file?: File) {
    if (!file) return;
    try {
      const [gps, meta] = await Promise.all([exifr.gps(file), exifr.parse(file, { pick: ["DateTimeOriginal"] })]);
      if (typeof gps?.latitude !== "number" || typeof gps?.longitude !== "number") { setMessage("No GPS metadata found. Enter the photo location manually."); return; }
      const at = meta?.DateTimeOriginal instanceof Date ? meta.DateTimeOriginal.toISOString() : new Date(file.lastModified).toISOString();
      setPhoto({ lat: gps.latitude, lon: gps.longitude, at });
      setPhotoLat(fixed(gps.latitude, 6)); setPhotoLon(fixed(gps.longitude, 6)); setPhotoAt(toLocalInput(at));
      setMessage("Photo location and time loaded from metadata.");
    } catch { setMessage("Could not read photo metadata. Enter location and time manually."); }
  }

  return <div className="capture">
    {!edit && <nav className="capture-tabs" aria-label="Evidence sections">{sections.map(([section, title]) => { const records = householdItems.filter((item) => item.kind === section); return <button key={section} type="button" className={kind === section ? "active" : "secondary"} onClick={() => { setKind(section); setMessage(""); }}>{title}<small>{records.length ? records.map((item) => item.resultStatus ? `${syncLabels[item.status]} · ${item.resultStatus}` : syncLabels[item.status]).join(", ") : "Not collected"}</small></button>; })}</nav>}
    <form className="capture-form" onSubmit={submit} key={`${householdId}-${kind}-${plotId}`}>
      <h3>{sections.find(([section]) => section === kind)?.[1]}</h3>
      {existing && <p className="notice">A {label(kind)} record is already in this device’s outbox. This API creates one record per household or plot.</p>}
      {kind === "gap" && CATEGORIES.map((category) => <fieldset key={category}><legend>{label(category)}</legend><label>Status<select name={`status_${category}`} defaultValue={gap?.items.find((item) => item.category === category)?.status ?? ""} required><option value="" disabled>Choose status</option><option value="present">Present</option><option value="missing">Missing</option><option value="needs_verification">Needs verification</option></select></label><label>Notes<input name={`notes_${category}`} defaultValue={gap?.items.find((item) => item.category === category)?.notes ?? ""} /></label></fieldset>)}
      {kind === "land" && <><label>State<select aria-invalid={invalid("state")} value={state} onChange={(event) => { const next = event.target.value as MalaysiaState; setState(next); setLandType(TYPES[next][0]); }}><option value="sabah">Sabah</option><option value="sarawak">Sarawak</option></select></label><label>Land type<select aria-invalid={invalid("land_type")} value={landType} onChange={(event) => setLandType(event.target.value as LandType)}>{TYPES[state].map((type) => <option key={type} value={type}>{label(type)}</option>)}</select></label>{rule ? <fieldset><legend>Documents required by {rule.rule_version}</legend>{rule.requirements.map((requirement) => <label key={requirement.document_type} className="check-label"><input type="checkbox" name="documents" value={requirement.document_type} defaultChecked={land?.documents_collected.includes(requirement.document_type)} /> {label(requirement.document_type)} <small>{requirement.is_hard_fail ? "Required for clearance" : "Follow-up if missing"}</small></label>)}</fieldset> : <p className="notice">This rule is not cached. Connect and cache land rules before recording.</p>}</>}
      {kind === "labour" && <><label>Labour arrangement<textarea name="arrangement" aria-invalid={invalid("labour_arrangement_description")} defaultValue={labour?.labour_arrangement_description} required rows={3} /></label><label className="check-label"><input type="checkbox" name="no_child_labour" defaultChecked={labour?.no_child_labour_confirmed} /> No child labour confirmed</label><label className="check-label"><input type="checkbox" name="dispute" checked={landDispute} onChange={(event) => setLandDispute(event.target.checked)} /> Land dispute reported</label>{landDispute && <label>Dispute notes<textarea name="dispute_notes" aria-invalid={invalid("land_dispute_notes")} defaultValue={labour?.land_dispute_notes ?? ""} required rows={3} /></label>}<Signature method={labour?.signature_method ?? consent?.signature_method} /></>}
      {kind === "consent" && <><label>Last four MyKad digits<input name="mykad_last4" aria-invalid={invalid("mykad_last4")} defaultValue={consent?.mykad_last4} inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required /></label><label className="check-label"><input type="checkbox" name="credit_consent" defaultChecked={consent?.credit_referral_consent_given} /> Credit referral consent given</label><Signature method={labour?.signature_method ?? consent?.signature_method} /></>}
      {kind === "plot" && <><p>Enter longitude, latitude pairs, one vertex per line. Walk the boundary and add a point at each turn, or type coordinates.</p><button type="button" className="secondary" onClick={capturePosition}>Add current GPS point</button><label>Polygon vertices<textarea aria-invalid={invalid("polygon", "area_ha", "centroid_lat", "centroid_lon")} value={polygonText} onChange={(event) => setPolygonText(event.target.value)} rows={7} placeholder="116.401000, 5.334000&#10;116.402000, 5.334000&#10;116.402000, 5.335000" required /></label>{polygonText && <p className="hint">{polygonText.trim().split(/\r?\n/).filter(Boolean).length} points entered</p>}</>}
      {kind === "field" && <><label>Plot<select value={plotId} disabled={!!edit} onChange={(event) => { setPlotId(event.target.value); setCheckin(null); setPhoto(null); setCheckinLat(""); setCheckinLon(""); setCheckinAt(""); setPhotoLat(""); setPhotoLon(""); setPhotoAt(""); }}>{edit && !plotOptions.some((plot) => plot.id === plotId) && <option value={plotId}>Original plot</option>}{plotOptions.map((plot) => <option key={plot.id} value={plot.id}>{plot.label} ({plot.status})</option>)}</select></label><button type="button" className="secondary" onClick={capturePosition}>Capture GNSS check-in</button><div className="form-pair"><label>GNSS latitude<input name="checkin_lat" aria-invalid={invalid("gnss_checkin_lat")} type="number" step="any" value={checkinLat} onChange={(event) => setCheckinLat(event.target.value)} required /></label><label>GNSS longitude<input name="checkin_lon" aria-invalid={invalid("gnss_checkin_lon")} type="number" step="any" value={checkinLon} onChange={(event) => setCheckinLon(event.target.value)} required /></label></div><label>GNSS check-in time<input name="checkin_at" aria-invalid={invalid("gnss_checkin_at")} type="datetime-local" value={checkinAt} onChange={(event) => { setCheckinAt(event.target.value); setCheckin(null); }} required /></label><label>Read GPS and time from photo<input type="file" accept="image/*" onChange={(event) => void readPhoto(event.target.files?.[0])} /></label><div className="form-pair"><label>Photo latitude<input name="photo_lat" aria-invalid={invalid("photo_lat")} type="number" step="any" value={photoLat} onChange={(event) => setPhotoLat(event.target.value)} required /></label><label>Photo longitude<input name="photo_lon" aria-invalid={invalid("photo_lon")} type="number" step="any" value={photoLon} onChange={(event) => setPhotoLon(event.target.value)} required /></label></div><label>Photo taken time<input name="photo_at" aria-invalid={invalid("photo_taken_at")} type="datetime-local" value={photoAt} onChange={(event) => { setPhotoAt(event.target.value); setPhoto(null); }} required /></label><label>Title area (ha)<input name="title_area" aria-invalid={invalid("title_area_ha")} defaultValue={field?.title_area_ha} type="number" step="0.0001" min="0.0001" required /></label></>}
      {needsReason && <label>Reason for correction<textarea name="reason" maxLength={1000} required /></label>}
      {edit && <button type="button" className="secondary" onClick={onCancel}>Cancel</button>}
      <button type="submit" disabled={(!edit && existing) || (kind === "land" && !rule) || (kind === "field" && !plotId)}>{needsReason ? "Save for review" : edit ? "Save correction" : `Save ${evidenceNames[kind].toLowerCase()}`}</button>
      {message && <p role="status" className="notice">{message}</p>}
    </form>
  </div>;
}

function Signature({ method }: { method?: LabourDeclarationCreate["signature_method"] }) { return <label>Mark used<select name="signature" defaultValue={method}><option value="signature">Signature</option><option value="thumbprint">Thumbprint</option></select></label>; }
function toLocalInput(iso: string) { const date = new Date(iso); return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
