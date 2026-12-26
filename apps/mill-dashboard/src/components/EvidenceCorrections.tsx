import { useEffect, useState, type FormEvent } from "react";

import { apiRequest } from "../api/client";
import { usesMockData } from "../data/dashboard";
import type { MillDashboardSupplier, UUID } from "../types/api";
import PageState from "./PageState";

type Correction = {
  id: UUID;
  household_id: UUID;
  kind: string;
  before: Record<string, unknown>;
  proposed: Record<string, unknown>;
  reason: string;
  submitted_by: UUID;
  submitted_email: string;
  status: "pending" | "approved" | "rejected";
  review_note: string | null;
};

const names: Record<string, string> = {
  household: "Household", gap: "Gap checklist", land: "Land ownership",
  labour: "Labour declaration", consent: "Consent", plot: "Plot", field: "Field check",
};

const label = (key: string) => key.replaceAll("_", " ").replace(/^./, (first) => first.toUpperCase());

function display(value: unknown): string {
  if (value === null || value === undefined || value === "") return "None";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map(display).join("\n") || "None";
  if (typeof value === "object") return Object.values(value).map(display).join(" / ");
  return String(value);
}

export default function EvidenceCorrections({ millId, userId, suppliers, onReviewed }: {
  millId: UUID;
  userId: UUID;
  suppliers: MillDashboardSupplier[];
  onReviewed: () => void;
}) {
  const [items, setItems] = useState<Correction[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState<UUID | null>(null);
  const [decisionError, setDecisionError] = useState<{ id: UUID; message: string } | null>(null);
  const path = `/mills/${millId}/evidence-corrections`;

  useEffect(() => {
    if (usesMockData) return;
    let active = true;
    setItems(null);
    setError(null);
    apiRequest<Correction[]>(path)
      .then((data) => { if (active) setItems(data); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load corrections."); });
    return () => { active = false; };
  }, [path, attempt]);

  async function review(event: FormEvent<HTMLFormElement>, item: Correction) {
    event.preventDefault();
    const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (!button) return;
    const note = String(new FormData(event.currentTarget).get("note")).trim();
    if (button.value === "rejected" && !note) {
      setDecisionError({ id: item.id, message: "Enter a reason for returning this correction." });
      return;
    }
    setSaving(item.id);
    setDecisionError(null);
    try {
      const result = await apiRequest<Correction>(`${path}/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: button.value, note: note || null }),
      });
      setItems((current) => current?.map((entry) => entry.id === item.id ? result : entry) ?? null);
      onReviewed();
    } catch (reason) {
      setDecisionError({ id: item.id, message: reason instanceof Error ? reason.message : "Could not save the decision." });
    } finally {
      setSaving(null);
    }
  }

  if (usesMockData) return null;
  const supplierNames = new Map(suppliers.map((supplier) => [supplier.household_id, supplier.name]));
  const pending = items?.filter((item) => item.status === "pending") ?? [];
  const history = items?.filter((item) => item.status !== "pending") ?? [];
  const render = (item: Correction) => {
    const fields = Object.keys(item.proposed).filter(
      (key) => display(item.before[key]) !== display(item.proposed[key]),
    );
    return <details key={item.id} className="correction-review">
      <summary>
        <strong>{supplierNames.get(item.household_id) ?? "Household"} · {names[item.kind]}</strong>
        <span className={`status status--${item.status === "pending" ? "pending" : item.status === "approved" ? "cleared" : "frozen"}`}>
          {item.status === "pending" ? "Awaiting review" : item.status === "approved" ? "Approved" : "Returned"}
        </span>
      </summary>
      <div className="correction-review__body">
        <p><strong>Reason</strong> {item.reason}</p>
        <p className="text-muted">Submitted by {item.submitted_email}</p>
        {fields.length > 0 && <div className="table-scroll"><table className="data-table">
          <thead><tr><th>Field</th><th>Previous</th><th>Proposed</th></tr></thead>
          <tbody>{fields.map((key) => <tr key={key}><th scope="row">{label(key)}</th>
            <td>{display(item.before[key])}</td><td>{display(item.proposed[key])}</td>
          </tr>)}</tbody>
        </table></div>}
        {item.review_note && <p><strong>Review note</strong> {item.review_note}</p>}
        {item.status === "pending" && (item.submitted_by === userId
          ? <p className="text-muted">Another admin must review this correction.</p>
          : <form className="correction-review__form" onSubmit={(event) => void review(event, item)}>
              <label>Review note<textarea className="input" name="note" maxLength={1000} rows={2} /></label>
              {decisionError?.id === item.id && <p className="form-error" role="alert">{decisionError.message}</p>}
              <div className="correction-review__actions">
                <button className="button button--secondary" type="submit" value="rejected" disabled={saving !== null}>Return for changes</button>
                <button className="button button--primary" type="submit" value="approved" disabled={saving !== null}>Approve correction</button>
              </div>
            </form>)}
      </div>
    </details>;
  };

  return <section className="data-panel correction-panel" aria-labelledby="correction-heading">
    <header className="data-panel__header"><h2 id="correction-heading">Evidence corrections</h2></header>
    {error ? <PageState kind="error" message={error} onRetry={() => setAttempt((value) => value + 1)} />
      : !items ? <p className="panel-empty" role="status">Loading corrections…</p>
      : pending.length ? pending.map(render) : <p className="panel-empty">No corrections awaiting review.</p>}
    {history.length > 0 && <details className="correction-review"><summary>Review history</summary>{history.map(render)}</details>}
  </section>;
}
