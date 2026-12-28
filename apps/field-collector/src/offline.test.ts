import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";

import { canOpenVisit } from "./offlineAccess";
import { prepareVisit, ruleKeys } from "./offline";
import { cachedHouseholds, cachedPlots, cachedRules, cachedVisit } from "./store";

it("saves a complete visit and keeps it when a refresh loses connectivity", async () => {
  const millId = "visit-mill";
  const householdId = "visit-household";
  const directory = [{
    mill_id: millId, household_id: householdId, name: "Field household",
    district: "Miri", status: "pending",
  }];
  const plot = { id: "visit-plot", mill_id: millId, household_id: householdId };
  const officer = { id: "officer", email: "officer@example.test", role: "admin" };
  const evidence = [{ household_id: householdId, records: [{ id: "assessment", kind: "gap", plot_id: null }] }];
  let failPlots = false;
  vi.stubGlobal("localStorage", { getItem: () => null });
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.endsWith("/plots") && failPlots) throw new TypeError("Connection lost");
    const [, state, landType] = url.match(/land-ownership-rules\/([^/]+)\/([^/]+)/) ?? [];
    const body = state ? { state, land_type: landType, requirements: [] }
      : url.endsWith("/plots") ? [plot]
      : url.endsWith("/field-evidence") ? evidence
      : url.endsWith("/auth/me") ? officer
      : directory;
    return { ok: true, json: async () => body };
  }));
  try {
    expect(await cachedVisit(millId)).toBeUndefined();
    failPlots = true;
    await expect(prepareVisit(millId)).rejects.toThrow("Connection lost");
    expect(await cachedVisit(millId)).toBeUndefined();

    failPlots = false;
    const visit = await prepareVisit(millId);
    expect(visit.householdIds).toEqual([householdId]);
    expect(visit.evidence).toEqual(evidence);
    expect(canOpenVisit(officer, visit.access)).toBe(true);
    expect(canOpenVisit({ ...officer, id: "other-officer" }, visit.access)).toBe(false);
    expect(canOpenVisit(officer, visit.access && { ...visit.access, until: "2000-01-01T00:00:00Z" })).toBe(false);
    expect(await cachedHouseholds(millId)).toEqual(directory);
    expect(await cachedPlots(millId, householdId)).toEqual([plot]);
    expect(await cachedRules()).toHaveLength(ruleKeys.length);

    failPlots = true;
    await expect(prepareVisit(millId)).rejects.toThrow("Connection lost");
    expect(await cachedVisit(millId)).toEqual(visit);
    expect(await cachedHouseholds(millId)).toEqual(directory);
  } finally {
    vi.unstubAllGlobals();
  }
});
