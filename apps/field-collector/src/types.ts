export type UUID = string;
export type MalaysiaState = "sabah" | "sarawak";
export type LandType = "native_title" | "country_lease" | "field_register" | "provisional_lease" | "native_customary_rights" | "leased" | "untransferred_inheritance" | "scheme_land";
export type DocumentType = "sabah_native_title" | "sabah_country_lease" | "sabah_field_register" | "sarawak_provisional_lease" | "jabatan_tanah_survei_permission" | "tenancy_agreement" | "landlord_identity" | "landlord_title" | "co_owner_list" | "settler_agreement" | "scheme_number";
export type SignatureMethod = "signature" | "thumbprint";
export type EvidenceCategory = "product_quantity" | "geolocation" | "land_ownership" | "deforestation_proof" | "labour_consent" | "documentation_pack";
export type GapStatus = "present" | "missing" | "needs_verification";
export interface HouseholdCreate { name: string; postal_address: string; email: string; district: string; }
export interface HouseholdSummary { household_id: UUID; mill_id: UUID; name: string; district: string; status: "pending" | "cleared" | "frozen"; }
export interface PlotRecord { id: UUID; mill_id: UUID; household_id: UUID; polygon: [number, number][]; centroid_lat: string; centroid_lon: string; area_ha: string; collected_by: string; collected_at: string; }
export interface GapAssessmentCreate { assessed_by: string; items: Array<{ category: EvidenceCategory; status: GapStatus; notes: string | null }>; }
export interface LandOwnershipAssessmentCreate { state: MalaysiaState; land_type: LandType; assessed_by: string; documents_collected: DocumentType[]; }
export interface LabourDeclarationCreate { labour_arrangement_description: string; no_child_labour_confirmed: boolean; has_land_dispute: boolean; land_dispute_notes: string | null; signature_method: SignatureMethod; collected_by: string; collected_at: string; }
export interface ConsentRecordCreate { mykad_last4: string; credit_referral_consent_given: boolean; signature_method: SignatureMethod; collected_by: string; collected_at: string; }
export interface PlotCreate { polygon: [number, number][]; centroid_lat: string; centroid_lon: string; area_ha: string; collected_by: string; collected_at: string; }
export interface FieldVerificationCheckCreate { gnss_checkin_lat: string; gnss_checkin_lon: string; gnss_checkin_at: string; photo_lat: string; photo_lon: string; photo_taken_at: string; title_area_ha: string; recorded_by: string; }
export interface Mill { id: UUID; name: string; state: MalaysiaState; is_active: boolean; }
export interface User { id: UUID; email: string; role: "admin" | "mill_user"; mill_id: UUID | null; }
export interface LandDocumentRule { rule_version: string; state: MalaysiaState; land_type: LandType; requirements: Array<{ document_type: DocumentType; is_hard_fail: boolean }>; }
export type OutboxKind = "household" | "gap" | "land" | "labour" | "consent" | "plot" | "field";
export type OutboxStatus = "draft" | "queued" | "syncing" | "synced" | "conflict" | "error";
export type OutboxPayload = HouseholdCreate | GapAssessmentCreate | LandOwnershipAssessmentCreate | LabourDeclarationCreate | ConsentRecordCreate | PlotCreate | FieldVerificationCheckCreate;
export interface OutboxItem { id: UUID; millId: UUID; kind: OutboxKind; localHouseholdId: UUID; localPlotId?: UUID; payload: OutboxPayload; status: OutboxStatus; attempted?: boolean; error?: string; invalidFields?: string[]; serverId?: UUID; resultStatus?: string; createdAt: string; correction?: CorrectionState; waitingFor?: "household" | "plot"; }

export interface ExistingEvidence {
  id: UUID;
  kind: Exclude<OutboxKind, "household">;
  plot_id: UUID | null;
}

export interface HouseholdEvidence {
  household_id: UUID;
  records: ExistingEvidence[];
}

export interface CorrectionState {
  reason: string;
  sourceId?: UUID;
  review?: "pending" | "approved" | "rejected";
  reviewNote?: string;
}
