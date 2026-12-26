import { AlertCircle, Check, CircleHelp, Minus, LoaderCircle, MapPin, X } from "lucide-react";

import type { MillDashboardSupplier } from "../types/api";
import type { SupplierDetail } from "../types/ui";
import BackOfficeChecks from "./BackOfficeChecks";

interface SupplierDrawerProps {
  detail: SupplierDetail | null;
  supplier: MillDashboardSupplier | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  adminEmail?: string;
  onCheckSaved?: () => void;
}

const label = (value: string) =>
  value.replaceAll("_", " ").replace(/^\w/, (character) => character.toUpperCase());

function SupplierDrawer({ detail, supplier: pendingSupplier, loading, error, onClose, adminEmail, onCheckSaved }: SupplierDrawerProps) {
  const supplier = detail?.supplier ?? pendingSupplier;
  if (!supplier) return null;

  const initials = supplier.name
    .split(" ")
    .map((part) => part[0])
    .join("");

  const checklist = detail?.gapAssessment?.items ?? [];
  const present = checklist.filter((item) => item.status === "present").length;
  const missing = checklist.filter((item) => item.status === "missing").length;

  return (
    <>
      <button className="drawer-backdrop" aria-label="Close supplier details" onClick={onClose} />
      <aside className="detail-drawer" aria-label={`${supplier.name} details`}>
        <header className="drawer-header">
          <span>Supplier record</span>
          <button className="icon-button" aria-label="Close supplier details" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </header>

        <div className="drawer-profile">
          <span className="drawer-avatar">{initials}</span>
          <div>
            <h2>{supplier.name}</h2>
            <p>
              <MapPin aria-hidden="true" /> {supplier.district}
            </p>
          </div>
          <span className={`status status--${supplier.status}`}>{label(supplier.status)}</span>
        </div>

        {loading && <div className="drawer-state"><LoaderCircle className="page-state__spinner" aria-hidden="true" /><p>Loading compliance records…</p></div>}
        {error && <div className="drawer-state drawer-state--error" role="alert"><AlertCircle aria-hidden="true" /><p>{error}</p></div>}

        {detail && <>

        <dl className="detail-grid">
          <div><dt>MPOB licence</dt><dd>{detail.nationalSystems?.mpob_licence_number ?? "Not available"}</dd></div>
          <div><dt>Plots</dt><dd>{detail.plots.length}</dd></div>
          <div><dt>Land type</dt><dd>{detail.landOwnership ? label(detail.landOwnership.land_type) : "Not collected"}</dd></div>
          <div><dt>Rule version</dt><dd>{detail.landOwnership?.rule_version ?? "—"}</dd></div>
          <div className="detail-grid__wide"><dt>Email</dt><dd>{detail.email ?? "Not available from dashboard API"}</dd></div>
          <div className="detail-grid__wide"><dt>Postal address</dt><dd>{detail.postalAddress ?? "Not available"}</dd></div>
        </dl>

        <section className="drawer-section">
          <h3>Evidence checklist</h3>
          {checklist.length > 0 && <div className="evidence-progress">
            <strong>{present} of {checklist.length} categories marked present</strong>
            <progress aria-label="Checklist categories marked present" value={present} max={checklist.length} />
            <span>{missing} missing · {checklist.length - present - missing} need verification</span>
          </div>}
          <div className="check-list">
            {checklist.map((item) => (
              <div className="check-row" key={item.id}>
                <span className={`check-icon check-icon--${item.status}`}>
                  {item.status === "present" ? <Check aria-hidden="true" />
                    : item.status === "missing" ? <Minus aria-hidden="true" />
                    : <CircleHelp aria-hidden="true" />}
                </span>
                <span>{label(item.category)}</span>
                <strong>{label(item.status)}</strong>
              </div>
            ))}
            {!detail.gapAssessment && <p className="drawer-empty">No gap assessment collected.</p>}
          </div>
        </section>

        <section className="drawer-section">
          <h3>Verification</h3>
          <div className="check-list">
            <div className="check-row"><span>Land ownership</span><strong>{detail.landOwnership ? label(detail.landOwnership.status) : "Missing"}</strong></div>
            <div className="check-row"><span>Deforestation</span><strong>{detail.deforestationChecks[0] ? label(detail.deforestationChecks[0].status) : "Missing"}</strong></div>
            <div className="check-row"><span>Field signals</span><strong>{detail.fieldVerificationChecks[0] ? label(detail.fieldVerificationChecks[0].status) : "Missing"}</strong></div>
            <div className="check-row"><span>Yield and licence</span><strong>{detail.yieldLicenceCheck ? label(detail.yieldLicenceCheck.status) : "Missing"}</strong></div>
            <div className="check-row"><span>Labour declaration</span><strong>{detail.labourDeclaration ? "Collected" : "Missing"}</strong></div>
            <div className="check-row"><span>Consent</span><strong>{detail.consent ? "Collected" : "Missing"}</strong></div>
          </div>
        </section>

        <section className="drawer-section">
          <h3>National systems</h3>
          {detail.nationalSystems ? <>
            <div className="system-row"><span>SIMS volume</span><strong>{Number(detail.nationalSystems.sims_transaction_volume_kg).toLocaleString()} kg</strong></div>
            <div className="system-row"><span>GeoSAWIT mapping</span><strong>{detail.nationalSystems.geosawit_mapping_exists ? "Available" : "Not found"}</strong></div>
            <div className="system-row"><span>e-MSPO</span><strong>{detail.nationalSystems.emspo_certification_status}</strong></div>
          </> : <p className="drawer-empty">No national systems lookup collected.</p>}
        </section>
        {adminEmail && onCheckSaved && <BackOfficeChecks detail={detail} email={adminEmail} onSaved={onCheckSaved} />}
        </>}
      </aside>
    </>
  );
}

export default SupplierDrawer;
