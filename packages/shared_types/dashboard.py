import uuid
from typing import Literal

from pydantic import BaseModel

from shared_types.enums import MillDashboardStatus


class MillDashboardSupplier(BaseModel):
    household_id: uuid.UUID
    mill_id: uuid.UUID
    name: str
    district: str
    status: MillDashboardStatus


class ReviewQueueItem(BaseModel):
    id: str
    household_id: uuid.UUID
    supplier_name: str
    district: str
    category: str
    summary: str
    priority: Literal["high", "medium", "low"]
