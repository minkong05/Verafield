import { useState, type ReactNode } from "react";
import { ArrowRight, Building2 } from "lucide-react";

import PageState from "../components/PageState";
import type { UUID } from "../types/api";
import type { ReviewItem, ReviewPriority } from "../types/ui";

interface ReviewQueuePageProps {
  corrections: ReactNode;
  items: ReviewItem[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onSelectSupplier: (householdId: UUID) => void;
}

const priorities: Record<ReviewPriority, { label: string; tone: string }> = {
  high: { label: "High", tone: "frozen" },
  medium: { label: "Medium", tone: "pending" },
  low: { label: "Low", tone: "neutral" },
};
const filters = ["all", "high", "medium", "low"] as const;

function ReviewQueuePage({ corrections, items, loading, error, onRetry, onSelectSupplier }: ReviewQueuePageProps) {
  const [priority, setPriority] = useState<"all" | ReviewPriority>("all");
  const counts = { all: items.length, high: 0, medium: 0, low: 0 };
  for (const item of items) counts[item.priority]++;
  const visible = priority === "all" ? items : items.filter((item) => item.priority === priority);

  return (
    <>
      <header className="page-heading"><h1>Review queue</h1></header>
      {corrections}
      <section className="review-worklist" aria-labelledby="review-items">
        <header className="review-worklist__header">
          <div>
            <h2 id="review-items">Open items</h2>
            <p>Open a supplier to review the flagged evidence.</p>
          </div>
          {!loading && !error && items.length > 0 && (
            <div className="review-filters" role="group" aria-label="Filter by priority">
              {filters.filter((filter) => counts[filter] > 0 || filter === priority).map((filter) => (
                <button key={filter} type="button" className="button button--secondary" aria-pressed={priority === filter}
                  onClick={() => setPriority(filter)}>
                  {filter === "all" ? "All" : priorities[filter].label}
                  <span className="review-filters__count">{counts[filter]}</span>
                </button>
              ))}
            </div>
          )}
        </header>
        {loading ? <PageState kind="loading" message="Loading open items." />
          : error ? <PageState kind="error" message={error} onRetry={onRetry} />
          : visible.length === 0 ? (
            <PageState kind="empty" message={items.length ? "No items at this priority." : "No open review items."} />
          ) : (
            <ul className="review-list">
              {visible.map((item) => (
                <li key={item.id} className="review-card">
                  <div className="review-card__header">
                    <span className="review-card__icon"><Building2 aria-hidden="true" /></span>
                    <strong>{item.supplierName}</strong>
                    <span className={`status status--${priorities[item.priority].tone}`}>{priorities[item.priority].label} priority</span>
                  </div>
                  <h3>{item.summary}</h3>
                  <dl className="review-card__facts">
                    <div><dt>Check</dt><dd>{item.category}</dd></div>
                    <div><dt>District</dt><dd>{item.district}</dd></div>
                  </dl>
                  <div className="review-card__actions">
                    <button className="button button--primary" type="button"
                      aria-label={`Review supplier: ${item.supplierName}, ${item.summary}`}
                      onClick={() => onSelectSupplier(item.householdId)}>
                      Review supplier <ArrowRight aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
      </section>
    </>
  );
}

export default ReviewQueuePage;
