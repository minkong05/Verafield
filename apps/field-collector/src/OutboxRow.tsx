import type { OutboxItem, OutboxKind, OutboxStatus } from "./types";

export const evidenceNames: Record<OutboxKind, string> = {
  household: "Household", gap: "Gap checklist", land: "Land ownership",
  labour: "Labour declaration", consent: "Consent", plot: "Plot", field: "Field check",
};

export const syncLabels: Record<OutboxStatus, string> = {
  draft: "Draft", queued: "Saved on this device", syncing: "Syncing",
  synced: "Synced", conflict: "Already on server", error: "Needs correction",
};

export default function OutboxRow({ item, onEdit }: {
  item: OutboxItem;
  onEdit: (item: OutboxItem) => void;
}) {
  const review = item.correction?.review;
  const status = review === "pending" ? "Awaiting review"
    : review === "approved" ? "Correction approved"
    : review === "rejected" ? "Correction rejected"
    : syncLabels[item.status];
  const canEdit = ["synced", "error", "conflict", "queued"].includes(item.status)
    && review !== "pending";

  return <li>
    <strong>{evidenceNames[item.kind]}</strong> · {status}
    {item.waitingFor && <p>Waiting for {item.waitingFor} to sync.</p>}
    {(item.error || item.correction?.reviewNote) && <p>{item.error ?? item.correction?.reviewNote}</p>}
    {canEdit && <button className="secondary" type="button" onClick={() => onEdit(item)}>
      {item.status === "synced" || item.status === "conflict" ? "Propose correction" : "Edit record"}
    </button>}
  </li>;
}
