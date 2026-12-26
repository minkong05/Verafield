"""Add evidence correction proposals and review history."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "18e9c732ca11"
down_revision = "f116d4e69397"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "evidence_corrections",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("mill_id", sa.Uuid(), nullable=False),
        sa.Column("household_id", sa.Uuid(), nullable=False),
        sa.Column("plot_id", sa.Uuid()),
        sa.Column("record_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("before", JSONB(), nullable=False),
        sa.Column("proposed", JSONB(), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("submitted_by", sa.Uuid(), nullable=False),
        sa.Column("submitted_email", sa.String(255), nullable=False),
        sa.Column(
            "submitted_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("reviewed_by", sa.Uuid()),
        sa.Column("reviewed_at", sa.DateTime(timezone=True)),
        sa.Column("review_note", sa.Text()),
        sa.ForeignKeyConstraint(
            ["household_id", "mill_id"],
            ["households.id", "households.mill_id"],
            ondelete="CASCADE",
        ),
    )
    op.create_index("ix_evidence_corrections_mill_id", "evidence_corrections", ["mill_id"])


def downgrade():
    op.drop_table("evidence_corrections")
