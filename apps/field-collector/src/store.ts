import { openDB } from "idb";
import type { VisitAccess } from "./offlineAccess";
import type { HouseholdEvidence, HouseholdSummary, LandDocumentRule, Mill, OutboxItem, OutboxKind, OutboxPayload, PlotRecord, CorrectionState, UUID } from "./types";

export interface OfflineVisit {
  preparedAt: string;
  householdIds: UUID[];
  evidence?: HouseholdEvidence[];
  access?: VisitAccess;
}

const db = openDB("tapak-field-v1", 4, { upgrade(database) {
  if (!database.objectStoreNames.contains("outbox")) database.createObjectStore("outbox", { keyPath: "id" });
  if (!database.objectStoreNames.contains("mapping")) database.createObjectStore("mapping", { keyPath: "localId" });
  if (!database.objectStoreNames.contains("rules")) database.createObjectStore("rules", { keyPath: "key" });
  if (!database.objectStoreNames.contains("mills")) database.createObjectStore("mills", { keyPath: "id" });
  if (!database.objectStoreNames.contains("households")) database.createObjectStore("households", { keyPath: "household_id" });
  if (!database.objectStoreNames.contains("plots")) database.createObjectStore("plots", { keyPath: "id" });
  if (!database.objectStoreNames.contains("drafts")) database.createObjectStore("drafts");
  if (!database.objectStoreNames.contains("visits")) database.createObjectStore("visits");
} });
export const listOutbox = async (millId: UUID) => (await (await db).getAll("outbox") as OutboxItem[]).filter((item) => item.millId === millId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
export async function queue(millId: UUID, kind: OutboxKind, localHouseholdId: UUID, payload: OutboxPayload, localPlotId?: UUID, correction?: CorrectionState, draftKey?: string) {
  const item: OutboxItem = { id: crypto.randomUUID(), millId, kind, localHouseholdId, localPlotId, payload, correction, status: "queued", createdAt: new Date().toISOString() };
  await saveItem(item, draftKey);
  return item;
}
export type FormDraft = Record<string, string[]>;

export async function getDraft(key: string): Promise<FormDraft | undefined> {
  return (await db).get("drafts", key);
}

export async function putDraft(key: string, values: FormDraft) {
  await (await db).put("drafts", values, key);
}

export async function saveItem(item: OutboxItem, draftKey?: string) {
  const transaction = (await db).transaction(["outbox", "drafts"], "readwrite");
  await transaction.objectStore("outbox").put(item);
  if (draftKey) await transaction.objectStore("drafts").delete(draftKey);
  await transaction.done;
}
export async function mapId(localId: UUID, serverId: UUID) { await (await db).put("mapping", { localId, serverId }); }
export async function serverId(localId: UUID): Promise<UUID | undefined> { return (await (await db).get("mapping", localId))?.serverId; }
export async function cacheMills(values: Mill[]) { const database = await db; for (const value of values) await database.put("mills", value); }
export async function cachedMills(): Promise<Mill[]> { return await (await db).getAll("mills") as Mill[]; }
export async function cachedRules(): Promise<LandDocumentRule[]> { return await (await db).getAll("rules") as LandDocumentRule[]; }
export async function cacheHouseholds(millId: UUID, values: HouseholdSummary[]) {
  const transaction = (await db).transaction(["households", "mapping"], "readwrite");
  const directory = transaction.objectStore("households");
  const mapping = transaction.objectStore("mapping");
  for (const row of await directory.getAll() as HouseholdSummary[]) {
    if (row.mill_id === millId) await directory.delete(row.household_id);
  }
  for (const row of values) {
    await directory.put(row);
    await mapping.put({ localId: row.household_id, serverId: row.household_id });
  }
  await transaction.done;
}
export async function cachedHouseholds(millId: UUID): Promise<HouseholdSummary[]> { return (await (await db).getAll("households") as HouseholdSummary[]).filter((item) => item.mill_id === millId); }
export async function cachePlots(values: PlotRecord[]) { const database = await db; for (const value of values) { await database.put("plots", value); await mapId(value.id, value.id); } }
export async function cachedPlots(millId: UUID, householdId: UUID): Promise<PlotRecord[]> { return (await (await db).getAll("plots") as PlotRecord[]).filter((item) => item.mill_id === millId && item.household_id === householdId); }

export async function cachedVisit(millId: UUID): Promise<OfflineVisit | undefined> {
  return (await db).get("visits", millId);
}

export async function saveVisit(
  millId: UUID,
  households: HouseholdSummary[],
  plots: PlotRecord[],
  rules: LandDocumentRule[],
  evidence: HouseholdEvidence[],
  access: VisitAccess,
): Promise<OfflineVisit> {
  const visit = {
    preparedAt: new Date().toISOString(),
    householdIds: households.map((household) => household.household_id),
    evidence,
    access,
  };
  const transaction = (await db).transaction(
    ["visits", "households", "plots", "rules", "mapping"], "readwrite",
  );
  const householdStore = transaction.objectStore("households");
  const plotStore = transaction.objectStore("plots");
  const mapping = transaction.objectStore("mapping");
  for (const row of await householdStore.getAll() as HouseholdSummary[]) {
    if (row.mill_id === millId) await householdStore.delete(row.household_id);
  }
  for (const row of await plotStore.getAll() as PlotRecord[]) {
    if (row.mill_id === millId) await plotStore.delete(row.id);
  }
  for (const row of households) {
    await householdStore.put(row);
    await mapping.put({ localId: row.household_id, serverId: row.household_id });
  }
  for (const row of plots) {
    await plotStore.put(row);
    await mapping.put({ localId: row.id, serverId: row.id });
  }
  for (const rule of rules) {
    await transaction.objectStore("rules").put({ ...rule, key: `${rule.state}/${rule.land_type}` });
  }
  await transaction.objectStore("visits").put(visit, millId);
  await transaction.done;
  return visit;
}
