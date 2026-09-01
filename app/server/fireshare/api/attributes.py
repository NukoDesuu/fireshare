import re
from datetime import datetime

from flask import jsonify, request, Response
from flask_login import login_required

from .. import db
from ..models import (
    AttributeField, GameAttribute, AttributeOption,
    MediaAttribute, MediaAttributeOption, GameMetadata,
    ATTR_TYPES,
)
from . import api


_KEY_RE = re.compile(r'^[a-z][a-z0-9_]{0,31}$')


def _slug_key(raw):
    s = re.sub(r'[^a-z0-9_]+', '_', (raw or '').lower()).strip('_')
    s = re.sub(r'_+', '_', s)
    if s and not s[0].isalpha():
        s = 'f_' + s
    return s[:32] or 'field'


# ── Field definitions ────────────────────────────────────────────────────────

@api.route('/api/attribute-fields', methods=["GET"])
def list_attribute_fields():
    fields = AttributeField.query.order_by(AttributeField.sort_order, AttributeField.label).all()
    return jsonify([f.json() for f in fields])


@api.route('/api/attribute-fields', methods=["POST"])
@login_required
def create_attribute_field():
    data = request.json or {}
    label = (data.get('label') or '').strip()
    if not label:
        return Response(status=400, response='label is required.')
    ftype = data.get('type')
    if ftype not in ATTR_TYPES:
        return Response(status=400, response=f'type must be one of {", ".join(ATTR_TYPES)}.')

    key = (data.get('key') or _slug_key(label))
    if not _KEY_RE.match(key):
        return Response(status=400, response='key must be a-z, 0-9, _ and start with a letter.')
    if key == 'game':
        return Response(status=400, response='"game" is reserved.')
    if AttributeField.query.filter_by(key=key).first():
        return Response(status=409, response='A field with that key already exists.')

    parent_key = data.get('parent_key') or None
    if parent_key and parent_key != 'game' and not AttributeField.query.filter_by(key=parent_key).first():
        return Response(status=400, response='parent_key must be "game", an existing field key, or null.')

    field = AttributeField(
        key=key,
        label=label,
        type=ftype,
        parent_key=parent_key,
        rating_max=int(data['rating_max']) if data.get('rating_max') else (5 if ftype == 'rating' else None),
        multi=bool(data.get('multi', True)),
        sort_order=int(data.get('sort_order', 0)),
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow(),
    )
    db.session.add(field)
    db.session.commit()
    return jsonify(field.json()), 201


@api.route('/api/attribute-fields/<key>', methods=["PUT"])
@login_required
def update_attribute_field(key):
    field = AttributeField.query.filter_by(key=key).first()
    if not field:
        return Response(status=404)
    data = request.json or {}
    if 'label' in data and data['label'].strip():
        field.label = data['label'].strip()
    if 'parent_key' in data:
        pk = data['parent_key'] or None
        if pk == key:
            return Response(status=400, response='A field cannot be its own parent.')
        if pk and pk != 'game' and not AttributeField.query.filter_by(key=pk).first():
            return Response(status=400, response='Invalid parent_key.')
        field.parent_key = pk
    if 'rating_max' in data and field.type == 'rating':
        field.rating_max = int(data['rating_max']) if data['rating_max'] else 5
    if 'multi' in data:
        field.multi = bool(data['multi'])
    if 'sort_order' in data:
        field.sort_order = int(data['sort_order'])
    field.updated_at = datetime.utcnow()
    db.session.commit()
    return jsonify(field.json())


@api.route('/api/attribute-fields/<key>', methods=["DELETE"])
@login_required
def delete_attribute_field(key):
    field = AttributeField.query.filter_by(key=key).first()
    if not field:
        return Response(status=404)
    # cascade: game_attribute, attribute_option, media values, child fields' parent
    MediaAttributeOption.query.filter_by(field_key=key).delete(synchronize_session=False)
    MediaAttribute.query.filter_by(field_key=key).delete(synchronize_session=False)
    AttributeOption.query.filter_by(field_key=key).delete(synchronize_session=False)
    GameAttribute.query.filter_by(field_key=key).delete(synchronize_session=False)
    for child in AttributeField.query.filter_by(parent_key=key).all():
        child.parent_key = None
    db.session.delete(field)
    db.session.commit()
    return Response(status=200)


# ── Per-game field enablement + options ──────────────────────────────────────

def _game_or_404(game_key):
    from .game import resolve_game
    return resolve_game(game_key)


@api.route('/api/games/<game_key>/attributes', methods=["GET"])
def get_game_attributes(game_key):
    """Fields enabled for this game (+ per-game label/unit) with their options.
    Also includes global fields (parent_key != 'game') so the edit form can
    always show e.g. Platform / Score."""
    game = _game_or_404(game_key)
    if not game:
        return Response(status=404, response='Game not found.')

    enabled = {
        ga.field_key: ga
        for ga in GameAttribute.query.filter_by(game_id=game.id).all()
    }
    global_fields = AttributeField.query.filter(
        (AttributeField.parent_key.is_(None)) | (AttributeField.parent_key != 'game')
    ).all()

    result = []
    seen = set()

    def emit(field, ga=None):
        if field.key in seen:
            return
        seen.add(field.key)
        j = field.json()
        if ga:
            j['label'] = ga.label or field.label
            j['unit'] = ga.unit
            j['sort_order'] = ga.sort_order
        # options: game-scoped for game-parented enums, global otherwise
        if field.type == 'enum':
            if field.parent_key == 'game':
                opts = AttributeOption.query.filter_by(game_id=game.id, field_key=field.key)
            else:
                opts = AttributeOption.query.filter_by(game_id=None, field_key=field.key)
            j['options'] = [o.json() for o in opts.order_by(AttributeOption.sort_order, AttributeOption.value).all()]
        result.append(j)

    for ga in GameAttribute.query.filter_by(game_id=game.id).order_by(GameAttribute.sort_order).all():
        if ga.field:
            emit(ga.field, ga)
    for f in global_fields:
        emit(f, enabled.get(f.key))

    return jsonify(result)


@api.route('/api/games/<game_key>/attributes', methods=["POST"])
@login_required
def enable_game_attribute(game_key):
    game = _game_or_404(game_key)
    if not game:
        return Response(status=404, response='Game not found.')
    data = request.json or {}
    field_key = data.get('field_key')
    field = AttributeField.query.filter_by(key=field_key).first()
    if not field:
        return Response(status=404, response='Field not found.')
    ga = GameAttribute.query.filter_by(game_id=game.id, field_key=field_key).first()
    if not ga:
        ga = GameAttribute(game_id=game.id, field_key=field_key)
        db.session.add(ga)
    if 'label' in data:
        ga.label = (data['label'] or '').strip() or None
    if 'unit' in data:
        ga.unit = (data['unit'] or '').strip() or None
    if 'sort_order' in data:
        ga.sort_order = int(data['sort_order'])
    db.session.commit()
    return jsonify(ga.json()), 201


@api.route('/api/games/<game_key>/attributes/<field_key>', methods=["DELETE"])
@login_required
def disable_game_attribute(game_key, field_key):
    game = _game_or_404(game_key)
    if not game:
        return Response(status=404)
    GameAttribute.query.filter_by(game_id=game.id, field_key=field_key).delete()
    # drop this game's option list for the field too
    AttributeOption.query.filter_by(game_id=game.id, field_key=field_key).delete()
    db.session.commit()
    return Response(status=200)


@api.route('/api/games/<game_key>/attributes/<field_key>/options', methods=["POST"])
@login_required
def add_game_attribute_option(game_key, field_key):
    game = _game_or_404(game_key)
    if not game:
        return Response(status=404)
    field = AttributeField.query.filter_by(key=field_key).first()
    if not field or field.type != 'enum':
        return Response(status=400, response='Field is not an enum.')
    data = request.json or {}
    value = (data.get('value') or '').strip()
    if not value:
        return Response(status=400, response='value is required.')

    game_id = game.id if field.parent_key == 'game' else None
    existing = AttributeOption.query.filter_by(game_id=game_id, field_key=field_key, value=value).first()
    if existing:
        return jsonify(existing.json()), 200
    opt = AttributeOption(
        game_id=game_id,
        field_key=field_key,
        value=value,
        sort_order=int(data.get('sort_order', 0)),
    )
    db.session.add(opt)
    db.session.commit()
    return jsonify(opt.json()), 201


@api.route('/api/attribute-options/<int:option_id>', methods=["PUT"])
@login_required
def update_attribute_option(option_id):
    opt = db.session.get(AttributeOption, option_id)
    if not opt:
        return Response(status=404)
    data = request.json or {}
    if 'value' in data and data['value'].strip():
        opt.value = data['value'].strip()
    if 'sort_order' in data:
        opt.sort_order = int(data['sort_order'])
    db.session.commit()
    return jsonify(opt.json())


@api.route('/api/attribute-options/<int:option_id>', methods=["DELETE"])
@login_required
def delete_attribute_option(option_id):
    opt = db.session.get(AttributeOption, option_id)
    if not opt:
        return Response(status=404)
    MediaAttributeOption.query.filter_by(option_id=option_id).delete(synchronize_session=False)
    db.session.delete(opt)
    db.session.commit()
    return Response(status=200)


# ── Global option lists (e.g. Platform) ─────────────────────────────────────

@api.route('/api/attribute-fields/<key>/options', methods=["GET"])
def list_field_options(key):
    """Options for a field. ?game=<key> for a game-scoped enum; omit for global."""
    game_key = request.args.get('game')
    game_id = None
    if game_key:
        g = _game_or_404(game_key)
        game_id = g.id if g else -1
    opts = (AttributeOption.query
            .filter_by(field_key=key, game_id=game_id)
            .order_by(AttributeOption.sort_order, AttributeOption.value).all())
    return jsonify([o.json() for o in opts])


@api.route('/api/attribute-fields/<key>/options', methods=["POST"])
@login_required
def add_global_field_option(key):
    field = AttributeField.query.filter_by(key=key).first()
    if not field or field.type != 'enum':
        return Response(status=400, response='Field is not an enum.')
    if field.parent_key == 'game':
        return Response(status=400, response='This field is game-scoped; add options via the game.')
    data = request.json or {}
    value = (data.get('value') or '').strip()
    if not value:
        return Response(status=400, response='value is required.')
    existing = AttributeOption.query.filter_by(game_id=None, field_key=key, value=value).first()
    if existing:
        return jsonify(existing.json()), 200
    opt = AttributeOption(game_id=None, field_key=key, value=value, sort_order=int(data.get('sort_order', 0)))
    db.session.add(opt)
    db.session.commit()
    return jsonify(opt.json()), 201


# ── The "Attributes" overview page ─────────────────────────────────────────

@api.route('/api/attributes/overview', methods=["GET"])
@login_required
def attributes_overview():
    """Everything at a glance for the Attributes viewer page:
    every field, and for enum fields the option lists (global + per game)."""
    fields = AttributeField.query.order_by(AttributeField.sort_order, AttributeField.label).all()
    games = {g.id: g for g in GameMetadata.query.all()}

    out = []
    for f in fields:
        j = f.json()
        if f.type == 'enum':
            opts = AttributeOption.query.filter_by(field_key=f.key).all()
            by_game = {}
            for o in opts:
                gk = 'global' if o.game_id is None else (games[o.game_id].name if o.game_id in games else f'#{o.game_id}')
                by_game.setdefault(gk, []).append(o.value)
            j['option_groups'] = [
                {"game": k, "values": sorted(v)} for k, v in sorted(by_game.items())
            ]
        # usage counts
        j['value_count'] = (
            MediaAttributeOption.query.filter_by(field_key=f.key).count()
            if f.type == 'enum'
            else MediaAttribute.query.filter_by(field_key=f.key).count()
        )
        out.append(j)
    return jsonify(out)
