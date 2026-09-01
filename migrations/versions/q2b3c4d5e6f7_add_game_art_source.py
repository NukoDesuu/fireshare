"""add art_source to game_metadata (colour-block / custom look toggle)

Revision ID: q2b3c4d5e6f7
Revises: p1a2b3c4d5e6
Create Date: 2026-09-01 18:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


revision = 'q2b3c4d5e6f7'
down_revision = 'p1a2b3c4d5e6'
branch_labels = None
depends_on = None


def column_exists(table_name, column_name):
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    return column_name in [c['name'] for c in inspector.get_columns(table_name)]


def upgrade():
    if not column_exists('game_metadata', 'art_source'):
        with op.batch_alter_table('game_metadata', schema=None) as batch_op:
            batch_op.add_column(
                sa.Column('art_source', sa.String(length=16), nullable=False, server_default='steamgriddb')
            )
    # Existing custom games (no steamgriddb_id) should render as 'custom' so an
    # uploaded hero keeps showing; ones with no upload fall back to the block.
    op.execute("UPDATE game_metadata SET art_source = 'custom' WHERE steamgriddb_id IS NULL")


def downgrade():
    if column_exists('game_metadata', 'art_source'):
        with op.batch_alter_table('game_metadata', schema=None) as batch_op:
            batch_op.drop_column('art_source')
