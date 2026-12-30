"""Record each account's most recent successful sign-in."""

import sqlalchemy as sa
from alembic import op

revision = "94f2a73bc6d1"
down_revision = "0e9ad71d2b6c"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("last_signed_in_at", sa.DateTime(timezone=True)))


def downgrade() -> None:
    op.drop_column("users", "last_signed_in_at")
