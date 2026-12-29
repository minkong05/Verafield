import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.db.session import get_db
from backend.routes.dependencies import require_admin, validate_mill
from backend.services.gap_assessment import service
from packages.shared_types import Household as HouseholdSchema
from packages.shared_types import HouseholdCreate

router = APIRouter(
    prefix="/mills/{mill_id}/households",
    tags=["households"],
    dependencies=[Depends(require_admin), Depends(validate_mill)],
)


@router.post("", response_model=HouseholdSchema, status_code=status.HTTP_201_CREATED)
def create_household(
    mill_id: uuid.UUID,
    payload: HouseholdCreate,
    db: Session = Depends(get_db),
) -> HouseholdSchema:
    household = service.create_household(db, mill_id, payload)
    return HouseholdSchema.model_validate(household)


@router.get("/{household_id}", response_model=HouseholdSchema)
def read_household(
    mill_id: uuid.UUID, household_id: uuid.UUID, db: Session = Depends(get_db)
) -> HouseholdSchema:
    try:
        household = service.get_household(db, mill_id, household_id)
    except service.HouseholdNotFoundError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return HouseholdSchema.model_validate(household)
