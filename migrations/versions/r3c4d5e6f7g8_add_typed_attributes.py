"""typed attributes: attribute_field, game_attribute, attribute_option,
media_attribute, media_attribute_option

Revision ID: r3c4d5e6f7g8
Revises: q2b3c4d5e6f7
Create Date: 2026-09-01 19:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


revision = 'r3c4d5e6f7g8'
down_revision = 'q2b3c4d5e6f7'
branch_labels = None
depends_on = None


def _has_table(name):
    bind = op.get_bind()
    return name in sa.inspect(bind).get_table_names()


def upgrade():
    if not _has_table('attribute_field'):
        op.create_table(
            'attribute_field',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('key', sa.String(length=32), nullable=False),
            sa.Column('label', sa.String(length=64), nullable=False),
            sa.Column('type', sa.String(length=16), nullable=False),
            sa.Column('parent_key', sa.String(length=32), nullable=True),
            sa.Column('rating_max', sa.Integer(), nullable=True),
            sa.Column('multi', sa.Boolean(), nullable=False, server_default='1'),
            sa.Column('sort_order', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=True),
            sa.UniqueConstraint('key'),
        )
        op.create_index('ix_attribute_field_key', 'attribute_field', ['key'])

    if not _has_table('game_attribute'):
        op.create_table(
            'game_attribute',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('game_id', sa.Integer(), sa.ForeignKey('game_metadata.id'), nullable=False),
            sa.Column('field_key', sa.String(length=32), sa.ForeignKey('attribute_field.key'), nullable=False),
            sa.Column('label', sa.String(length=64), nullable=True),
            sa.Column('unit', sa.String(length=16), nullable=True),
            sa.Column('sort_order', sa.Integer(), nullable=False, server_default='0'),
            sa.UniqueConstraint('game_id', 'field_key'),
        )
        op.create_index('ix_game_attribute_game_id', 'game_attribute', ['game_id'])
        op.create_index('ix_game_attribute_field_key', 'game_attribute', ['field_key'])

    if not _has_table('attribute_option'):
        op.create_table(
            'attribute_option',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('game_id', sa.Integer(), sa.ForeignKey('game_metadata.id'), nullable=True),
            sa.Column('field_key', sa.String(length=32), sa.ForeignKey('attribute_field.key'), nullable=False),
            sa.Column('value', sa.String(length=128), nullable=False),
            sa.Column('sort_order', sa.Integer(), nullable=False, server_default='0'),
            sa.UniqueConstraint('game_id', 'field_key', 'value'),
        )
        op.create_index('ix_attribute_option_game_id', 'attribute_option', ['game_id'])
        op.create_index('ix_attribute_option_field_key', 'attribute_option', ['field_key'])

    if not _has_table('media_attribute'):
        op.create_table(
            'media_attribute',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('media_type', sa.String(length=8), nullable=False),
            sa.Column('media_id', sa.String(length=32), nullable=False),
            sa.Column('field_key', sa.String(length=32), sa.ForeignKey('attribute_field.key'), nullable=False),
            sa.Column('value_text', sa.String(length=256), nullable=True),
            sa.Column('value_number', sa.Float(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=True),
            sa.UniqueConstraint('media_type', 'media_id', 'field_key'),
        )
        op.create_index('ix_media_attribute_media_id', 'media_attribute', ['media_id'])
        op.create_index('ix_media_attribute_field_key', 'media_attribute', ['field_key'])
        op.create_index('ix_media_attr_field_number', 'media_attribute', ['field_key', 'value_number'])

    if not _has_table('media_attribute_option'):
        op.create_table(
            'media_attribute_option',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('media_type', sa.String(length=8), nullable=False),
            sa.Column('media_id', sa.String(length=32), nullable=False),
            sa.Column('field_key', sa.String(length=32), sa.ForeignKey('attribute_field.key'), nullable=False),
            sa.Column('option_id', sa.Integer(), sa.ForeignKey('attribute_option.id'), nullable=False),
            sa.UniqueConstraint('media_type', 'media_id', 'option_id'),
        )
        op.create_index('ix_media_attr_opt_field', 'media_attribute_option', ['field_key', 'option_id'])
        op.create_index('ix_media_attr_opt_media', 'media_attribute_option', ['media_type', 'media_id'])


def downgrade():
    for t in ('media_attribute_option', 'media_attribute', 'attribute_option',
              'game_attribute', 'attribute_field'):
        if _has_table(t):
            op.drop_table(t)
