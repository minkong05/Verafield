import uuid
from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, StringConstraints, ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.db.models.evidence_correction import EvidenceCorrection
from backend.db.models.gap_assessment import GapAssessment
from backend.db.models.household import Household
from backend.db.models.labour_declaration import ConsentRecord, LabourDeclaration
from backend.db.models.plot import Plot
from backend.db.models.rules_engine import LandOwnershipAssessment, LandOwnershipDocument
from backend.db.models.user import User
from backend.db.models.verification_engine import (
    DeforestationCheck,
    FieldVerificationCheck,
    YieldLicenceCheck,
)
from backend.db.session import get_db
from backend.routes.dependencies import require_admin, validate_mill
from backend.services.gap_assessment.service import (
    HouseholdNotFoundError,
    InvalidChecklistError,
    get_household,
    validate_checklist_items,
)
from backend.services.rules_engine import service as land
from backend.services.verification_engine.service import field_verification_results
from packages.shared_types import (
    ConsentRecordCreate,
    FieldVerificationCheckCreate,
    GapAssessmentCreate,
    HouseholdCreate,
    LabourDeclarationCreate,
    LandOwnershipAssessmentCreate,
    PlotCreate,
)

Kind = Literal["household", "gap", "land", "labour", "consent", "plot", "field"]
Note = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]
TYPES = {
    "household": (Household, HouseholdCreate),
    "gap": (GapAssessment, GapAssessmentCreate),
    "land": (LandOwnershipAssessment, LandOwnershipAssessmentCreate),
    "labour": (LabourDeclaration, LabourDeclarationCreate),
    "consent": (ConsentRecord, ConsentRecordCreate),
    "plot": (Plot, PlotCreate),
    "field": (FieldVerificationCheck, FieldVerificationCheckCreate),
}
router = APIRouter(
    prefix="/mills/{mill_id}/evidence-corrections",
    tags=["evidence corrections"],
    dependencies=[Depends(require_admin), Depends(validate_mill)],
)


class Proposal(BaseModel):
    id: uuid.UUID
    household_id: uuid.UUID
    kind: Kind
    plot_id: uuid.UUID | None = None
    reason: Note
    proposed: dict


class Decision(BaseModel):
    status: Literal["approved", "rejected"]
    note: Note | None = None


class Correction(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    household_id: uuid.UUID
    kind: Kind
    plot_id: uuid.UUID | None
    before: dict
    proposed: dict
    reason: str
    submitted_by: uuid.UUID
    submitted_email: str
    submitted_at: datetime
    status: str
    reviewed_at: datetime | None
    review_note: str | None


def lock_household(db: Session, mill_id: uuid.UUID, household_id: uuid.UUID) -> Household:
    try:
        return get_household(db, mill_id, household_id, lock=True)
    except HouseholdNotFoundError as exc:
        raise HTTPException(404, "Household not found.") from exc


def target(db: Session, household: Household, kind: Kind, plot_id: uuid.UUID | None):
    if kind == "household":
        return household
    model, _ = TYPES[kind]
    if kind in ("plot", "field"):
        plot = db.scalar(
            select(Plot).filter_by(id=plot_id, mill_id=household.mill_id, household_id=household.id)
        )
        if plot is None:
            raise HTTPException(404, "Plot not found.")
        if kind == "plot":
            return plot
        row = db.scalar(select(model).filter_by(mill_id=household.mill_id, plot_id=plot.id))
    else:
        row = db.scalar(
            select(model).filter_by(mill_id=household.mill_id, household_id=household.id)
        )
    if row is None:
        raise HTTPException(404, "Evidence record not found.")
    return row


def snapshot(kind: Kind, row) -> dict:
    _, schema = TYPES[kind]
    values = {name: getattr(row, name) for name in schema.model_fields}
    if kind == "gap":
        values["items"] = [
            {"category": item.category, "status": item.status, "notes": item.notes}
            for item in row.items
        ]
    return schema.model_validate(values).model_dump(mode="json")


def preserve_recorder(values: dict, original: dict) -> dict:
    # The proposal has its own author and timestamp.
    recorder_fields = {"assessed_by", "collected_by", "collected_at", "recorded_by"}
    return {**values, **{key: original[key] for key in recorder_fields & original.keys()}}


def validate_proposal(db: Session, kind: Kind, row, values: dict) -> BaseModel:
    _, schema = TYPES[kind]
    values = preserve_recorder(values, snapshot(kind, row))
    try:
        payload = schema.model_validate(values)
        if kind == "gap":
            validate_checklist_items(payload.items)
        if kind == "land":
            land.get_rule(db, payload.state, payload.land_type)
        if kind == "field" and (
            payload.gnss_checkin_at.utcoffset() is None
            or payload.photo_taken_at.utcoffset() is None
        ):
            raise ValueError("Capture times must include a time zone.")
    except (ValidationError, InvalidChecklistError, land.RuleNotFoundError, ValueError) as exc:
        message = (
            "; ".join(error["msg"] for error in exc.errors(include_input=False))
            if isinstance(exc, ValidationError)
            else str(exc)
        )
        raise HTTPException(422, message) from exc
    if kind == "plot":
        checks = (
            (DeforestationCheck, {"plot_id": row.id}),
            (FieldVerificationCheck, {"plot_id": row.id}),
            (YieldLicenceCheck, {"household_id": row.household_id}),
        )
        if any(
            db.scalar(select(model.id).filter_by(mill_id=row.mill_id, **keys))
            for model, keys in checks
        ):
            raise HTTPException(422, "Plot changes require re-assessment of its existing checks.")
    return payload


def apply_correction(db: Session, kind: Kind, row, payload: BaseModel) -> None:
    values = payload.model_dump()
    if kind == "gap":
        by_category = {item.category: item for item in row.items}
        for item in values.pop("items"):
            current = by_category[item["category"]]
            current.status = item["status"]
            current.notes = item["notes"]
    if kind == "land":
        collected = set(values.pop("documents_collected"))
        rule = land.get_rule(db, payload.state, payload.land_type)
        required = {item.document_type for item in rule.requirements}
        hard_fail = {item.document_type for item in rule.requirements if item.is_hard_fail}
        row.rule = rule
        row.status = land.compute_status(required, hard_fail, collected)
        existing = {item.document_type: item for item in row.documents}
        row.documents = [
            existing.get(document)
            or LandOwnershipDocument(mill_id=row.mill_id, document_type=document)
            for document in collected
        ]
    if kind == "field":
        plot = db.scalar(select(Plot).filter_by(id=row.plot_id, mill_id=row.mill_id))
        values.update(field_verification_results(plot, payload))
    for name, value in values.items():
        setattr(row, name, value)


@router.get("", response_model=list[Correction])
def list_corrections(mill_id: uuid.UUID, db: Session = Depends(get_db)):
    return db.scalars(
        select(EvidenceCorrection)
        .filter_by(mill_id=mill_id)
        .order_by(EvidenceCorrection.submitted_at.desc())
    ).all()


class CorrectionStatus(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    status: str
    review_note: str | None


@router.get("/{correction_id}", response_model=CorrectionStatus)
def correction_status(
    mill_id: uuid.UUID,
    correction_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
):
    correction = db.scalar(
        select(EvidenceCorrection).filter_by(
            id=correction_id,
            mill_id=mill_id,
            submitted_by=user.id,
        )
    )
    if correction is None:
        raise HTTPException(404, "Correction not found.")
    return correction


@router.post("", response_model=Correction, status_code=201)
def propose(
    mill_id: uuid.UUID,
    body: Proposal,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
):
    household = lock_household(db, mill_id, body.household_id)
    existing = db.get(EvidenceCorrection, body.id)
    if existing is not None:
        if (
            existing.mill_id != mill_id
            or existing.submitted_by != user.id
            or existing.household_id != body.household_id
            or existing.plot_id != body.plot_id
            or existing.kind != body.kind
            or existing.reason != body.reason
        ):
            raise HTTPException(409, "Correction was already submitted.")
        _, schema = TYPES[body.kind]
        try:
            replay = schema.model_validate(preserve_recorder(body.proposed, existing.before))
        except ValidationError as exc:
            raise HTTPException(409, "Correction was already submitted.") from exc
        if replay.model_dump(mode="json") != existing.proposed:
            raise HTTPException(409, "This correction was already submitted with different values.")
        return existing
    row = target(db, household, body.kind, body.plot_id)
    payload = validate_proposal(db, body.kind, row, body.proposed)
    pending = db.scalar(
        select(EvidenceCorrection.id)
        .filter_by(mill_id=mill_id, record_id=row.id, kind=body.kind, status="pending")
        .limit(1)
    )
    if pending:
        raise HTTPException(409, "A correction is already awaiting review for this record.")
    correction = EvidenceCorrection(
        id=body.id,
        mill_id=mill_id,
        household_id=household.id,
        plot_id=body.plot_id,
        record_id=row.id,
        kind=body.kind,
        before=snapshot(body.kind, row),
        proposed=payload.model_dump(mode="json"),
        reason=body.reason,
        submitted_by=user.id,
        submitted_email=user.email,
    )
    db.add(correction)
    db.commit()
    db.refresh(correction)
    return correction


@router.patch("/{correction_id}", response_model=Correction)
def review(
    mill_id: uuid.UUID,
    correction_id: uuid.UUID,
    body: Decision,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
):
    query = select(EvidenceCorrection).filter_by(id=correction_id, mill_id=mill_id)
    correction = db.scalar(query)
    if correction is None:
        raise HTTPException(404, "Correction not found.")
    household = lock_household(db, mill_id, correction.household_id)
    db.refresh(correction, with_for_update=True)
    if correction.status != "pending":
        raise HTTPException(409, "This correction has already been reviewed.")
    if correction.submitted_by == user.id:
        raise HTTPException(403, "Another admin must review this correction.")
    if body.status == "rejected" and not body.note:
        raise HTTPException(422, "Enter a reason for rejecting the correction.")
    if body.status == "approved":
        row = target(db, household, correction.kind, correction.plot_id)
        if row.id != correction.record_id or snapshot(correction.kind, row) != correction.before:
            raise HTTPException(409, "Evidence changed. Reject this request and submit a new one.")
        payload = validate_proposal(db, correction.kind, row, correction.proposed)
        apply_correction(db, correction.kind, row, payload)
    correction.status = body.status
    correction.reviewed_by = user.id
    correction.reviewed_at = datetime.now(UTC)
    correction.review_note = body.note
    db.commit()
    db.refresh(correction)
    return correction
