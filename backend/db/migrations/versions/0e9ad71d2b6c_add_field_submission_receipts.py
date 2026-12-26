"""Store field sync receipts for safe retries."""

import sqlalchemy as sa
from alembic import op

revision = "0e9ad71d2b6c"
down_revision = "18e9c732ca11"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "field_submissions",
        sa.Column("mill_id", sa.Uuid(), sa.ForeignKey("mills.id"), primary_key=True),
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("fingerprint", sa.String(64), nullable=False),
        sa.Column("record_id", sa.Uuid()),
        sa.Column("result_status", sa.String(40)),
    )


def downgrade():
    op.drop_table("field_submissions")
