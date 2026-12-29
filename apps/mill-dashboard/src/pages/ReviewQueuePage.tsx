import { useState, type ReactNode } from "react";
import { ArrowRight, ClipboardList, MapPin, TriangleAlert } from "lucide-react";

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

const priorities: Record<ReviewPriority, string> = { high: "High", medium: "Medium", low: "Low" };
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
      <section className="review-worklist" aria-label="Open review items">
        <header className="review-worklist__header">
          {!loading && !error && items.length > 0 && (
            <div className="review-filters" role="group" aria-label="Filter by priority">
              {filters.filter((filter) => counts[filter] > 0 || filter === priority).map((filter) => (
                <button key={filter} type="button" className="button button--secondary" aria-pressed={priority === filter}
                  onClick={() => setPriority(filter)}>
                  {filter === "all" ? "All" : priorities[filter]}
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
                <li key={item.id}>
                  <button className="review-entry" type="button"
                    aria-label={`Review supplier: ${item.supplierName}, ${item.summary}`}
                    onClick={() => onSelectSupplier(item.householdId)}>
                    <span className={`review-entry__icon review-entry__icon--${item.priority}`}><TriangleAlert aria-hidden="true" /></span>
                    <span className="review-entry__text"><strong>{item.summary}</strong><span>{item.supplierName}</span></span>
                    <span className="review-entry__context">
                      <span><ClipboardList aria-hidden="true" />{item.category}</span>
                      {item.district && <span><MapPin aria-hidden="true" />{item.district}</span>}
                    </span>
                    {item.priority === "high" && <span className="status status--frozen">High priority</span>}
                    <ArrowRight className="review-entry__open" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
      </section>
    </>
  );
}

export default ReviewQueuePage;
