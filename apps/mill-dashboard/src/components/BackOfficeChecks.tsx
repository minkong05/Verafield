import { useState, type FormEvent } from "react";
import { createDeforestationCheck, createNationalSystemsLookup, createYieldLicenceCheck } from "../api/supplierDetail";
import { ApiError } from "../api/client";
import { usesMockData } from "../data/dashboard";
import { mockDeforestation, mockNational, mockYield } from "../data/backOfficeChecks";
import type { SupplierDetail } from "../types/ui";
import type { DeforestationCheckCreate, NationalSystemsLookupCreate, YieldLicenceCheckCreate, UUID } from "../types/api";

type Kind = "deforestation" | "yield" | "national";
const fields: Record<Kind, Array<[string, string, string]>> = {
  deforestation: [
    ["forest_area_ha", "Forest area (ha)", "number"], ["tree_height_m", "Tree height (m)", "number"],
    ["canopy_cover_pct", "Canopy cover (%)", "number"], ["pre_2020_imagery_date", "Pre-2021 imagery date", "date"],
    ["post_2020_imagery_date", "Post-2020 imagery date", "date"],
    ["predominantly_agricultural_or_urban", "Predominantly agricultural or urban", "checkbox"],
    ["forest_loss_detected", "Forest loss detected", "checkbox"], ["review_inconclusive", "Review inconclusive", "checkbox"],
  ],
  yield: [["mpob_licensed_area_ha", "Licensed area (ha)", "number"], ["annual_output_kg", "Annual output (kg)", "number"], ["regional_yield_benchmark_kg_per_ha", "Regional yield benchmark (kg/ha)", "number"]],
  national: [["mpob_licence_number", "MPOB licence number", "text"], ["sims_transaction_volume_kg", "SIMS volume (kg)", "number"], ["regional_yield_benchmark_kg_per_ha", "Regional yield benchmark (kg/ha)", "number"], ["geosawit_mapping_exists", "GeoSAWIT mapping exists", "checkbox"], ["geosawit_reference", "GeoSAWIT reference (optional)", "text"], ["emspo_certification_status", "e-MSPO certification status", "text"]],
};

interface Props { detail: SupplierDetail; email: string; onSaved: () => void; }

export default function BackOfficeChecks({ detail, email, onSaved }: Props) {
  const [kind, setKind] = useState<Kind>("deforestation");
  const [plotId, setPlotId] = useState<UUID>(detail.plots[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const existing = kind === "deforestation" ? detail.deforestationChecks.some((check) => check.plot_id === plotId) : kind === "yield" ? Boolean(detail.yieldLicenceCheck) : Boolean(detail.nationalSystems);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const value = (key: string) => String(data.get(key) ?? "");
    const checked = (key: string) => data.has(key);
    const mill = detail.supplier.mill_id;
    const household = detail.supplier.household_id;
    if (kind === "deforestation" && (value("pre_2020_imagery_date") > "2020-12-31" || value("post_2020_imagery_date") <= "2020-12-31")) {
      setMessage("Use one image on or before 31 Dec 2020 and one after."); return;
    }
    setBusy(true);
    try {
      {
        if (kind === "deforestation") {
          const body: DeforestationCheckCreate = { forest_area_ha: value("forest_area_ha"), tree_height_m: value("tree_height_m"), canopy_cover_pct: value("canopy_cover_pct"), pre_2020_imagery_date: value("pre_2020_imagery_date"), post_2020_imagery_date: value("post_2020_imagery_date"), predominantly_agricultural_or_urban: checked("predominantly_agricultural_or_urban"), forest_loss_detected: checked("forest_loss_detected"), review_inconclusive: checked("review_inconclusive"), reviewed_by: email };
          if (usesMockData) mockDeforestation(household, plotId, body); else await createDeforestationCheck(mill, household, plotId, body);
        } else if (kind === "yield") {
          const body: YieldLicenceCheckCreate = { mpob_licensed_area_ha: value("mpob_licensed_area_ha"), annual_output_kg: value("annual_output_kg"), regional_yield_benchmark_kg_per_ha: value("regional_yield_benchmark_kg_per_ha"), recorded_by: email };
          if (usesMockData) mockYield(household, body); else await createYieldLicenceCheck(mill, household, body);
        } else {
          const body: NationalSystemsLookupCreate = { mpob_licence_number: value("mpob_licence_number"), sims_transaction_volume_kg: value("sims_transaction_volume_kg"), regional_yield_benchmark_kg_per_ha: value("regional_yield_benchmark_kg_per_ha"), geosawit_mapping_exists: checked("geosawit_mapping_exists"), geosawit_reference: value("geosawit_reference") || null, emspo_certification_status: value("emspo_certification_status"), looked_up_by: email };
          if (usesMockData) mockNational(household, body); else await createNationalSystemsLookup(mill, household, body);
        }
      }
      setMessage(usesMockData ? "Saved in preview mode." : "Check recorded.");
      form.reset();
      onSaved();
    } catch (error) {
      setMessage(error instanceof ApiError && error.status === 409 ? "Already recorded for this supplier or plot." : error instanceof Error ? error.message : "Could not record check.");
    } finally { setBusy(false); }
  }

  return <section className="drawer-section drawer-checks">
    <h3>Record checks</h3>
    <label>Check type
      <select className="input" value={kind} onChange={(event) => {
        setKind(event.target.value as Kind);
        setMessage("");
      }}>
        <option value="deforestation">Deforestation</option>
        <option value="yield">Yield and licence</option>
        <option value="national">National systems</option>
      </select>
    </label>
    {kind === "deforestation" && <label>Plot
      <select className="input" value={plotId} onChange={(event) => setPlotId(event.target.value)}>
        {detail.plots.map((plot, index) => <option key={plot.id} value={plot.id}>Plot {index + 1} · {plot.id.slice(-8)}</option>)}
      </select>
    </label>}
    {existing ? <p className="text-muted">Already recorded.</p> : kind === "deforestation" && !plotId
      ? <p className="text-muted">Add a plot first.</p>
      : <form onSubmit={submit}>
        {fields[kind].map(([name, label, type]) => type === "checkbox"
          ? <label className="drawer-checks__checkbox" key={name}><input name={name} type="checkbox" />{label}</label>
          : <label key={name}>{label}<input className="input" name={name} type={type}
            required={name !== "geosawit_reference"} min={type === "number" ? 0 : undefined}
            step={type === "number" ? "any" : undefined} /></label>)}
        <button className="button button--primary" type="submit" disabled={busy}>{busy ? "Saving…" : "Record check"}</button>
      </form>}
    {message && <p role="status">{message}</p>}
  </section>;
}
