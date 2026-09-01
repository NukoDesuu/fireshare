"""game series + collections

Revision ID: s4d5e6f7g8h9
Revises: r3c4d5e6f7g8
Create Date: 2026-09-01 19:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


revision = 's4d5e6f7g8h9'
down_revision = 'r3c4d5e6f7g8'
branch_labels = None
depends_on = None


def _has_table(name):
    return name in sa.inspect(op.get_bind()).get_table_names()


def _has_col(table, col):
    return col in [c['name'] for c in sa.inspect(op.get_bind()).get_columns(table)]


def upgrade():
    if not _has_table('game_series'):
        op.create_table(
            'game_series',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('name', sa.String(length=128), nullable=False),
            sa.Column('color', sa.String(length=7), nullable=True),
            sa.Column('sort_order', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.UniqueConstraint('name'),
        )
        op.create_index('ix_game_series_name', 'game_series', ['name'])

    if not _has_table('game_collection'):
        op.create_table(
            'game_collection',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('name', sa.String(length=128), nullable=False),
            sa.Column('color', sa.String(length=7), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.UniqueConstraint('name'),
        )
        op.create_index('ix_game_collection_name', 'game_collection', ['name'])

    if not _has_table('game_collection_link'):
        op.create_table(
            'game_collection_link',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('collection_id', sa.Integer(), sa.ForeignKey('game_collection.id'), nullable=False),
            sa.Column('game_id', sa.Integer(), sa.ForeignKey('game_metadata.id'), nullable=False),
            sa.UniqueConstraint('collection_id', 'game_id'),
        )
        op.create_index('ix_gcl_collection', 'game_collection_link', ['collection_id'])
        op.create_index('ix_gcl_game', 'game_collection_link', ['game_id'])

    if not _has_col('game_metadata', 'series_id'):
        with op.batch_alter_table('game_metadata', schema=None) as batch_op:
            batch_op.add_column(sa.Column('series_id', sa.Integer(), nullable=True))
        op.create_index('ix_game_metadata_series_id', 'game_metadata', ['series_id'])


def downgrade():
    if _has_col('game_metadata', 'series_id'):
        try:
            op.drop_index('ix_game_metadata_series_id', 'game_metadata')
        except Exception:
            pass
        with op.batch_alter_table('game_metadata', schema=None) as batch_op:
            batch_op.drop_column('series_id')
    for t in ('game_collection_link', 'game_collection', 'game_series'):
        if _has_table(t):
            op.drop_table(t)
