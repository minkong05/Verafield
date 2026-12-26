import { households, plots, rule } from "./api";
import { saveVisit } from "./store";
import type { LandType, MalaysiaState, UUID } from "./types";

export const landTypes: Record<MalaysiaState, LandType[]> = {
  sabah: ["native_title", "country_lease", "field_register", "leased", "untransferred_inheritance", "scheme_land"],
  sarawak: ["provisional_lease", "native_customary_rights", "leased", "untransferred_inheritance", "scheme_land"],
};

export const ruleKeys = Object.entries(landTypes).flatMap(([state, types]) =>
  types.map((type) => ({ state: state as MalaysiaState, type })),
);

export async function prepareVisit(millId: UUID) {
  const [directory, rules] = await Promise.all([
    households(millId),
    Promise.all(ruleKeys.map(({ state, type }) => rule(state, type))),
  ]);
  const savedPlots = [];
  for (let index = 0; index < directory.length; index += 6) {
    const group = directory.slice(index, index + 6);
    const results = await Promise.all(group.map(({ household_id }) => plots(millId, household_id)));
    savedPlots.push(...results.flat());
  }
  return saveVisit(millId, directory, savedPlots, rules);
}
