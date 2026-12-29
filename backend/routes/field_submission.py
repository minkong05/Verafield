import hashlib
import json
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, ValidationError
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from backend.db.models.field_submission import FieldSubmission
from backend.db.session import get_db
from backend.routes.dependencies import require_admin, validate_mill
from backend.routes.gap_assessment import create_gap_assessment
from backend.routes.household import create_household
from backend.routes.labour_declaration import create_consent_record, create_labour_declaration
from backend.routes.rules_engine import create_land_ownership_assessment
from backend.routes.verification_engine import create_field_verification_check, create_plot
from packages.shared_types import (
    ConsentRecordCreate,
    FieldVerificationCheckCreate,
    GapAssessmentCreate,
    HouseholdCreate,
    LabourDeclarationCreate,
    LandOwnershipAssessmentCreate,
    PlotCreate,
)

router = APIRouter(
    prefix="/mills/{mill_id}/field-submissions",
    tags=["field sync"],
    dependencies=[Depends(require_admin), Depends(validate_mill)],
)

HOUSEHOLD_CREATORS = {
    "gap": (GapAssessmentCreate, create_gap_assessment),
    "land": (LandOwnershipAssessmentCreate, create_land_ownership_assessment),
    "labour": (LabourDeclarationCreate, create_labour_declaration),
    "consent": (ConsentRecordCreate, create_consent_record),
    "plot": (PlotCreate, create_plot),
}


class Submission(BaseModel):
    id: uuid.UUID
    kind: Literal["household", "gap", "land", "labour", "consent", "plot", "field"]
    household_id: uuid.UUID | None = None
    plot_id: uuid.UUID | None = None
    payload: dict


class Receipt(BaseModel):
    id: uuid.UUID
    status: str | None = None


def validated(schema, body: Submission):
    try:
        return schema.model_validate(body.payload)
    except ValidationError as error:
        raise RequestValidationError(
            [
                {**item, "loc": ("body", "payload", *item["loc"])}
                for item in error.errors(include_input=False, include_context=False)
            ]
        ) from error


def create_record(mill_id: uuid.UUID, body: Submission, db: Session) -> BaseModel:
    if body.kind == "household":
        return create_household(mill_id, validated(HouseholdCreate, body), db)
    if body.household_id is None:
        raise HTTPException(422, "Select a household before syncing.")
    if body.kind == "field":
        if body.plot_id is None:
            raise HTTPException(422, "Select a plot before syncing.")
        return create_field_verification_check(
            mill_id,
            body.household_id,
            body.plot_id,
            validated(FieldVerificationCheckCreate, body),
            db,
        )
    schema, create = HOUSEHOLD_CREATORS[body.kind]
    return create(mill_id, body.household_id, validated(schema, body), db)


@router.post("", response_model=Receipt, status_code=201)
def submit_field_record(
    mill_id: uuid.UUID, body: Submission, db: Session = Depends(get_db)
) -> Receipt:
    data = json.dumps(body.model_dump(mode="json"), sort_keys=True, separators=(",", ":"))
    fingerprint = hashlib.sha256(data.encode()).hexdigest()
    claim = (
        insert(FieldSubmission)
        .values(mill_id=mill_id, id=body.id, fingerprint=fingerprint)
        .on_conflict_do_nothing(index_elements=["mill_id", "id"])
        .returning(FieldSubmission.id)
    )
    with db.begin_nested():
        inserted = db.scalar(claim)
        receipt = db.get(FieldSubmission, (mill_id, body.id))
        assert receipt is not None
        if inserted is None:
            if receipt.fingerprint != fingerprint:
                raise HTTPException(409, "This submission was already saved with different values.")
        else:
            # The existing create services commit their session. A savepoint lets
            # those writes and the receipt commit together on the outer session.
            with Session(bind=db.connection(), join_transaction_mode="create_savepoint") as nested:
                record = create_record(mill_id, body, nested)
            receipt.record_id = record.id
            receipt.result_status = getattr(record, "status", None)
        assert receipt.record_id is not None
        result = Receipt(id=receipt.record_id, status=receipt.result_status)
    db.commit()
    return result
