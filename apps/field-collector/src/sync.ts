import { ApiError, request } from "./api";
import { listOutbox, mapId, saveItem, serverId } from "./store";
import type { CorrectionState, OutboxItem, OutboxKind, UUID } from "./types";

const order: OutboxKind[] = ["household", "gap", "land", "labour", "consent", "plot", "field"];
type ReviewResult = { id: UUID; status: CorrectionState["review"]; review_note?: string };

export async function syncOutbox(millId: UUID): Promise<void> {
  const items = await listOutbox(millId);
  const correctionPath = `/mills/${millId}/evidence-corrections`;
  for (const item of items.filter((entry) => entry.correction?.review === "pending")) {
    try {
      const result = await request<ReviewResult>(`${correctionPath}/${item.id}`);
      item.correction = { ...item.correction!, review: result.status, reviewNote: result.review_note };
      if (result.status === "approved") {
        const source = items.find((entry) => entry.id === item.correction?.sourceId);
        if (source?.status === "synced") {
          source.payload = item.payload;
          await saveItem(source);
        }
      }
      await saveItem(item);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) throw error;
    }
  }
  for (const kind of order) for (const item of items.filter((entry) => entry.kind === kind && ["queued", "syncing"].includes(entry.status))) {
    const householdId = await serverId(item.localHouseholdId);
    const plotId = item.localPlotId ? await serverId(item.localPlotId) : undefined;
    item.waitingFor = (item.kind !== "household" || item.correction) && !householdId ? "household"
      : (item.kind === "field" || (item.kind === "plot" && item.correction)) && !plotId
        ? "plot" : undefined;
    if (item.waitingFor) {
      await saveItem(item);
      continue;
    }
    item.status = "syncing";
    item.attempted = true;
    item.error = undefined;
    item.invalidFields = undefined;
    await saveItem(item);
    try {
      const options = { method: "POST", headers: { "Content-Type": "application/json" } };
      if (item.correction) {
        const result = await request<ReviewResult>(correctionPath, {
          ...options,
          body: JSON.stringify({
            id: item.id, kind: item.kind, household_id: householdId,
            plot_id: plotId, reason: item.correction.reason, proposed: item.payload,
          }),
        });
        item.correction = { ...item.correction, review: result.status, reviewNote: result.review_note };
        item.status = "synced";
        await saveItem(item);
        continue;
      }
      const result = await request<{ id?: UUID; status?: string }>(
        `/mills/${millId}/field-submissions`, {
          ...options,
          body: JSON.stringify({
            id: item.id, kind: item.kind, payload: item.payload,
            household_id: item.kind === "household" ? undefined : householdId,
            plot_id: item.kind === "field" ? plotId : undefined,
          }),
        },
      );
      if ((item.kind === "household" || item.kind === "plot") && !result.id) throw new Error("Server did not return a record ID.");
      if (result.id && (item.kind === "household" || item.kind === "plot")) { await mapId(item.kind === "household" ? item.localHouseholdId : item.localPlotId!, result.id); item.serverId = result.id; }
      if (result.status) item.resultStatus = result.status;
      item.status = "synced";
    } catch (error) {
      item.error = error instanceof Error ? error.message : "Sync failed.";
      item.invalidFields = error instanceof ApiError ? error.fields : undefined;
      item.status = error instanceof ApiError && error.status === 409 ? "conflict" : error instanceof ApiError && error.status === 422 ? "error" : "queued";
      if (item.status === "error") item.attempted = false;
      if (error instanceof ApiError && error.status === 401) { await saveItem(item); throw error; }
    }
    await saveItem(item);
  }
}
