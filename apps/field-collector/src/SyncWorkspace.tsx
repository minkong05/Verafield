import { useState, type ReactNode } from "react";
import FieldIcon from "./FieldIcon";
import OutboxRow from "./OutboxRow";
import type { OutboxItem, UUID } from "./types";

const views = [
  { id: "waiting", label: "To send", empty: "Nothing waiting to send" },
  { id: "attention", label: "Needs attention", empty: "Nothing to fix" },
  { id: "sent", label: "Sent", empty: "Nothing sent yet" },
] as const;

const correctionTarget = (item: OutboxItem) =>
  JSON.stringify([item.localHouseholdId, item.kind, item.localPlotId]);

export function groupSyncItems(items: OutboxItem[]) {
  const latestCorrections = new Map<string, UUID>();
  for (const item of items) {
    if (item.correction) latestCorrections.set(correctionTarget(item), item.id);
  }
  const groups = { waiting: [] as OutboxItem[], attention: [] as OutboxItem[], sent: [] as OutboxItem[] };
  for (const item of items) {
    const returned = item.correction?.review === "rejected"
      && latestCorrections.get(correctionTarget(item)) === item.id;
    if (item.status === "conflict" || item.status === "error" || returned) {
      groups.attention.push(item);
    } else if (item.status === "synced") groups.sent.push(item);
    else if (item.status === "queued" || item.status === "syncing") groups.waiting.push(item);
  }
  return groups;
}

interface Props {
  masthead: ReactNode;
  groups: ReturnType<typeof groupSyncItems>;
  householdNames: Map<UUID, string>;
  online: boolean;
  offlineOnly: boolean;
  busy: boolean;
  locked: boolean;
  message: string;
  editor?: ReactNode;
  onSync: () => void;
  onSignIn: () => void;
  onEdit: (item: OutboxItem) => void;
  onEditBack: () => void;
}

export default function SyncWorkspace({
  masthead, groups, householdNames, online, offlineOnly, busy, locked, message, editor, onSync, onSignIn, onEdit, onEditBack,
}: Props) {
  const [filter, setFilter] = useState<(typeof views)[number]["id"]>();
  const active = views.find((view) => view.id === (filter ?? (groups.attention.length ? "attention" : "waiting"))) ?? views[0];
  const waiting = groups.waiting.length;
  const awaitingReview = groups.sent.some((item) => item.correction?.review === "pending");
  const visible = new Map<UUID, OutboxItem[]>();
  for (const item of groups[active.id]) {
    const group = visible.get(item.localHouseholdId) ?? [];
    group.push(item);
    visible.set(item.localHouseholdId, group);
  }
  const canSend = waiting > 0 || awaitingReview;

  return <section className="field-screen sync-screen" aria-labelledby="sync-heading">
    <header className="field-hero">
      {masthead}
      {editor && <button type="button" className="field-back" disabled={locked} onClick={onEditBack}>
        <FieldIcon name="back" /> Back to sync
      </button>}
      <div className="field-page-heading">
        <h1 id="sync-heading">{editor ? "Edit record" : "Sync"}</h1>
        {!editor && canSend && (
          <button className="field-hero-action" type="button" disabled={!online || locked} onClick={offlineOnly ? onSignIn : onSync}>
            {busy ? "Syncing…" : offlineOnly ? "Sign in to sync" : waiting ? "Send records" : "Check for updates"}
          </button>
        )}
      </div>
    </header>
    {message && <p className="field-feedback" role="status">{message}</p>}
    {!online && canSend && !editor && <p className="field-feedback">Connect to sync.</p>}
    {editor || <>
      <div className="sync-filters" role="group" aria-label="Filter sync records">
        {views.map((view) => (
          <button key={view.id} type="button" aria-pressed={view.id === active.id} onClick={() => setFilter(view.id)}>
            {view.label}{groups[view.id].length > 0 && <span className="sync-filter-count">{groups[view.id].length}</span>}
          </button>
        ))}
      </div>
      {visible.size === 0 ? <div className="field-empty">
        <FieldIcon name={active.id === "sent" ? "sync" : "check"} /><p>{active.empty}</p>
      </div> : Array.from(visible, ([id, records]) => (
        <section className="sync-household" key={id} aria-label={householdNames.get(id) ?? "Household"}>
          <h2>{householdNames.get(id) ?? "Household"}</h2>
          <ul className="sync-list">{records.map((item) => <OutboxRow key={item.id} item={item} onEdit={onEdit} />)}</ul>
        </section>
      ))}
    </>}
  </section>;
}
