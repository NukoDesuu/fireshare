"""add icon (emoji) to attribute_field

Revision ID: t5e6f7g8h9i0
Revises: s4d5e6f7g8h9
Create Date: 2026-09-02 12:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


revision = 't5e6f7g8h9i0'
down_revision = 's4d5e6f7g8h9'
branch_labels = None
depends_on = None


def column_exists(table_name, column_name):
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    return column_name in [c['name'] for c in inspector.get_columns(table_name)]


def upgrade():
    if not column_exists('attribute_field', 'icon'):
        with op.batch_alter_table('attribute_field', schema=None) as batch_op:
            batch_op.add_column(sa.Column('icon', sa.String(length=16), nullable=True))


def downgrade():
    if column_exists('attribute_field', 'icon'):
        with op.batch_alter_table('attribute_field', schema=None) as batch_op:
            batch_op.drop_column('icon')
