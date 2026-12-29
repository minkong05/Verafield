import { ArrowRight, ClipboardList, FileCheck2, RotateCcw, TriangleAlert, Users } from "lucide-react";

import { getBatchReadiness, packStatus, type PlotOption } from "../data/batches";
import type { EvidencePackRecord } from "../hooks/useEvidencePacks";
import type { Batch, MillDashboardSupplier, RenewalStatus, UUID } from "../types/api";
import type { ReviewItem } from "../types/ui";

interface OverviewPageProps {
  suppliers: MillDashboardSupplier[];
  renewals: RenewalStatus[];
  batches: Batch[];
  usingMocks: boolean;
  review: { items: ReviewItem[]; loading: boolean; error: string | null } | null;
  packRecords: Record<UUID, EvidencePackRecord>;
  packLoading: boolean;
  packError: string | null;
  plots: Map<UUID, PlotOption>;
  plotError: string | null;
  onViewSuppliers: () => void;
  onReview: () => void;
  onOpenSupplier: (id: UUID) => void;
  onViewPacks: () => void;
  onViewRenewals: () => void;
  onCreate: () => void;
}

export default function OverviewPage(props: OverviewPageProps) {
  const {
    suppliers, renewals, batches, usingMocks, review, packRecords, packLoading, packError,
    plots, plotError, onViewSuppliers, onReview, onOpenSupplier, onViewPacks, onViewRenewals, onCreate,
  } = props;
  const priorityItems = review?.items.filter((item) => item.priority === "high") ?? [];
  const orderedItems = [...(review?.items ?? [])].sort(
    (first, second) => Number(second.priority === "high") - Number(first.priority === "high"),
  );
  const statuses = batches.map((batch) => {
    const record = packRecords[batch.id];
    const readiness = !record || packLoading || packError
      ? "unknown" : getBatchReadiness(batch, plots).state;
    return { batch, ...packStatus(record?.state === "ready", readiness, record?.state === "blocked") };
  });
  const readyCount = statuses.filter((item) => item.label === "Ready to generate").length;
  const blockedCount = statuses.filter((item) => item.label === "Blocked").length;
  const generatedCount = statuses.filter((item) => item.label === "Generated").length;
  const readinessKnown = statuses.every((item) => item.label !== "Unconfirmed");
  const lapsed = renewals.filter((item) => item.lapsed);
  const supplierStatuses = [
    { status: "cleared", label: "Cleared" },
    { status: "pending", label: "Pending" },
    { status: "frozen", label: "Frozen" },
  ].map((entry) => ({ ...entry, count: suppliers.filter((supplier) => supplier.status === entry.status).length }));
  const metrics = review ? [
    { label: "Priority flags", value: review.loading || review.error ? "—" : priorityItems.length, icon: TriangleAlert },
    { label: "Open flags", value: review.loading || review.error ? "—" : orderedItems.length, icon: ClipboardList },
    { label: "Suppliers", value: suppliers.length, icon: Users },
  ] : [
    { label: "Ready to generate", value: readinessKnown ? readyCount : "—", icon: FileCheck2 },
    { label: "Blocked batches", value: readinessKnown ? blockedCount : "—", icon: TriangleAlert },
    { label: "Packs generated", value: packLoading || packError ? "—" : generatedCount, icon: ClipboardList },
  ];

  return <>
    <header className="page-heading">
      <h1>Overview</h1>
      {usingMocks && <span className="data-source-note">Demo data</span>}
    </header>

    <section className="overview-summary" aria-label={review ? "Review summary" : "Batch summary"}>
      <div className="overview-focus">
        <div><span>{metrics[0].label}</span><strong>{metrics[0].value}</strong></div>
        <button className="button overview-focus__action" type="button" onClick={review ? onReview : onCreate}>
          {review ? "Open review queue" : "Create batch"} <ArrowRight aria-hidden="true" />
        </button>
      </div>
      <dl className="overview-totals">
        {metrics.slice(1).map(({ label, value, icon: Icon }) => <div key={label}>
          <dt><Icon aria-hidden="true" />{label}</dt><dd>{value}</dd>
        </div>)}
      </dl>
    </section>

    <div className="overview-layout">
      {review ? <section className="data-panel">
        <header className="data-panel__header"><h2 className="overview-panel-title"><span className="overview-panel-icon"><ClipboardList aria-hidden="true" /></span>Review flags</h2></header>
        {review.loading ? <p className="panel-empty">Checking flags…</p> : review.error ? <p className="panel-empty">Could not load flags.</p> : orderedItems.length ? (
          <div className="compact-list">
            {orderedItems.slice(0, 5).map((item) => (
              <button key={item.id} className="overview-row" data-priority={item.priority} onClick={() => onOpenSupplier(item.householdId)}>
                <span><strong>{item.supplierName}</strong><small>{item.summary}</small></span>
                {item.priority === "high" && <span className="status status--frozen">High priority</span>}
              </button>
            ))}
          </div>
        ) : <p className="panel-empty">No open flags.</p>}
      </section> : <section className="data-panel">
        <header className="data-panel__header"><h2 className="overview-panel-title"><span className="overview-panel-icon"><FileCheck2 aria-hidden="true" /></span>Recent batches</h2><button className="icon-button panel-link" type="button" aria-label="View packs" title="View packs" onClick={onViewPacks}><ArrowRight aria-hidden="true" /></button></header>
        {(packError || plotError) && <p className="panel-empty">Could not check all batches.</p>}
        {statuses.length > 0 ? statuses.slice(0, 5).map(({ batch, label, tone }) => (
          <div key={batch.id} className="compact-list__item">
            <div><strong>{batch.trade_name}</strong><span>{batch.recipient_name} · {batch.id.slice(-8)}</span></div>
            <span className={`status status--${tone}`}>{label}</span>
          </div>
        )) : <p className="panel-empty">No batches yet.</p>}
      </section>}

      <aside className="overview-side">
        <section className="data-panel">
          <header className="data-panel__header"><h2 className="overview-panel-title"><span className="overview-panel-icon"><RotateCcw aria-hidden="true" /></span>Renewals</h2><button className="icon-button panel-link" type="button" aria-label="View renewals" title="View renewals" onClick={onViewRenewals}><ArrowRight aria-hidden="true" /></button></header>
          {lapsed.length > 0 ? lapsed.slice(0, 3).map((item) => (
            <div className="compact-list__item" key={item.household_id}>
              <div><strong>{item.name}</strong><span>{item.district}</span></div>
              <span className="status status--frozen">Lapsed</span>
            </div>
          )) : <p className="panel-empty">No lapsed renewals.</p>}
        </section>
        <section className="data-panel">
          <header className="data-panel__header"><h2 className="overview-panel-title"><span className="overview-panel-icon"><Users aria-hidden="true" /></span>Suppliers</h2><button className="icon-button panel-link" type="button" aria-label="View suppliers" title="View suppliers" onClick={onViewSuppliers}><ArrowRight aria-hidden="true" /></button></header>
          {suppliers.length ? (
            <div className="supplier-progress">
              <div className="supplier-progress__bar" aria-hidden="true">
                {supplierStatuses.filter(({ count }) => count > 0).map(({ status, count }) => (
                  <span key={status} data-status={status} style={{ flexGrow: count }} />
                ))}
              </div>
              <dl className="supplier-progress__legend" aria-label="Supplier status breakdown">
                {supplierStatuses.map(({ status, label, count }) => (
                  <div key={status} data-status={status}><dt>{label}</dt><dd>{count}</dd></div>
                ))}
              </dl>
            </div>
          ) : <p className="panel-empty">No suppliers yet.</p>}
        </section>
      </aside>
    </div>
  </>;
}
