import uuid

from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from backend.db.base import Base


class FieldSubmission(Base):
    __tablename__ = "field_submissions"

    mill_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("mills.id"), primary_key=True)
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    fingerprint: Mapped[str] = mapped_column(String(64))
    record_id: Mapped[uuid.UUID | None]
    result_status: Mapped[str | None] = mapped_column(String(40))
