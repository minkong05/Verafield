import { openDB } from "idb";
import type { HouseholdSummary, LandDocumentRule, Mill, OutboxItem, OutboxKind, OutboxPayload, PlotRecord, CorrectionState, UUID } from "./types";

const db = openDB("tapak-field-v1", 2, { upgrade(database) {
  if (!database.objectStoreNames.contains("outbox")) database.createObjectStore("outbox", { keyPath: "id" });
  if (!database.objectStoreNames.contains("mapping")) database.createObjectStore("mapping", { keyPath: "localId" });
  if (!database.objectStoreNames.contains("rules")) database.createObjectStore("rules", { keyPath: "key" });
  if (!database.objectStoreNames.contains("mills")) database.createObjectStore("mills", { keyPath: "id" });
  if (!database.objectStoreNames.contains("households")) database.createObjectStore("households", { keyPath: "household_id" });
  if (!database.objectStoreNames.contains("plots")) database.createObjectStore("plots", { keyPath: "id" });
} });
export const listOutbox = async (millId: UUID) => (await (await db).getAll("outbox") as OutboxItem[]).filter((item) => item.millId === millId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
export async function queue(millId: UUID, kind: OutboxKind, localHouseholdId: UUID, payload: OutboxPayload, localPlotId?: UUID, correction?: CorrectionState) {
  const item: OutboxItem = { id: crypto.randomUUID(), millId, kind, localHouseholdId, localPlotId, payload, correction, status: "queued", createdAt: new Date().toISOString() };
  await (await db).put("outbox", item); return item;
}
export async function saveItem(item: OutboxItem) { await (await db).put("outbox", item); }
export async function mapId(localId: UUID, serverId: UUID) { await (await db).put("mapping", { localId, serverId }); }
export async function serverId(localId: UUID): Promise<UUID | undefined> { return (await (await db).get("mapping", localId))?.serverId; }
export async function cacheMills(values: Mill[]) { const database = await db; for (const value of values) await database.put("mills", value); }
export async function cachedMills(): Promise<Mill[]> { return await (await db).getAll("mills") as Mill[]; }
export async function cacheRule(value: LandDocumentRule) { await (await db).put("rules", { ...value, key: `${value.state}/${value.land_type}` }); }
export async function cachedRules(): Promise<LandDocumentRule[]> { return await (await db).getAll("rules") as LandDocumentRule[]; }
export async function cacheHouseholds(values: HouseholdSummary[]) { const database = await db; for (const value of values) { await database.put("households", value); await mapId(value.household_id, value.household_id); } }
export async function cachedHouseholds(millId: UUID): Promise<HouseholdSummary[]> { return (await (await db).getAll("households") as HouseholdSummary[]).filter((item) => item.mill_id === millId); }
export async function cachePlots(values: PlotRecord[]) { const database = await db; for (const value of values) { await database.put("plots", value); await mapId(value.id, value.id); } }
export async function cachedPlots(millId: UUID, householdId: UUID): Promise<PlotRecord[]> { return (await (await db).getAll("plots") as PlotRecord[]).filter((item) => item.mill_id === millId && item.household_id === householdId); }
