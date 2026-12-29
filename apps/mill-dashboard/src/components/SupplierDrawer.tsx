import { AlertCircle, Check, CircleHelp, Minus, LoaderCircle, MapPin, X } from "lucide-react";

import type {
  DeforestationStatus,
  FieldVerificationStatus,
  LandOwnershipStatus,
  MillDashboardSupplier,
} from "../types/api";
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

type VerificationStatus = LandOwnershipStatus | DeforestationStatus | FieldVerificationStatus | "collected" | "missing";

const verificationTones: Record<VerificationStatus, "cleared" | "pending" | "frozen"> = {
  cleared: "cleared",
  collected: "cleared",
  compliant: "cleared",
  failed: "frozen",
  non_compliant: "frozen",
  missing: "pending",
  needs_follow_up: "pending",
  needs_review: "pending",
};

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

  const details = detail ? [
    {
      heading: "Land and licence",
      fields: [
        { name: "Plots", value: detail.plots.length },
        { name: "Land type", value: detail.landOwnership && label(detail.landOwnership.land_type) },
        { name: "Rule version", value: detail.landOwnership?.rule_version },
        { name: "MPOB licence", value: detail.nationalSystems?.mpob_licence_number },
      ],
    },
    {
      heading: "Contact",
      fields: [
        { name: "Email", value: detail.email?.trim() || null },
        { name: "Postal address", value: detail.postalAddress?.trim() || null },
      ],
    },
  ] : [];

  const verificationChecks: [string, VerificationStatus][] = detail ? [
    ["Land ownership", detail.landOwnership?.status ?? "missing"],
    ["Deforestation", detail.deforestationChecks[0]?.status ?? "missing"],
    ["Field signals", detail.fieldVerificationChecks[0]?.status ?? "missing"],
    ["Yield and licence", detail.yieldLicenceCheck?.status ?? "missing"],
    ["Labour declaration", detail.labourDeclaration ? "collected" : "missing"],
    ["Consent", detail.consent ? "collected" : "missing"],
  ] : [];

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

        <div className="drawer-section supplier-details">
          {details.map(({ heading, fields }) => (
            <section key={heading} className="supplier-details__panel">
              <h3>{heading}</h3>
              <dl className="supplier-details__list">
                {fields.map(({ name, value }) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd data-missing={value == null || undefined}>{value ?? "Not recorded"}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          <section className="supplier-details__panel">
            <h3>Evidence checklist</h3>
            <div className="supplier-details__evidence">
              {checklist.length > 0 ? <>
                <div className="evidence-progress">
                  <strong>{present} of {checklist.length} categories marked present</strong>
                  <progress aria-label="Checklist categories marked present" value={present} max={checklist.length} />
                  <span>{missing} missing · {checklist.length - present - missing} need verification</span>
                </div>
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
                </div>
              </> : <p className="drawer-empty">No checklist items recorded.</p>}
            </div>
          </section>
        </div>

        <section className="drawer-section">
          <h3>Verification</h3>
          <dl className="check-list verification-list">
            {verificationChecks.map(([name, status]) => (
              <div className="check-row verification-row" key={name}>
                <dt>{name}</dt>
                <dd className={`status status--${verificationTones[status]}`}>{label(status)}</dd>
              </div>
            ))}
          </dl>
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
