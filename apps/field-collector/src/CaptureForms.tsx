import { useEffect, useRef, useState, type FormEvent } from "react";
import * as exifr from "exifr";
import FieldSelect from "./FieldSelect";
import FieldIcon from "./FieldIcon";
import { fixed, localDateTimeToIso, parsePolygon, polygonMetrics } from "./geo";
import { cachedRules, queue, saveItem, type FormDraft } from "./store";
import { DraftLoader, useFormDraft } from "./DraftForm";
import type { ConsentRecordCreate, DocumentType, EvidenceCategory, ExistingEvidence, FieldVerificationCheckCreate, GapAssessmentCreate, LabourDeclarationCreate, LandDocumentRule, LandOwnershipAssessmentCreate, LandType, MalaysiaState, OutboxItem, OutboxPayload, OutboxKind, PlotCreate, PlotRecord, UUID } from "./types";

import { evidenceNames } from "./OutboxRow";
import { landTypes } from "./offline";

const evidenceStatuses = [
  { value: "present", label: "Present" },
  { value: "missing", label: "Missing" },
  { value: "needs_verification", label: "Needs verification" },
];
const states = [{ value: "sabah", label: "Sabah" }, { value: "sarawak", label: "Sarawak" }];
const signatures = [{ value: "signature", label: "Signature" }, { value: "thumbprint", label: "Thumbprint" }];

const CATEGORIES: EvidenceCategory[] = ["product_quantity", "geolocation", "land_ownership", "deforestation_proof", "labour_consent", "documentation_pack"];
const sections: Array<[OutboxKind, string]> = [["gap", "Evidence checklist"], ["land", "Land ownership"], ["labour", "Labour declaration"], ["consent", "Consent"], ["plot", "Plots"], ["field", "Field check"]];
const label = (value: string) => value.replaceAll("_", " ").replace(/^\w/, (letter) => letter.toUpperCase());
const formValue = (data: FormData, key: string) => String(data.get(key) ?? "");

interface Props {
  millId: UUID;
  householdId: UUID;
  email: string;
  items: OutboxItem[];
  plots: PlotRecord[];
  onSaved: () => Promise<void>;
  section?: OutboxKind;
  onSelectSection?: (section?: OutboxKind) => void;
  edit?: OutboxItem;
  onCancel?: () => void;
  evidence?: ExistingEvidence[];
  evidenceUnknown?: boolean;
  onOpenExisting?: (record: ExistingEvidence) => void;
  openingExisting?: boolean;
}
export default function CaptureForms(props: Props) {
  const { millId, householdId, email, items, plots, edit, evidence, evidenceUnknown, onOpenExisting, openingExisting } = props;
  const { section, onSelectSection } = props;
  const kind = edit?.kind ?? section ?? "gap";
  const [selectedPlot, setPlotId] = useState<UUID>("");
  const showOptions = !edit && !section;
  useEffect(() => { if (!edit) window.scrollTo(0, 0); }, [edit, section]);
  const householdItems = items.filter((item) => item.localHouseholdId === householdId && !item.correction);
  const localPlots = householdItems.filter((item) => item.kind === "plot" && item.localPlotId);
  const plotOptions = [
    ...plots.map((plot, index) => ({
      id: localPlots.find((item) => item.serverId === plot.id)?.localPlotId ?? plot.id,
      label: `Plot ${index + 1} · ${plot.id.slice(0, 8)}`, status: "synced",
    })),
    ...localPlots.filter((item) => !plots.some((plot) => plot.id === item.serverId)).map((item) => ({
      id: item.localPlotId!, label: `Local plot ${item.localPlotId!.slice(0, 8)}`, status: item.status,
    })),
  ];
  const plotId = edit?.localPlotId ?? (plotOptions.some(({ id }) => id === selectedPlot)
    ? selectedPlot : plotOptions[0]?.id ?? "");
  const serverPlotId = localPlots.find((item) => item.localPlotId === plotId)?.serverId ?? plotId;
  const existingRecord = evidence?.find((item) => item.kind === kind && (kind !== "field" || item.plot_id === serverPlotId));
  const statusUnknown = !edit && evidenceUnknown && kind !== "plot";
  const draftKey = JSON.stringify([email, millId, householdId, kind, kind === "field" ? plotId : "", edit?.id]);
  if (showOptions) return <section className="evidence-options" aria-labelledby="evidence-heading">
    <h2 id="evidence-heading">Evidence</h2>
    <ul className="field-choices" aria-label="Evidence sections">
      {sections.map(([section, title]) => {
        const records = householdItems.filter((item) => item.kind === section);
        const status = records.some((item) => item.status === "error" || item.status === "conflict") ? "Needs attention"
          : records.some((item) => item.status !== "synced") ? "Saved here"
          : section === "plot" && plotOptions.length ? String(plotOptions.length)
          : records.length || evidence?.some((item) => item.kind === section) ? "On file" : "";
        return <li key={section}>
          <button type="button" className="field-choice" onClick={() => onSelectSection?.(section)}>
            <span className="field-tile-icon"><FieldIcon name={section === "plot" ? "plot" : section === "field" ? "capture" : "document"} /></span>
            <span className="field-choice__body"><strong>{title}</strong></span>
            {status && <span className="field-choice__status">{status}</span>}
            <FieldIcon name="forward" />
          </button>
        </li>;
      })}
    </ul>
  </section>;

  return <div className="capture">
    {kind === "field" && !edit && !plotId ? (
      <div className="field-empty">
        <FieldIcon name="plot" />
        <p>Add a plot before recording a field check.</p>
        <button type="button" className="secondary" onClick={() => onSelectSection?.("plot")}>Add plot</button>
      </div>
    ) : <>
    {kind === "field" && !edit && (
      <FieldSelect label="Plot" value={plotId} onSelect={setPlotId} placeholder="No plots"
        options={plotOptions.map((plot) => ({ value: plot.id, label: `${plot.label} (${plot.status})` }))} />
    )}
    {!edit && existingRecord ? (
      <section className="evidence-on-file">
        <div className="section-heading">
          <h3>{evidenceNames[kind]}</h3><span className="tag tag--ready">On file</span>
        </div>
        {onOpenExisting
          ? <button type="button" className="secondary" disabled={openingExisting} onClick={() => onOpenExisting(existingRecord)}>
            {openingExisting ? "Opening…" : "Open record"}
          </button>
          : <p className="muted">Sign in online to open this record.</p>}
      </section>
    ) : statusUnknown ? (
      <p className="notice">Evidence status unavailable. Check this household online before capturing.</p>
    ) : (
      <DraftLoader key={draftKey} draftKey={draftKey}>
        {(initial) => <EvidenceForm {...props} kind={kind} plotId={plotId}
          householdItems={householdItems} initial={initial} draftKey={draftKey} onPlotChange={setPlotId}
          onReset={() => { if (!edit) onSelectSection?.(); }} />}
      </DraftLoader>
    )}
    </>}
  </div>;
}

function EvidenceForm({ millId, householdId, email, onSaved, edit, onCancel, kind, plotId,
  householdItems, initial, draftKey, onPlotChange, onReset,
}: Props & {
  kind: OutboxKind; plotId: UUID;
  householdItems: OutboxItem[]; initial?: FormDraft; draftKey: string;
  onPlotChange: (id: UUID) => void; onReset: () => void;
}) {
  const draft = useFormDraft(draftKey, initial);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const invalid = (...fields: string[]) => fields.some((name) => edit?.invalidFields?.includes(name)) || undefined;
  const previous = edit?.payload;
  const field = edit?.kind === "field" ? previous as FieldVerificationCheckCreate : undefined;
  const labour = edit?.kind === "labour" ? previous as LabourDeclarationCreate : undefined;
  const consent = edit?.kind === "consent" ? previous as ConsentRecordCreate : undefined;
  const land = edit?.kind === "land" ? previous as LandOwnershipAssessmentCreate : undefined;
  const gap = edit?.kind === "gap" ? previous as GapAssessmentCreate : undefined;
  const plot = edit?.kind === "plot" ? previous as PlotCreate : undefined;
  const needsReason = edit?.status === "synced" || edit?.status === "conflict" || !!edit?.correction;
  const [state, setState] = useState(draft.value("state", land?.state ?? "sabah") as MalaysiaState);
  const [landType, setLandType] = useState(draft.value("land_type", land?.land_type ?? "native_title") as LandType);
  const [documents, setDocuments] = useState(() => initial?.documents ?? (initial ? [] : land?.documents_collected ?? []));
  const [rules, setRules] = useState<LandDocumentRule[]>([]);
  const [polygonText, setPolygonText] = useState(draft.value("polygon", plot?.polygon.map((point) => point.join(", ")).join("\n")));
  const [checkinAtExact, setCheckinAtExact] = useState(draft.value("checkin_exact"));
  const [photoAtExact, setPhotoAtExact] = useState(draft.value("photo_exact"));
  const [checkinLat, setCheckinLat] = useState(draft.value("checkin_lat", field?.gnss_checkin_lat));
  const [checkinLon, setCheckinLon] = useState(draft.value("checkin_lon", field?.gnss_checkin_lon));
  const [checkinAt, setCheckinAt] = useState(draft.value("checkin_at", field ? toLocalInput(field.gnss_checkin_at) : ""));
  const [photoLat, setPhotoLat] = useState(draft.value("photo_lat", field?.photo_lat));
  const [photoLon, setPhotoLon] = useState(draft.value("photo_lon", field?.photo_lon));
  const [photoAt, setPhotoAt] = useState(draft.value("photo_at", field ? toLocalInput(field.photo_taken_at) : ""));
  const [message, setMessage] = useState("");
  const [landDispute, setLandDispute] = useState(draft.checked("dispute", labour?.has_land_dispute) ?? false);
  useEffect(() => { cachedRules().then(setRules); }, []);
  const rule = rules.find((entry) => entry.state === state && entry.land_type === landType);
  const existing = kind === "plot" ? false : householdItems.some((item) => item.kind === kind && (kind !== "field" || item.localPlotId === plotId || householdItems.some((plot) => plot.kind === "plot" && plot.localPlotId === item.localPlotId && plot.serverId === plotId)));

  async function persist(payload: OutboxPayload, data: FormData, localPlotId?: UUID) {
    if (!edit) {
      await queue(millId, kind, householdId, payload, localPlotId, undefined, draftKey);
      return;
    }
    if ("collected_at" in payload && "collected_at" in edit.payload) {
      payload.collected_at = edit.payload.collected_at;
    }
    if (needsReason) {
      const reason = formValue(data, "reason").trim();
      if (!reason) throw new Error("Enter a reason for the correction.");
      if (edit.correction && edit.status !== "synced") {
        await saveItem({ ...edit, payload, status: "queued", error: undefined, correction: { ...edit.correction, reason } }, draftKey);
      } else {
        await queue(millId, kind, householdId, payload, edit.localPlotId, { reason, sourceId: edit.correction?.sourceId ?? edit.id }, draftKey);
      }
      return;
    }
    await saveItem({ ...edit, payload, status: "queued", error: undefined }, draftKey);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setMessage("");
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
        onPlotChange(localPlotId);
      } else if (kind === "field") {
        if (!plotId) throw new Error("Add or select a plot first.");
        const lat = Number(checkinLat); const lon = Number(checkinLon);
        const imageLat = Number(photoLat); const imageLon = Number(photoLon);
        if ([lat, lon, imageLat, imageLon].some((value) => !Number.isFinite(value))) throw new Error("Enter GNSS and photo coordinates.");
        const payload: FieldVerificationCheckCreate = {
          gnss_checkin_lat: fixed(lat, 6), gnss_checkin_lon: fixed(lon, 6),
          gnss_checkin_at: checkinAtExact || (field && checkinAt === toLocalInput(field.gnss_checkin_at) ? field.gnss_checkin_at : localDateTimeToIso(checkinAt)),
          photo_lat: fixed(imageLat, 6), photo_lon: fixed(imageLon, 6),
          photo_taken_at: photoAtExact || (field && photoAt === toLocalInput(field.photo_taken_at) ? field.photo_taken_at : localDateTimeToIso(photoAt)),
          title_area_ha: fixed(Number(formValue(data, "title_area")), 4), recorded_by: email,
        };
        await persist(payload, data, plotId);
      }
      onReset();
      if (edit) onCancel?.();
      await onSaved();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save this record.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function capturePosition() {
    if (!navigator.geolocation) { setMessage("This browser has no location access. Enter coordinates manually."); return; }
    navigator.geolocation.getCurrentPosition((position) => {
      const sample = { lat: position.coords.latitude, lon: position.coords.longitude, at: new Date(position.timestamp).toISOString() };
      if (!draft.form.current || saving.current) return;
      if (kind === "plot") {
        const current = draft.form.current.querySelector<HTMLTextAreaElement>('[name="polygon"]')?.value ?? "";
        const next = `${current}${current ? "\n" : ""}${fixed(sample.lon, 6)}, ${fixed(sample.lat, 6)}`;
        setPolygonText(next);
        draft.save({ polygon: [next] });
      } else {
        const lat = fixed(sample.lat, 6);
        const lon = fixed(sample.lon, 6);
        const at = toLocalInput(sample.at);
        setCheckinLat(lat); setCheckinLon(lon); setCheckinAt(at); setCheckinAtExact(sample.at);
        draft.save({ checkin_lat: [lat], checkin_lon: [lon], checkin_at: [at], checkin_exact: [sample.at] });
      }
    }, (error) => setMessage(`${error.message} Enter coordinates manually.`), { enableHighAccuracy: true, timeout: 15000 });
  }

  async function readPhoto(file?: File) {
    if (!file) return;
    try {
      const [gps, meta] = await Promise.all([exifr.gps(file), exifr.parse(file, { pick: ["DateTimeOriginal"] })]);
      if (typeof gps?.latitude !== "number" || typeof gps?.longitude !== "number") { setMessage("No GPS metadata found. Enter the photo location manually."); return; }
      const at = meta?.DateTimeOriginal instanceof Date ? meta.DateTimeOriginal.toISOString() : new Date(file.lastModified).toISOString();
      if (!draft.form.current || saving.current) return;
      const lat = fixed(gps.latitude, 6);
      const lon = fixed(gps.longitude, 6);
      const time = toLocalInput(at);
      setPhotoLat(lat); setPhotoLon(lon); setPhotoAt(time); setPhotoAtExact(at);
      draft.save({ photo_lat: [lat], photo_lon: [lon], photo_at: [time], photo_exact: [at] });
      setMessage("Photo location and time loaded from metadata.");
    } catch { setMessage("Could not read photo metadata. Enter location and time manually."); }
  }

  return <form ref={draft.form} className="capture-form" onSubmit={submit}
    onChange={() => { if (!saving.current) draft.save(); }}>
      <h3>{sections.find(([section]) => section === kind)?.[1]}</h3>
      {existing && <p className="notice">Edit this record in Sync.</p>}
      {kind === "gap" && CATEGORIES.map((category) => <fieldset key={category}><legend>{label(category)}</legend><FieldSelect label="Status" name={`status_${category}`} options={evidenceStatuses}
          defaultValue={draft.value(`status_${category}`, gap?.items.find((item) => item.category === category)?.status)}
          placeholder="Choose status" required onSelect={() => draft.save()} /><label>Notes<input name={`notes_${category}`} defaultValue={draft.value(`notes_${category}`, gap?.items.find((item) => item.category === category)?.notes ?? "")} /></label></fieldset>)}
      {kind === "land" && <>
        <FieldSelect label="State" name="state" value={state} options={states} invalid={invalid("state")}
          onSelect={(value) => {
            const next = value as MalaysiaState;
            const nextType = landTypes[next][0];
            setState(next);
            setLandType(nextType);
            setDocuments([]);
            draft.save({ state: [next], land_type: [nextType], documents: [] });
          }} />
        <FieldSelect label="Land type" name="land_type" value={landType} invalid={invalid("land_type")}
          options={landTypes[state].map((type) => ({ value: type, label: label(type) }))}
          onSelect={(value) => {
            setLandType(value as LandType);
            setDocuments([]);
            draft.save({ documents: [] });
          }} />
        {rule ? <fieldset key={`${state}/${landType}`}><legend>Documents required by {rule.rule_version}</legend>{rule.requirements.map((requirement) => <label key={requirement.document_type} className="check-label"><input type="checkbox" name="documents" value={requirement.document_type} checked={documents.includes(requirement.document_type)} onChange={(event) => setDocuments(event.target.checked ? [...documents, requirement.document_type] : documents.filter((document) => document !== requirement.document_type))} /> {label(requirement.document_type)} <small>{requirement.is_hard_fail ? "Required for clearance" : "Follow-up if missing"}</small></label>)}</fieldset> : <p className="notice">Download land rules in Offline preparation.</p>}</>}
      {kind === "labour" && <><label>Labour arrangement<textarea name="arrangement" aria-invalid={invalid("labour_arrangement_description")} defaultValue={draft.value("arrangement", labour?.labour_arrangement_description)} required rows={3} /></label><label className="check-label"><input type="checkbox" name="no_child_labour" defaultChecked={draft.checked("no_child_labour", labour?.no_child_labour_confirmed)} /> No child labour confirmed</label><label className="check-label"><input type="checkbox" name="dispute" checked={landDispute} onChange={(event) => setLandDispute(event.target.checked)} /> Land dispute reported</label>{landDispute && <label>Dispute notes<textarea name="dispute_notes" aria-invalid={invalid("land_dispute_notes")} defaultValue={draft.value("dispute_notes", labour?.land_dispute_notes ?? "")} required rows={3} /></label>}<FieldSelect label="Mark used" name="signature" options={signatures}
          defaultValue={draft.value("signature", labour?.signature_method ?? consent?.signature_method) || "signature"}
          onSelect={() => draft.save()} /></>}
      {kind === "consent" && <><label>Last four MyKad digits<input name="mykad_last4" aria-invalid={invalid("mykad_last4")} defaultValue={draft.value("mykad_last4", consent?.mykad_last4)} inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required /></label><label className="check-label"><input type="checkbox" name="credit_consent" defaultChecked={draft.checked("credit_consent", consent?.credit_referral_consent_given)} /> Credit referral consent given</label><FieldSelect label="Mark used" name="signature" options={signatures}
          defaultValue={draft.value("signature", labour?.signature_method ?? consent?.signature_method) || "signature"}
          onSelect={() => draft.save()} /></>}
      {kind === "plot" && <><p>Enter longitude, latitude pairs, one vertex per line. Walk the boundary and add a point at each turn, or type coordinates.</p><button type="button" className="secondary" onClick={capturePosition}>Add current GPS point</button><label>Polygon vertices<textarea name="polygon" aria-invalid={invalid("polygon", "area_ha", "centroid_lat", "centroid_lon")} value={polygonText} onChange={(event) => setPolygonText(event.target.value)} rows={7} placeholder="116.401000, 5.334000&#10;116.402000, 5.334000&#10;116.402000, 5.335000" required /></label>{polygonText && <p className="hint">{polygonText.trim().split(/\r?\n/).filter(Boolean).length} points entered</p>}</>}
      {kind === "field" && <><input type="hidden" name="checkin_exact" value={checkinAtExact} /><input type="hidden" name="photo_exact" value={photoAtExact} />
<button type="button" className="secondary" onClick={capturePosition}>Capture GNSS check-in</button><div className="form-pair"><label>GNSS latitude<input name="checkin_lat" aria-invalid={invalid("gnss_checkin_lat")} type="number" step="any" value={checkinLat} onChange={(event) => setCheckinLat(event.target.value)} required /></label><label>GNSS longitude<input name="checkin_lon" aria-invalid={invalid("gnss_checkin_lon")} type="number" step="any" value={checkinLon} onChange={(event) => setCheckinLon(event.target.value)} required /></label></div><label>GNSS check-in time<input name="checkin_at" aria-invalid={invalid("gnss_checkin_at")} type="datetime-local" value={checkinAt} onChange={(event) => { event.stopPropagation(); setCheckinAt(event.target.value); setCheckinAtExact(""); draft.save({ checkin_exact: [""] }); }} required /></label><label>Read GPS and time from photo<input type="file" accept="image/*" onChange={(event) => void readPhoto(event.target.files?.[0])} /></label><div className="form-pair"><label>Photo latitude<input name="photo_lat" aria-invalid={invalid("photo_lat")} type="number" step="any" value={photoLat} onChange={(event) => setPhotoLat(event.target.value)} required /></label><label>Photo longitude<input name="photo_lon" aria-invalid={invalid("photo_lon")} type="number" step="any" value={photoLon} onChange={(event) => setPhotoLon(event.target.value)} required /></label></div><label>Photo taken time<input name="photo_at" aria-invalid={invalid("photo_taken_at")} type="datetime-local" value={photoAt} onChange={(event) => { event.stopPropagation(); setPhotoAt(event.target.value); setPhotoAtExact(""); draft.save({ photo_exact: [""] }); }} required /></label><label>Title area (ha)<input name="title_area" aria-invalid={invalid("title_area_ha")} defaultValue={draft.value("title_area", field?.title_area_ha)} type="number" step="0.0001" min="0.0001" required /></label></>}
      {needsReason && <label>Reason for correction<textarea name="reason" defaultValue={draft.value("reason", edit?.correction?.reason)} maxLength={1000} required /></label>}
      <button type="submit" disabled={busy || (!edit && existing) || (kind === "land" && !rule) || (kind === "field" && !plotId)}>{edit ? "Save correction" : `Save ${evidenceNames[kind].toLowerCase()}`}</button>
      {(message || draft.status) && <p role="status" className="notice">{message || draft.status}</p>}
  </form>;
}

function toLocalInput(iso: string) { const date = new Date(iso); return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
