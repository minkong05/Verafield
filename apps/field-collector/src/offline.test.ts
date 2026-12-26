import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";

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
  let failPlots = false;
  vi.stubGlobal("localStorage", { getItem: () => null });
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.endsWith("/plots") && failPlots) throw new TypeError("Connection lost");
    const [, state, landType] = url.match(/land-ownership-rules\/([^/]+)\/([^/]+)/) ?? [];
    const body = state ? { state, land_type: landType, requirements: [] }
      : url.endsWith("/plots") ? [plot] : directory;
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
