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
  const cleared = suppliers.filter((supplier) => supplier.status === "cleared").length;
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
      <div className="overview-actions">
        {usingMocks && <span className="data-source-note">Demo data</span>}
        <button className="button button--primary" onClick={review ? onReview : onCreate}>
          {review ? "Open review queue" : "Create batch"}
        </button>
      </div>
    </header>

    <section className="overview-metrics overview-metrics--role" aria-label={review ? "Review summary" : "Batch summary"}>
      {metrics.map(({ label, value, icon: Icon }, index) => (
        <article className={`metric-card${index === 0 ? " metric-card--featured" : ""}`} key={label}>
          <span className="metric-card__icon"><Icon aria-hidden="true" /></span>
          <div><p>{label}</p><strong>{value}</strong></div>
        </article>
      ))}
    </section>

    <div className="overview-layout">
      {review ? <section className="data-panel">
        <header className="data-panel__header"><h2 className="overview-panel-title"><span className="overview-panel-icon"><ClipboardList aria-hidden="true" /></span>Review flags</h2><button className="text-button" onClick={onReview}>View queue <ArrowRight aria-hidden="true" /></button></header>
        {review.loading ? <p className="panel-empty">Checking flags…</p> : review.error ? <p className="panel-empty">Could not load flags.</p> : orderedItems.length ? (
          <div className="compact-list">
            {orderedItems.slice(0, 5).map((item) => (
              <button key={item.id} className="overview-row" onClick={() => onOpenSupplier(item.householdId)}>
                <span><strong>{item.supplierName}</strong><small>{item.summary}</small></span>
                <span className={`status status--${item.priority === "high" ? "frozen" : "pending"}`}>{item.priority === "high" ? "High" : "Review"}</span>
              </button>
            ))}
          </div>
        ) : <p className="panel-empty">No open flags.</p>}
      </section> : <section className="data-panel">
        <header className="data-panel__header"><h2 className="overview-panel-title"><span className="overview-panel-icon"><FileCheck2 aria-hidden="true" /></span>Recent batches</h2><button className="text-button" onClick={onViewPacks}>View packs <ArrowRight aria-hidden="true" /></button></header>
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
          <header className="data-panel__header"><h2 className="overview-panel-title"><span className="overview-panel-icon"><RotateCcw aria-hidden="true" /></span>Renewals</h2><button className="text-button" onClick={onViewRenewals}>View renewals <ArrowRight aria-hidden="true" /></button></header>
          {lapsed.length > 0 ? lapsed.slice(0, 3).map((item) => (
            <div className="compact-list__item" key={item.household_id}>
              <div><strong>{item.name}</strong><span>{item.district}</span></div>
              <span className="status status--frozen">Lapsed</span>
            </div>
          )) : <p className="panel-empty">No lapsed renewals.</p>}
        </section>
        <section className="data-panel">
          <header className="data-panel__header"><h2 className="overview-panel-title"><span className="overview-panel-icon"><Users aria-hidden="true" /></span>Suppliers</h2><button className="text-button" onClick={onViewSuppliers}>View suppliers <ArrowRight aria-hidden="true" /></button></header>
          {suppliers.length ? (
            <div className="supplier-progress">
              <div className="supplier-progress__counts">
                <strong>{cleared} of {suppliers.length} cleared</strong>
                <span>{suppliers.length - cleared} need attention</span>
              </div>
              <progress aria-label="Suppliers cleared" value={cleared} max={suppliers.length} />
            </div>
          ) : <p className="panel-empty">No suppliers yet.</p>}
        </section>
      </aside>
    </div>
  </>;
}
