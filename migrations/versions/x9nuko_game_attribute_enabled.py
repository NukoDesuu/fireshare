"""Allow game fields to be hidden without deleting choices or media values."""

import sqlalchemy as sa
from alembic import op

revision = 'x9nuko_game_attribute_enabled'
down_revision = 'w8nuko_merge_upstream'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('game_attribute', sa.Column('enabled', sa.Boolean(), nullable=False, server_default=sa.true()))
    op.execute(sa.text("""
        INSERT INTO game_attribute (game_id, field_key, sort_order, enabled)
        SELECT DISTINCT choice.game_id, field.key, field.sort_order, true
        FROM attribute_option AS choice
        JOIN attribute_field AS field ON field.key = choice.field_key
        WHERE choice.game_id IS NOT NULL AND field.parent_key = 'game'
          AND NOT EXISTS (
            SELECT 1 FROM game_attribute AS existing
            WHERE existing.game_id = choice.game_id AND existing.field_key = field.key
          )
    """))
    # Older clients could save scalar values on game fields without first enabling them.
    for link_table, id_column, media_type in (
        ('video_game_link', 'video_id', 'video'),
        ('image_game_link', 'image_id', 'image'),
    ):
        op.execute(sa.text(f"""
            INSERT INTO game_attribute (game_id, field_key, sort_order, enabled)
            SELECT DISTINCT link.game_id, field.key, field.sort_order, true
            FROM media_attribute AS value
            JOIN {link_table} AS link ON value.media_id = link.{id_column}
            JOIN attribute_field AS field ON field.key = value.field_key
            WHERE value.media_type = '{media_type}' AND field.parent_key = 'game'
              AND NOT EXISTS (
                SELECT 1 FROM game_attribute AS existing
                WHERE existing.game_id = link.game_id AND existing.field_key = field.key
              )
        """))


def downgrade():
    with op.batch_alter_table('game_attribute') as batch:
        batch.drop_column('enabled')
