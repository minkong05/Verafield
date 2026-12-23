import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import { listOutbox, queue } from "./store";
import { syncOutbox } from "./sync";

it("persists offline records and syncs them in parent order without changing capture times", async () => {
  vi.stubGlobal("localStorage", { getItem: () => null });
  const calls: Array<{ path: string; body: Record<string, unknown> }> = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ path: url, body: JSON.parse(String(init.body)) as Record<string, unknown> });
    const id = calls.length === 1 ? "server-household" : calls.length === 2 ? "server-plot" : `record-${calls.length}`;
    return { ok: true, status: 201, json: async () => ({ id }) };
  }));
  const mill = "mill-test"; const household = "local-household"; const plot = "local-plot";
  await queue(mill, "field", household, { gnss_checkin_lat: "5.123456", gnss_checkin_lon: "116.123456", gnss_checkin_at: "2026-01-02T03:04:05Z", photo_lat: "5.123456", photo_lon: "116.123456", photo_taken_at: "2026-01-02T03:05:06Z", title_area_ha: "1.2000", recorded_by: "officer" }, plot);
  await queue(mill, "plot", household, { polygon: [[116, 5], [116.01, 5], [116.01, 5.01]], centroid_lat: "5.003333", centroid_lon: "116.006667", area_ha: "1.2000", collected_by: "officer", collected_at: "2026-01-02T02:00:00Z" }, plot);
  await queue(mill, "household", household, { name: "Test", postal_address: "Address", email: "a@example.test", district: "District" });
  expect((await listOutbox(mill)).length).toBe(3);
  await syncOutbox(mill);
  expect(calls.map((call) => call.path)).toEqual([
    "/api/mills/mill-test/households",
    "/api/mills/mill-test/households/server-household/plots",
    "/api/mills/mill-test/households/server-household/plots/server-plot/field-verification-check",
  ]);
  expect(calls[1].body.collected_at).toBe("2026-01-02T02:00:00Z");
  expect(calls[2].body.photo_taken_at).toBe("2026-01-02T03:05:06Z");
  expect((await listOutbox(mill)).every((item) => item.status === "synced")).toBe(true);
  vi.unstubAllGlobals();
});

it("stops retrying a create-once conflict", async () => {
  vi.stubGlobal("localStorage", { getItem: () => null });
  const fetchMock = vi.fn(async () => ({ ok: false, status: 409, json: async () => ({ detail: "already exists" }) }));
  vi.stubGlobal("fetch", fetchMock);
  const mill = "mill-conflict";
  await queue(mill, "household", "local-conflict", { name: "Test", postal_address: "Address", email: "a@example.test", district: "District" });
  await syncOutbox(mill);
  await syncOutbox(mill);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect((await listOutbox(mill))[0].status).toBe("conflict");
  vi.unstubAllGlobals();
});
