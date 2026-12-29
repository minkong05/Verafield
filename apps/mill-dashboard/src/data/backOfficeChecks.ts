import { supplierDetails } from "../mocks/dashboard";
import type { DeforestationCheckCreate, NationalSystemsLookupCreate, UUID, YieldLicenceCheckCreate } from "../types/api";

export function mockDeforestation(householdId: UUID, plotId: UUID, body: DeforestationCheckCreate) {
  supplierDetails[householdId].deforestationChecks.push({ plot_id: plotId, status: body.review_inconclusive ? "needs_review" : body.forest_loss_detected ? "non_compliant" : "compliant", forest_loss_detected: body.forest_loss_detected, review_inconclusive: body.review_inconclusive, reviewed_by: body.reviewed_by, reviewed_at: new Date().toISOString() });
}
export function mockYield(householdId: UUID, body: YieldLicenceCheckCreate) {
  supplierDetails[householdId].yieldLicenceCheck = { household_id: householdId, ...body, declared_area_ha: "0.0000", licence_mismatch: false, yield_mismatch: false, status: "cleared" };
}
export function mockNational(householdId: UUID, body: NationalSystemsLookupCreate) {
  supplierDetails[householdId].nationalSystems = { household_id: householdId, ...body, status: "cleared", looked_up_at: new Date().toISOString() };
}
