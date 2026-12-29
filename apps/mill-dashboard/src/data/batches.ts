import { createBatch, getMillPlots } from "../api/batches";
import type { Batch, BatchCreateInput, MillDashboardSupplier, MillPlotSummary, PlotBlocker, RenewalStatus, UUID } from "../types/api";
import { usesMockData } from "./dashboard";
import { loadSupplierDetail } from "./supplierDetail";

export const blockerLabels: Record<PlotBlocker, string> = {
  land: "Land ownership",
  deforestation: "Deforestation",
  field: "Field check",
  yield_licence: "Yield or licence",
};

export interface PlotOption {
  plot: MillPlotSummary;
  supplier: MillDashboardSupplier;
}

export async function loadPlotOptions(
  millId: UUID,
  suppliers: MillDashboardSupplier[],
  renewals: RenewalStatus[],
): Promise<PlotOption[]> {
  if (!usesMockData) {
    const byHousehold = new Map(suppliers.map((supplier) => [supplier.household_id, supplier]));
    const plots = await getMillPlots(millId);
    if (plots.some((plot) => !Array.isArray(plot.blockers))) {
      throw new Error("Plot readiness is unavailable. Refresh the API.");
    }
    return plots.flatMap((plot) => {
      const supplier = byHousehold.get(plot.household_id);
      return supplier ? [{ plot, supplier }] : [];
    });
  }
  const details = await Promise.all(suppliers.map((supplier) =>
    loadSupplierDetail(supplier, renewals.find((renewal) => renewal.household_id === supplier.household_id) ?? null),
  ));
  return details.flatMap((detail) => {
    const blockers: PlotBlocker[] = [];
    if (detail.landOwnership?.status !== "cleared") blockers.push("land");
    if (detail.plots.some((plot) => !detail.deforestationChecks.some(
      (check) => check.plot_id === plot.id && check.status === "compliant",
    ))) blockers.push("deforestation");
    if (detail.plots.some((plot) => !detail.fieldVerificationChecks.some(
      (check) => check.plot_id === plot.id && check.status === "cleared",
    ))) blockers.push("field");
    if (detail.yieldLicenceCheck?.status !== "cleared") blockers.push("yield_licence");
    return detail.plots.map((plot) => ({ plot: { ...plot, blockers }, supplier: detail.supplier }));
  });
}

export async function createBatchRecord(millId: UUID, payload: BatchCreateInput): Promise<Batch> {
  if (!usesMockData) return createBatch(millId, payload);
  const id = crypto.randomUUID();
  return {
    id,
    mill_id: millId,
    ...payload,
    no_mixing_status: payload.plots.length > 1 ? "mixed_sources" : "single_source",
    created_at: new Date().toISOString(),
    plots: payload.plots.map((plot, index) => ({
      id: `${id}-${index}`,
      mill_id: millId,
      batch_id: id,
      ...plot,
    })),
  };
}

export function getBatchReadiness(batch: Batch, options: Map<UUID, PlotOption>) {
  const sources = batch.plots.map(({ plot_id }) => options.get(plot_id));
  const blockers = [...new Set(sources.flatMap((source) => source?.plot.blockers ?? []))];
  if (blockers.length) return { state: "blocked", blockers } as const;
  if (sources.length && sources.every(Boolean)) return { state: "ready", blockers } as const;
  return { state: "unknown", blockers } as const;
}

export function packStatus(
  issued: boolean,
  readiness: ReturnType<typeof getBatchReadiness>["state"],
  previouslyBlocked = false,
) {
  if (issued) return { label: "Generated", tone: "cleared" };
  if (readiness === "blocked" || (readiness === "unknown" && previouslyBlocked)) {
    return { label: "Blocked", tone: "frozen" };
  }
  if (readiness === "ready") return { label: "Ready to generate", tone: "cleared" };
  return { label: "Unconfirmed", tone: "pending" };
}
