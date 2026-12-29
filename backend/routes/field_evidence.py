import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.db.models.household import Household
from backend.db.models.plot import Plot
from backend.db.session import get_db
from backend.routes.dependencies import require_admin, validate_mill
from backend.routes.evidence_correction import TYPES, snapshot, target

router = APIRouter(
    prefix="/mills/{mill_id}/field-evidence",
    tags=["field evidence"],
    dependencies=[Depends(require_admin), Depends(validate_mill)],
)

EvidenceKind = Literal["gap", "land", "labour", "consent", "plot", "field"]


class EvidenceStatus(BaseModel):
    kind: EvidenceKind
    id: uuid.UUID
    plot_id: uuid.UUID | None = None


class HouseholdEvidence(BaseModel):
    household_id: uuid.UUID
    records: list[EvidenceStatus]


@router.get("", response_model=list[HouseholdEvidence])
def list_field_evidence(
    mill_id: uuid.UUID,
    household_id: uuid.UUID | None = None,
    db: Session = Depends(get_db),
) -> list[HouseholdEvidence]:
    households = select(Household.id).where(Household.mill_id == mill_id)
    if household_id is not None:
        households = households.where(Household.id == household_id)

    entries = {
        hid: HouseholdEvidence(household_id=hid, records=[]) for hid in db.scalars(households)
    }
    if not entries:
        return []

    for kind, (model, _) in TYPES.items():
        if kind in ("household", "plot"):
            continue
        if kind == "field":
            rows = select(Plot.household_id, model.id, model.plot_id).join(
                Plot, (model.plot_id == Plot.id) & (model.mill_id == Plot.mill_id)
            )
            owner = Plot.household_id
        else:
            rows = select(model.household_id, model.id)
            owner = model.household_id
        rows = rows.where(model.mill_id == mill_id)
        if household_id is not None:
            rows = rows.where(owner == household_id)
        for owner_id, record_id, *plot_id in db.execute(rows):
            if owner_id in entries:
                entries[owner_id].records.append(
                    EvidenceStatus(kind=kind, id=record_id, plot_id=plot_id[0] if plot_id else None)
                )
    return list(entries.values())


@router.get("/{household_id}/{kind}")
def read_field_evidence(
    mill_id: uuid.UUID,
    household_id: uuid.UUID,
    kind: EvidenceKind,
    plot_id: uuid.UUID | None = None,
    db: Session = Depends(get_db),
) -> dict:
    household = db.scalar(
        select(Household).where(Household.id == household_id, Household.mill_id == mill_id)
    )
    if household is None:
        raise HTTPException(404, "Household not found.")
    record = target(db, household, kind, plot_id)
    return {"id": record.id, "payload": snapshot(kind, record)}
