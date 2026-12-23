import { ApiError, request } from "./api";
import { listOutbox, mapId, saveItem, serverId } from "./store";
import type { OutboxItem, OutboxKind, UUID } from "./types";

const order: OutboxKind[] = ["household", "gap", "land", "labour", "consent", "plot", "field"];
const suffix: Record<Exclude<OutboxKind, "household" | "plot" | "field">, string> = {
  gap: "gap-assessment", land: "land-ownership-assessment", labour: "labour-declaration", consent: "consent",
};

function path(item: OutboxItem, householdId?: UUID, plotId?: UUID): string {
  const base = `/mills/${item.millId}/households`;
  if (item.kind === "household") return base;
  if (!householdId) throw new Error("Waiting for household sync.");
  if (item.kind === "plot") return `${base}/${householdId}/plots`;
  if (item.kind === "field") {
    if (!plotId) throw new Error("Waiting for plot sync.");
    return `${base}/${householdId}/plots/${plotId}/field-verification-check`;
  }
  return `${base}/${householdId}/${suffix[item.kind]}`;
}

export async function syncOutbox(millId: UUID): Promise<void> {
  const items = await listOutbox(millId);
  for (const kind of order) for (const item of items.filter((entry) => entry.kind === kind && ["queued", "syncing"].includes(entry.status))) {
    const householdId = item.kind === "household" ? undefined : await serverId(item.localHouseholdId);
    const plotId = item.kind === "field" && item.localPlotId ? await serverId(item.localPlotId) : undefined;
    if (item.kind !== "household" && !householdId) continue;
    if (item.kind === "field" && !plotId) continue;
    item.status = "syncing"; item.error = undefined; await saveItem(item);
    try {
      const result = await request<{ id?: UUID }>(path(item, householdId, plotId), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(item.payload) });
      if ((item.kind === "household" || item.kind === "plot") && !result.id) throw new Error("Server did not return a record ID.");
      if (result.id && (item.kind === "household" || item.kind === "plot")) { await mapId(item.kind === "household" ? item.localHouseholdId : item.localPlotId!, result.id); item.serverId = result.id; }
      if (typeof (result as { status?: unknown }).status === "string") item.resultStatus = String((result as { status: string }).status);
      item.status = "synced";
    } catch (error) {
      item.error = error instanceof Error ? error.message : "Sync failed.";
      item.status = error instanceof ApiError && error.status === 409 ? "conflict" : error instanceof ApiError && error.status === 422 ? "error" : "queued";
      if (error instanceof ApiError && error.status === 401) { await saveItem(item); throw error; }
    }
    await saveItem(item);
  }
}
