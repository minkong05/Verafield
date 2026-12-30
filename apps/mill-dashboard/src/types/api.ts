export type UUID = string;
export type DateTimeString = string;
export type DateString = string;
export type DecimalString = string;

export type MillDashboardStatus = "cleared" | "pending" | "frozen";
export type NoMixingStatus = "single_source" | "mixed_sources";
export type GapStatus = "present" | "missing" | "needs_verification";
export type EvidenceCategory =
  | "product_quantity"
  | "geolocation"
  | "land_ownership"
  | "deforestation_proof"
  | "labour_consent"
  | "documentation_pack";
export type FieldVerificationStatus = "cleared" | "needs_review";
export type DeforestationStatus = "compliant" | "non_compliant" | "needs_review";
export type LandOwnershipStatus = "cleared" | "failed" | "needs_follow_up";
export type MalaysiaState = "sabah" | "sarawak";
export type UserRole = "admin" | "mill_user";

export interface LoginRequest {
  email: string;
  password: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: "bearer";
  expires_at: DateTimeString;
}

export interface User {
  id: UUID;
  email: string;
  role: UserRole;
  mill_id: UUID | null;
  is_active: boolean;
  last_signed_in_at?: DateTimeString | null;
  created_at: DateTimeString;
  updated_at: DateTimeString;
}

export interface UserCreateInput {
  email: string;
  password: string;
  role: UserRole;
  mill_id: UUID | null;
}

export interface PasswordChangeRequest {
  current_password: string;
  new_password: string;
}

export interface Mill {
  id: UUID;
  name: string;
  mpob_licence_number: string;
  postal_address: string;
  email: string;
  district: string;
  state: MalaysiaState;
  is_active: boolean;
  created_at: DateTimeString;
  updated_at: DateTimeString;
}

export interface MillContactUpdate {
  postal_address: string;
  email: string;
  district: string;
}

export interface MillCreateInput {
  name: string;
  mpob_licence_number: string;
  postal_address: string;
  email: string;
  district: string;
  state: MalaysiaState;
}

export type MillAdminUpdate = Partial<MillCreateInput> & { is_active?: boolean };

export interface MillDashboardSupplier {
  household_id: UUID;
  mill_id: UUID;
  name: string;
  district: string;
  status: MillDashboardStatus;
}

export interface Household {
  id: UUID;
  mill_id: UUID;
  name: string;
  postal_address: string;
  email: string;
  district: string;
  created_at: DateTimeString;
  updated_at: DateTimeString;
}

export interface RenewalStatus {
  household_id: UUID;
  mill_id: UUID;
  name: string;
  district: string;
  last_evidence_pack_generated_at: DateTimeString | null;
  renewal_due_at: DateTimeString | null;
  lapsed: boolean;
}

export interface BatchPlot {
  id: UUID;
  mill_id: UUID;
  batch_id: UUID;
  plot_id: UUID;
  harvest_date: DateString;
}

export interface Batch {
  id: UUID;
  mill_id: UUID;
  product_description: string;
  trade_name: string;
  hs_code: string;
  net_mass_kg: DecimalString;
  recipient_name: string;
  recipient_postal_address: string;
  recipient_email: string;
  no_mixing_status: NoMixingStatus;
  created_by: string;
  created_at: DateTimeString;
  plots: BatchPlot[];
}

export interface BatchCreateInput {
  product_description: string;
  trade_name: string;
  hs_code: string;
  net_mass_kg: DecimalString;
  recipient_name: string;
  recipient_postal_address: string;
  recipient_email: string;
  created_by: string;
  plots: Array<{ plot_id: UUID; harvest_date: DateString }>;
}

export interface EvidencePack {
  id: UUID;
  mill_id: UUID;
  batch_id: UUID;
  assembled_data: Record<string, unknown>;
  geojson: Record<string, unknown>;
  generated_by: string;
  generated_at: DateTimeString;
}

export interface ApiErrorBody {
  detail?: string | Array<{ msg: string }>;
}

export interface GapAssessmentItem {
  id: UUID;
  category: EvidenceCategory;
  status: GapStatus;
  notes: string | null;
}

export interface GapAssessment {
  id: UUID;
  mill_id: UUID;
  household_id: UUID;
  assessed_by: string;
  assessed_at: DateTimeString;
  items: GapAssessmentItem[];
}

export interface LandOwnershipAssessment {
  id: UUID;
  mill_id: UUID;
  household_id: UUID;
  state: MalaysiaState;
  land_type: string;
  rule_version: string;
  status: LandOwnershipStatus;
  assessed_by: string;
  assessed_at: DateTimeString;
  documents_collected: string[];
}

export interface Plot {
  id: UUID;
  mill_id: UUID;
  household_id: UUID;
  polygon: number[][];
  centroid_lat: DecimalString;
  centroid_lon: DecimalString;
  area_ha: DecimalString;
  collected_by: string;
  collected_at: DateTimeString;
}

export type PlotBlocker = "land" | "deforestation" | "field" | "yield_licence";

export interface MillPlotSummary {
  id: UUID;
  mill_id: UUID;
  household_id: UUID;
  area_ha: DecimalString;
  blockers: PlotBlocker[];
}

export interface ReviewQueueItem {
  id: string;
  household_id: UUID;
  supplier_name: string;
  district: string;
  category: string;
  summary: string;
  priority: "high" | "medium" | "low";
}

export interface DeforestationCheck {
  plot_id: UUID;
  status: DeforestationStatus;
  forest_loss_detected: boolean;
  review_inconclusive: boolean;
  reviewed_by: string;
  reviewed_at: DateTimeString;
}

export interface DeforestationCheckCreate {
  forest_area_ha: string; tree_height_m: string; canopy_cover_pct: string;
  predominantly_agricultural_or_urban: boolean; pre_2020_imagery_date: DateString;
  post_2020_imagery_date: DateString; forest_loss_detected: boolean;
  review_inconclusive: boolean; reviewed_by: string;
}

export interface YieldLicenceCheckCreate {
  mpob_licensed_area_ha: string; annual_output_kg: string;
  regional_yield_benchmark_kg_per_ha: string; recorded_by: string;
}

export interface NationalSystemsLookupCreate {
  mpob_licence_number: string; sims_transaction_volume_kg: string;
  regional_yield_benchmark_kg_per_ha: string; geosawit_mapping_exists: boolean;
  geosawit_reference: string | null; emspo_certification_status: string;
  looked_up_by: string;
}

export interface FieldVerificationCheck {
  plot_id: UUID;
  checkin_mismatch: boolean;
  photo_mismatch: boolean;
  area_mismatch: boolean;
  status: FieldVerificationStatus;
  recorded_by: string;
  recorded_at: DateTimeString;
}

export interface YieldLicenceCheck {
  household_id: UUID;
  mpob_licensed_area_ha: DecimalString;
  declared_area_ha: DecimalString;
  annual_output_kg: DecimalString;
  regional_yield_benchmark_kg_per_ha: DecimalString;
  licence_mismatch: boolean;
  yield_mismatch: boolean;
  status: FieldVerificationStatus;
}

export interface NationalSystemsLookup {
  household_id: UUID;
  mpob_licence_number: string;
  sims_transaction_volume_kg: DecimalString;
  geosawit_mapping_exists: boolean;
  geosawit_reference: string | null;
  emspo_certification_status: string;
  status: FieldVerificationStatus;
  looked_up_at: DateTimeString;
}

export interface LabourDeclaration {
  id: UUID;
  mill_id: UUID;
  household_id: UUID;
  labour_arrangement_description: string;
  no_child_labour_confirmed: boolean;
  has_land_dispute: boolean;
  land_dispute_notes: string | null;
  signature_method: string;
  collected_by: string;
  collected_at: DateTimeString;
}

export interface ConsentRecord {
  id: UUID;
  mill_id: UUID;
  household_id: UUID;
  mykad_last4: string;
  credit_referral_consent_given: boolean;
  signature_method: string;
  collected_by: string;
  collected_at: DateTimeString;
}
