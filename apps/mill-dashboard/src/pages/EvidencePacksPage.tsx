import { ChevronDown, Download, FileText, FilePlus2, LoaderCircle, Plus } from "lucide-react";

import PageState from "../components/PageState";
import type { EvidencePackRecord } from "../hooks/useEvidencePacks";
import { blockerLabels, getBatchReadiness, type PlotOption } from "../data/batches";
import type { Batch, UUID } from "../types/api";

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en-MY", {
    day: "numeric", month: "short", year: "numeric",
    timeZone: value.length === 10 ? "UTC" : undefined,
  }).format(new Date(value));

interface EvidencePacksPageProps {
  batches: Batch[];
  records: Record<string, EvidencePackRecord>;
  loading: boolean;
  error: string | null;
  plots: Map<UUID, PlotOption>;
  plotError: string | null;
  onRecheck: () => void;
  onReview?: () => void;
  onGenerate: (batch: Batch) => void;
  onCreate?: () => void;
}

function downloadPack(batch: Batch, record: EvidencePackRecord, geojson = false) {
  if (!record.pack) return;
  const blob = new Blob([JSON.stringify(geojson ? record.pack.geojson : record.pack, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `evidence-pack-${batch.id}.${geojson ? "geojson" : "json"}`;
  link.click();
  URL.revokeObjectURL(url);
}

function EvidencePacksPage({ batches, records, loading, error, plots, plotError, onRecheck, onReview, onGenerate, onCreate }: EvidencePacksPageProps) {
  const generated = batches.filter((batch) => records[batch.id]?.state === "ready").length;

  return (
    <>
      <header className="page-heading">
        <h1>Evidence packs</h1>
        {onCreate && <button className="button button--primary" type="button" onClick={onCreate}><Plus aria-hidden="true" /> Create batch</button>}
      </header>

      <section className="data-panel">
        {loading ? <PageState kind="loading" message="Checking evidence pack status for each batch." /> : error ? <PageState kind="error" message={error} /> : batches.length === 0 ? <PageState kind="empty" message={onCreate ? "Create a shipment batch before generating an evidence pack." : "No shipment batches are available."} /> :
        <>
          <div className="pack-progress">
            <div><strong>{generated} of {batches.length}</strong> packs generated</div>
            <progress aria-label="Evidence packs generated" value={generated} max={batches.length} />
          </div>
          <div className="pack-results">
            {batches.map((batch) => {
              const record = records[batch.id] ?? {
                state: "not_generated", pack: null, busy: false, error: null,
              };
              const issued = record.state === "ready";
              const readiness = getBatchReadiness(batch, plots);
              const blocked = !issued && (readiness.state === "blocked"
                || (readiness.state === "unknown" && record.state === "blocked"));
              const canGenerate = !issued && readiness.state === "ready";
              const status = issued ? "Generated" : blocked ? "Blocked" : canGenerate ? "Ready to generate" : "Unconfirmed";
              const tone = issued || canGenerate ? "cleared" : blocked ? "frozen" : "pending";
              return <article className="pack-card" key={batch.id}>
                <header className="pack-card__header">
                  <span className="batch-row__icon"><FileText aria-hidden="true" /></span>
                  <div><h2>{batch.trade_name}</h2><span className="text-muted">{batch.id.slice(0, 8)}</span></div>
                  <span className={`status status--${tone}`}>{status}</span>
                </header>
                <dl className="pack-card__facts">
                  <div><dt>Recipient</dt><dd>{batch.recipient_name}</dd></div>
                  <div><dt>Net mass</dt><dd>{Number(batch.net_mass_kg).toLocaleString()} kg</dd></div>
                  <div><dt>Created</dt><dd>{formatDate(batch.created_at)}</dd></div>
                </dl>
                <details className="pack-card__plots">
                  <summary><ChevronDown aria-hidden="true" />{batch.plots.length} {batch.plots.length === 1 ? "plot" : "plots"}</summary>
                  <ul>{batch.plots.map((plot) => <li key={plot.id}>
                    <span>{plots.get(plot.plot_id)?.supplier.name ?? "Plot"} · {plot.plot_id.slice(-8)}</span><span>Harvested {formatDate(plot.harvest_date)}</span>
                  </li>)}</ul>
                </details>
                {!issued && readiness.blockers.length > 0 && <p className="text-muted">
                  {readiness.blockers.map((blocker) => blockerLabels[blocker]).join(", ")}{!onReview && ". Contact TAPAK."}
                </p>}
                {!issued && readiness.state === "unknown" && plotError && <p className="text-muted">{plotError}</p>}
                {record.error && <p className="form-error" role="alert">{record.error}</p>}
                <div className="pack-card__actions">
                  {issued ? <>
                    <button className="button button--secondary" type="button" onClick={() => downloadPack(batch, record)}><Download aria-hidden="true" />JSON</button>
                    <button className="button button--secondary" type="button" onClick={() => downloadPack(batch, record, true)}><Download aria-hidden="true" />GeoJSON</button>
                  </> : !canGenerate ? <>
                    <button className="button button--secondary" type="button" onClick={onRecheck}>Recheck plots</button>
                    {blocked && onReview && <button className="button button--secondary" type="button" onClick={onReview}>Review queue</button>}
                  </> : <button className="button button--primary" type="button" disabled={record.busy} onClick={() => onGenerate(batch)}>
                    {record.busy ? <LoaderCircle className="page-state__spinner" aria-hidden="true" /> : <FilePlus2 aria-hidden="true" />}
                    {record.busy ? "Generating" : record.state === "blocked" ? "Retry generation" : "Generate pack"}
                  </button>}
                </div>
              </article>;
            })}
          </div>
        </>}
      </section>
    </>
  );
}

export default EvidencePacksPage;
