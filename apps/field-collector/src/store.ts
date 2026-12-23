import { openDB } from "idb";
import type { LandDocumentRule, Mill, OutboxItem, OutboxKind, OutboxPayload, UUID } from "./types";

const db = openDB("tapak-field-v1", 1, { upgrade(database) {
  database.createObjectStore("outbox", { keyPath: "id" });
  database.createObjectStore("mapping", { keyPath: "localId" });
  database.createObjectStore("rules", { keyPath: "key" });
  database.createObjectStore("mills", { keyPath: "id" });
} });
export const listOutbox = async (millId: UUID) => (await (await db).getAll("outbox") as OutboxItem[]).filter((item) => item.millId === millId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
export async function queue(millId: UUID, kind: OutboxKind, localHouseholdId: UUID, payload: OutboxPayload, localPlotId?: UUID) {
  const item: OutboxItem = { id: crypto.randomUUID(), millId, kind, localHouseholdId, localPlotId, payload, status: "queued", createdAt: new Date().toISOString() };
  await (await db).put("outbox", item); return item;
}
export async function saveItem(item: OutboxItem) { await (await db).put("outbox", item); }
export async function mapId(localId: UUID, serverId: UUID) { await (await db).put("mapping", { localId, serverId }); }
export async function serverId(localId: UUID): Promise<UUID | undefined> { return (await (await db).get("mapping", localId))?.serverId; }
export async function cacheMills(values: Mill[]) { const database = await db; for (const value of values) await database.put("mills", value); }
export async function cachedMills(): Promise<Mill[]> { return await (await db).getAll("mills") as Mill[]; }
export async function cacheRule(value: LandDocumentRule) { await (await db).put("rules", { ...value, key: `${value.state}/${value.land_type}` }); }
export async function cachedRules(): Promise<LandDocumentRule[]> { return await (await db).getAll("rules") as LandDocumentRule[]; }
