import type { OutboxItem, OutboxKind, OutboxStatus } from "./types";

export const evidenceNames: Record<OutboxKind, string> = {
  household: "Household", gap: "Evidence checklist", land: "Land ownership",
  labour: "Labour declaration", consent: "Consent", plot: "Plot", field: "Field check",
};

export const syncLabels: Record<OutboxStatus, string> = {
  draft: "Draft", queued: "Saved on this device", syncing: "Syncing",
  synced: "Synced", conflict: "Record already exists", error: "Needs correction",
};

export default function OutboxRow({ item, onEdit }: {
  item: OutboxItem;
  onEdit: (item: OutboxItem) => void;
}) {
  const review = item.correction?.review;
  const status = review === "pending" ? "Awaiting review"
    : review === "approved" ? "Approved"
    : review === "rejected" ? "Returned"
    : syncLabels[item.status];
  const canEdit = ["synced", "error", "conflict", "queued"].includes(item.status)
    && !(item.status === "queued" && item.attempted)
    && review !== "pending";

  const tone = review === "rejected" || item.status === "error" || item.status === "conflict"
    ? "blocked" : review === "pending" || item.status === "queued" ? "pending"
      : item.status === "synced" ? "ready" : undefined;
  return <li className="sync-row">
    <div className="sync-row__heading">
      <strong>{evidenceNames[item.kind]}</strong>
      <span className={tone ? `tag tag--${tone}` : "tag"}>{status}</span>
    </div>
    {item.waitingFor && <p>Waiting for {item.waitingFor} to sync.</p>}
    {(item.error || item.correction?.reviewNote) && <p>{item.error ?? item.correction?.reviewNote}</p>}
    {item.status === "queued" && item.attempted && <p>Sync again to confirm this record.</p>}
    {canEdit && <button className="secondary" type="button" onClick={() => onEdit(item)}>
      {item.status === "synced" || item.status === "conflict" ? "Propose correction" : "Edit record"}
    </button>}
  </li>;
}
