import { LoaderCircle, X } from "lucide-react";
import { useState, type FormEvent } from "react";

import { blockerLabels, createBatchRecord, loadPlotOptions, type PlotOption } from "../data/batches";
import type { Batch, BatchCreateInput, MillDashboardSupplier, RenewalStatus, UUID } from "../types/api";

interface CreateBatchDialogProps {
  plots: PlotOption[] | null;
  loadError: string | null;
  onRetry: () => void;
  millId: UUID;
  suppliers: MillDashboardSupplier[];
  renewals: RenewalStatus[];
  onClose: () => void;
  onCreated: (batch: Batch) => void;
  createdBy: string;
}

const today = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

function CreateBatchDialog({
  plots, loadError, onRetry, millId, suppliers, renewals, onClose, onCreated, createdBy,
}: CreateBatchDialogProps) {
  const [selected, setSelected] = useState(new Set<UUID>());
  const [search, setSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dateLimit = today();
  const query = search.trim().toLocaleLowerCase();
  const visiblePlots = plots?.filter(({ plot, supplier }) =>
    selected.has(plot.id) || `${supplier.name} ${supplier.district} ${plot.id}`.toLocaleLowerCase().includes(query),
  );
  const selectedAreReady = [...selected].every((id) =>
    plots?.some(({ plot }) => plot.id === id && !plot.blockers.length),
  );

  function togglePlot(id: UUID, checked: boolean) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || !selected.size || !selectedAreReady) return;
    const values = new FormData(event.currentTarget);
    const payload: BatchCreateInput = {
      product_description: String(values.get("product_description")),
      trade_name: String(values.get("trade_name")),
      hs_code: String(values.get("hs_code")),
      net_mass_kg: String(values.get("net_mass_kg")),
      recipient_name: String(values.get("recipient_name")),
      recipient_postal_address: String(values.get("recipient_postal_address")),
      recipient_email: String(values.get("recipient_email")),
      created_by: createdBy,
      plots: [...selected].map((plot_id) => ({
        plot_id, harvest_date: String(values.get(`harvest-${plot_id}`) ?? ""),
      })),
    };

    if (payload.plots.some(({ harvest_date }) => !harvest_date || harvest_date > dateLimit)) {
      setError("Enter a harvest date for each plot.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const current = await loadPlotOptions(millId, suppliers, renewals);
      const ready = new Set(current.filter(({ plot }) => !plot.blockers.length).map(({ plot }) => plot.id));
      const changed = payload.plots.filter(({ plot_id }) => !ready.has(plot_id));
      if (changed.length) {
        setSelected((previous) => new Set([...previous].filter((id) => ready.has(id))));
        onRetry();
        throw new Error("Plot readiness changed. Choose ready plots again.");
      }
      const batch = await createBatchRecord(millId, payload);
      onCreated(batch);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to create batch.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <button className="drawer-backdrop" aria-label="Close create batch dialog" onClick={onClose} disabled={submitting} />
      <section className="batch-dialog" role="dialog" aria-modal="true" aria-labelledby="create-batch-title">
        <header className="drawer-header">
          <span>Evidence packs</span>
          <button className="icon-button" type="button" aria-label="Close create batch dialog" onClick={onClose} disabled={submitting}><X aria-hidden="true" /></button>
        </header>
        <form className="batch-form" onSubmit={submit}>
          <div className="batch-form__heading"><h2 id="create-batch-title">Create batch</h2></div>
          <fieldset><legend>Product</legend>
            <label><span>Product description</span><input name="product_description" defaultValue="Fresh fruit bunches" required /></label>
            <div className="form-row"><label><span>Trade name</span><input name="trade_name" defaultValue="Oil palm fruit" required /></label><label><span>HS code</span><input name="hs_code" defaultValue="120710" required /></label></div>
            <label><span>Net mass (kg)</span><input name="net_mass_kg" type="number" min="0.01" step="0.01" required /></label>
          </fieldset>
          <fieldset><legend>Recipient</legend>
            <label><span>Name</span><input name="recipient_name" required /></label>
            <label><span>Postal address</span><textarea name="recipient_postal_address" rows={2} required /></label>
            <label><span>Email</span><input name="recipient_email" type="email" required /></label>
          </fieldset>
          <fieldset disabled={submitting}>
            <legend>Source plots</legend>
            {loadError ? <div role="alert">
              <p>{loadError}</p>
              <button className="button button--secondary" type="button" onClick={onRetry}>Try again</button>
            </div> : !plots ? <p role="status">Checking plots…</p> : !plots.length ? <p>No plots yet.</p> : <>
              <label><span>Find a plot</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Supplier, district or plot ID" /></label>
              <p className="text-muted" role="status">{selected.size} selected</p>
              <div className="batch-plot-list">
                {visiblePlots?.map(({ plot, supplier }) => {
                  const blocked = plot.blockers.length > 0;
                  const checked = selected.has(plot.id);
                  return <div key={plot.id} className="batch-plot">
                    <label className="batch-plot__choice">
                      <input type="checkbox" checked={checked} disabled={blocked && !checked}
                        onChange={(event) => togglePlot(plot.id, event.target.checked)} />
                      <span><strong>{supplier.name}</strong><small>{supplier.district} · {Number(plot.area_ha)} ha · {plot.id.slice(-8)}</small></span>
                      <span className={`status status--${blocked ? "frozen" : "cleared"}`}>{blocked ? "Blocked" : "Ready"}</span>
                    </label>
                    {blocked && <p className="text-muted">{plot.blockers.map((blocker) => blockerLabels[blocker]).join(", ")}</p>}
                    {checked && !blocked && <label><span>Harvest date for {supplier.name} ({plot.id.slice(-8)})</span>
                      <input type="date" required max={dateLimit} name={`harvest-${plot.id}`} />
                    </label>}
                  </div>;
                })}
              </div>
              {!visiblePlots?.length && <p>No matching plots.</p>}
            </>}
          </fieldset>
          {error && <p className="form-error" role="alert">{error}</p>}
          <footer className="batch-form__actions"><button className="button button--secondary" type="button" onClick={onClose} disabled={submitting}>Cancel</button><button className="button button--primary" type="submit" disabled={submitting || !selected.size || !selectedAreReady}>{submitting && <LoaderCircle className="page-state__spinner" aria-hidden="true" />}{submitting ? "Creating…" : "Create batch"}</button></footer>
        </form>
      </section>
    </>
  );
}

export default CreateBatchDialog;
