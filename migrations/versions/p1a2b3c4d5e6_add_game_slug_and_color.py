"""add slug, color, is_custom to game_metadata (custom games)

Revision ID: p1a2b3c4d5e6
Revises: o0j1k2l3m4n5
Create Date: 2026-09-01 17:30:00.000000

"""
import re

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'p1a2b3c4d5e6'
down_revision = 'o0j1k2l3m4n5'
branch_labels = None
depends_on = None


def column_exists(table_name, column_name):
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    return column_name in [col['name'] for col in inspector.get_columns(table_name)]


def _slugify(name):
    s = re.sub(r'[^a-z0-9]+', '-', (name or '').lower()).strip('-')
    return s or 'game'


def upgrade():
    if not column_exists('game_metadata', 'slug'):
        with op.batch_alter_table('game_metadata', schema=None) as batch_op:
            batch_op.add_column(sa.Column('slug', sa.String(length=64), nullable=True))
    if not column_exists('game_metadata', 'color'):
        with op.batch_alter_table('game_metadata', schema=None) as batch_op:
            batch_op.add_column(sa.Column('color', sa.String(length=7), nullable=True))
    if not column_exists('game_metadata', 'is_custom'):
        with op.batch_alter_table('game_metadata', schema=None) as batch_op:
            batch_op.add_column(sa.Column('is_custom', sa.Boolean(), nullable=False, server_default='0'))

    # Backfill slugs for existing rows, keeping them unique.
    bind = op.get_bind()
    rows = bind.execute(sa.text("SELECT id, name FROM game_metadata WHERE slug IS NULL")).fetchall()
    seen = set(
        r[0] for r in bind.execute(sa.text("SELECT slug FROM game_metadata WHERE slug IS NOT NULL")).fetchall()
    )
    for row_id, name in rows:
        base = _slugify(name)
        slug = base
        i = 2
        while slug in seen:
            slug = f"{base}-{i}"
            i += 1
        seen.add(slug)
        bind.execute(
            sa.text("UPDATE game_metadata SET slug = :slug WHERE id = :id"),
            {"slug": slug, "id": row_id},
        )

    with op.batch_alter_table('game_metadata', schema=None) as batch_op:
        batch_op.create_index('ix_game_metadata_slug', ['slug'], unique=True)


def downgrade():
    with op.batch_alter_table('game_metadata', schema=None) as batch_op:
        try:
            batch_op.drop_index('ix_game_metadata_slug')
        except Exception:
            pass
    for col in ('is_custom', 'color', 'slug'):
        if column_exists('game_metadata', col):
            with op.batch_alter_table('game_metadata', schema=None) as batch_op:
                batch_op.drop_column(col)
