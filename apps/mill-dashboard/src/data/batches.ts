import { createBatch, getMillPlots } from "../api/batches";
import type { Batch, BatchCreateInput, MillDashboardSupplier, MillPlotSummary, RenewalStatus, UUID } from "../types/api";
import { usesMockData } from "./dashboard";
import { loadSupplierDetail } from "./supplierDetail";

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
    return (await getMillPlots(millId)).flatMap((plot) => {
      const supplier = byHousehold.get(plot.household_id);
      return supplier ? [{ plot, supplier }] : [];
    });
  }
  const details = await Promise.all(suppliers.map((supplier) =>
    loadSupplierDetail(supplier, renewals.find((renewal) => renewal.household_id === supplier.household_id) ?? null),
  ));
  return details.flatMap((detail) => detail.plots.map((plot) => ({ plot, supplier: detail.supplier })));
}

export async function createBatchRecord(millId: UUID, payload: BatchCreateInput): Promise<Batch> {
  if (!usesMockData) return createBatch(millId, payload);
  const id = crypto.randomUUID();
  return {
    id,
    mill_id: millId,
    ...payload,
    no_mixing_status: "single_source",
    created_at: new Date().toISOString(),
    plots: payload.plots.map((plot, index) => ({
      id: `${id}-${index}`,
      mill_id: millId,
      batch_id: id,
      ...plot,
    })),
  };
}
