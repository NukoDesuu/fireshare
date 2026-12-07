import re
from datetime import datetime

from flask import jsonify, request, Response
from flask_login import login_required

from .. import db
from ..models import (
    AttributeField, GameAttribute, AttributeOption,
    MediaAttribute, MediaAttributeOption, GameMetadata,
    Video, VideoInfo, Image, ImageInfo,
    VideoGameLink, ImageGameLink, VideoTagLink, ImageTagLink,
    VideoView, GameCollectionLink,
    ATTR_TYPES,
)
from . import api


# ── Media <-> game lookup (the built-in "game" parent) ──────────────────────

_LINK_MODEL = {'video': VideoGameLink, 'image': ImageGameLink}
_MEDIA_MODEL = {'video': Video, 'image': Image}
_MEDIA_ID_COL = {'video': 'video_id', 'image': 'image_id'}


def _media_or_404(media_type, media_id):
    model = _MEDIA_MODEL.get(media_type)
    if not model:
        return None
    col = _MEDIA_ID_COL[media_type]
    return model.query.filter_by(**{col: media_id}).first()


def _media_game_id(media_type, media_id):
    link_model = _LINK_MODEL.get(media_type)
    if not link_model:
        return None
    col = _MEDIA_ID_COL[media_type]
    link = link_model.query.filter_by(**{col: media_id}).first()
    return link.game_id if link else None


# ── Hierarchy ────────────────────────────────────────────────────────────────

def _resolve_ancestor_chain(field):
    """[field, parent_field, grandparent_field, ...] stopping at 'game' or None."""
    chain = [field]
    seen = {field.key}
    cur = field
    while cur.parent_key and cur.parent_key != 'game':
        parent = AttributeField.query.filter_by(key=cur.parent_key).first()
        if not parent or parent.key in seen:
            break
        chain.append(parent)
        seen.add(parent.key)
        cur = parent
    return chain


def _hierarchy_error(media_type, media_id, field):
    """None if `field` is settable on this media item right now, else an error string."""
    chain = _resolve_ancestor_chain(field)
    top_parent_key = chain[-1].parent_key  # 'game' or None
    if top_parent_key != 'game':
        return None  # no game dependency anywhere in the chain

    game_id = _media_game_id(media_type, media_id)
    if game_id is None:
        return f'"{field.label}" requires a Game to be set on this {media_type} first.'
    for ancestor in chain:
        setting = GameAttribute.query.filter_by(game_id=game_id, field_key=ancestor.key).first()
        legacy_option = None
        if not setting and ancestor.parent_key == 'game' and ancestor.type == 'enum':
            legacy_option = AttributeOption.query.filter_by(game_id=game_id, field_key=ancestor.key).first()
        if not _game_field_enabled(ancestor, setting, legacy_option):
            return f'"{ancestor.label}" is disabled for this game.'

    # every ancestor field (excluding the virtual 'game' node) must already
    # have a value on this media item
    for ancestor in chain[1:]:
        if ancestor.type == 'enum':
            has_value = MediaAttributeOption.query.filter_by(
                media_type=media_type, media_id=media_id, field_key=ancestor.key
            ).first() is not None
        else:
            has_value = MediaAttribute.query.filter_by(
                media_type=media_type, media_id=media_id, field_key=ancestor.key
            ).first() is not None
        if not has_value:
            return f'"{field.label}" requires "{ancestor.label}" to be set first.'
    return None


def cascade_clear_for_game_change(media_type, media_id):
    """Call after a media item's game link changes (set/cleared/switched).
    Clears every attribute value whose field depends (directly or
    transitively) on 'game', since the old values may not belong to the new
    game. Returns the list of field labels that were cleared."""
    cleared = []
    fields = AttributeField.query.all()
    by_key = {f.key: f for f in fields}

    def depends_on_game(f):
        seen = set()
        cur = f
        while cur.parent_key and cur.parent_key != 'game':
            if cur.key in seen:
                return False
            seen.add(cur.key)
            cur = by_key.get(cur.parent_key)
            if not cur:
                return False
        return cur.parent_key == 'game'

    for f in fields:
        if not depends_on_game(f):
            continue
        if f.type == 'enum':
            n = MediaAttributeOption.query.filter_by(
                media_type=media_type, media_id=media_id, field_key=f.key
            ).delete(synchronize_session=False)
        else:
            n = MediaAttribute.query.filter_by(
                media_type=media_type, media_id=media_id, field_key=f.key
            ).delete(synchronize_session=False)
        if n:
            cleared.append(f.label)
    return cleared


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
    return jsonify([
        {**field.json(), 'game_scoped': _resolve_ancestor_chain(field)[-1].parent_key == 'game'}
        for field in fields
    ])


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

    # new fields go to the end unless a sort_order is given
    if data.get('sort_order') is not None:
        sort_order = int(data['sort_order'])
    else:
        last = db.session.query(db.func.max(AttributeField.sort_order)).scalar()
        sort_order = (last or 0) + 1

    field = AttributeField(
        key=key,
        label=label,
        type=ftype,
        parent_key=parent_key,
        rating_max=int(data['rating_max']) if data.get('rating_max') else (5 if ftype == 'rating' else None),
        multi=bool(data.get('multi', True)),
        icon=(data.get('icon') or '').strip()[:16] or None,
        sort_order=sort_order,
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
    if 'icon' in data:
        field.icon = (data['icon'] or '').strip()[:16] or None
    if 'sort_order' in data:
        field.sort_order = int(data['sort_order'])
    field.updated_at = datetime.utcnow()
    db.session.commit()
    return jsonify(field.json())


@api.route('/api/attribute-fields/reorder', methods=["POST"])
@login_required
def reorder_attribute_fields():
    """Body: { keys: [field_key, ...] } — assigns sort_order by list position."""
    data = request.json or {}
    keys = data.get('keys') or []
    if not isinstance(keys, list) or not keys:
        return Response(status=400, response='keys (non-empty list) is required.')
    fields = {f.key: f for f in AttributeField.query.filter(AttributeField.key.in_(keys)).all()}
    for i, k in enumerate(keys):
        if k in fields:
            fields[k].sort_order = i
    db.session.commit()
    return jsonify([f.json() for f in
                    AttributeField.query.order_by(AttributeField.sort_order, AttributeField.label).all()])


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
    """Return applicable fields, or all game fields for configuration."""
    game = _game_or_404(game_key)
    if not game:
        return Response(status=404, response='Game not found.')

    configure = request.args.get('configure') == '1'
    settings = {
        row.field_key: row for row in GameAttribute.query.filter_by(game_id=game.id).all()
    }
    options = {}
    for option in (AttributeOption.query
                   .filter((AttributeOption.game_id == game.id) | AttributeOption.game_id.is_(None))
                   .order_by(AttributeOption.sort_order, AttributeOption.value)):
        options.setdefault((option.field_key, option.game_id), []).append(option.json())

    result = []
    for field in AttributeField.query.order_by(AttributeField.sort_order, AttributeField.label):
        chain = _resolve_ancestor_chain(field)
        scoped = chain[-1].parent_key == 'game'
        own_options = options.get((field.key, game.id), [])
        shared_options = options.get((field.key, None), [])
        setting = settings.get(field.key)
        enabled = not scoped or all(
            _game_field_enabled(ancestor, settings.get(ancestor.key), options.get((ancestor.key, game.id)))
            for ancestor in chain
        )
        if (configure and not scoped) or (not configure and not enabled):
            continue

        item = field.json()
        item['game_scoped'] = scoped
        if setting:
            item.update(label=setting.label or field.label, unit=setting.unit, sort_order=setting.sort_order)
        if configure:
            item['enabled'] = _game_field_enabled(field, setting, own_options)
            item['available'] = enabled
        if field.type == 'enum':
            # Older nested enums used the shared list. Use that list until a game
            # defines its own choices. Existing values still carry their labels.
            item['options'] = (
                own_options if configure or field.parent_key == 'game'
                else (own_options or shared_options) if scoped else shared_options
            )
        result.append(item)

    return jsonify(sorted(result, key=lambda item: (item['sort_order'], item['label'])))


def _game_field_enabled(field, setting, game_options):
    if setting:
        return setting.enabled
    # Nested fields follow their parent by default. Older direct enums could
    # already have choices without having a game_attribute record.
    return field.parent_key != 'game' or bool(game_options)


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
        ga = GameAttribute(game_id=game.id, field_key=field_key, sort_order=field.sort_order)
        db.session.add(ga)
    ga.enabled = True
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
    field = AttributeField.query.filter_by(key=field_key).first()
    if not field or _resolve_ancestor_chain(field)[-1].parent_key != 'game':
        return Response(status=400, response='This field is not game-specific.')
    setting = GameAttribute.query.filter_by(game_id=game.id, field_key=field_key).first()
    if setting is None:
        setting = GameAttribute(game_id=game.id, field_key=field_key, sort_order=field.sort_order)
        db.session.add(setting)
    setting.enabled = False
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
    if not value or len(value) > 128:
        return Response(status=400, response='Enter a choice between 1 and 128 characters.')

    game_id = game.id if _resolve_ancestor_chain(field)[-1].parent_key == 'game' else None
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
    if 'value' in data:
        value = (data['value'] or '').strip()
        if not value or len(value) > 128:
            return Response(status=400, response='Enter a choice between 1 and 128 characters.')
        duplicate = AttributeOption.query.filter_by(
            game_id=opt.game_id, field_key=opt.field_key, value=value
        ).filter(AttributeOption.id != opt.id).first()
        if duplicate:
            return Response(status=409, response='That choice already exists.')
        opt.value = value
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
    if _resolve_ancestor_chain(field)[-1].parent_key == 'game':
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


# ── Browse-by-value (the Attributes page acts as a feed) ────────────────────

def _media_rows_by_id(media_type, ids):
    """{media_id: media json (+ media_type)} for the given ids of one type."""
    if not ids:
        return {}
    model = _MEDIA_MODEL[media_type]
    id_col = _MEDIA_ID_COL[media_type]
    rows = model.query.filter(getattr(model, id_col).in_(ids)).all()
    out = {}
    for r in rows:
        j = r.json()
        j['media_type'] = media_type
        out[getattr(r, id_col)] = j
    return out


def _bucket_ranges(vmin, vmax, n=6):
    """n contiguous [lo, hi) buckets spanning [vmin, vmax]; last one is inclusive.
    Collapses to a single bucket when the spread is tiny."""
    if vmax <= vmin:
        return [(vmin, vmax)]
    span = vmax - vmin
    # nice-ish step
    raw = span / n
    step = raw
    if raw >= 1:
        step = float(round(raw))
        if step <= 0:
            step = 1.0
    ranges = []
    lo = vmin
    while lo < vmax - 1e-9:
        hi = min(lo + step, vmax)
        ranges.append((lo, hi))
        lo = hi
    return ranges or [(vmin, vmax)]


def _fmt_num(x):
    return str(int(x)) if abs(x - round(x)) < 1e-9 else f'{x:.2f}'


@api.route('/api/attributes/<key>/browse', methods=["GET"])
@login_required
def browse_attribute(key):
    """Groups every media item that has a value for this field.

    - enum   -> one group per option
    - rating -> one group per whole-star value present
    - number -> statistical range buckets ("0 – 10", "10 – 20", ...)
    - text   -> one group per distinct value

    Query: media_type = 'all' | 'video' | 'image'  (default 'all')
           per_group  = cap on items returned per group (default 24, max 120)
    """
    field = AttributeField.query.filter_by(key=key).first()
    if not field:
        return Response(status=404)

    mt = request.args.get('media_type', 'all')
    types = ['video', 'image'] if mt == 'all' else [mt]
    if any(t not in _MEDIA_MODEL for t in types):
        return Response(status=400, response='media_type must be "video", "image", or "all".')
    try:
        per_group = min(max(int(request.args.get('per_group', 24)), 1), 120)
    except (TypeError, ValueError):
        per_group = 24

    groups = []

    if field.type == 'enum':
        # gather (option_id -> {media_type -> [ids]})
        rows = MediaAttributeOption.query.filter(
            MediaAttributeOption.field_key == key,
            MediaAttributeOption.media_type.in_(types),
        ).all()
        by_opt = {}
        for r in rows:
            by_opt.setdefault(r.option_id, []).append((r.media_type, r.media_id))
        opts = {o.id: o for o in AttributeOption.query.filter_by(field_key=key).all()}
        for oid, pairs in by_opt.items():
            opt = opts.get(oid)
            if not opt:
                continue
            groups.append({
                "key": f'opt:{oid}',
                "label": opt.value,
                "option_id": oid,
                "pairs": pairs,
            })
        groups.sort(key=lambda g: (-len(g['pairs']), g['label'].lower()))

    else:
        rows = MediaAttribute.query.filter(
            MediaAttribute.field_key == key,
            MediaAttribute.media_type.in_(types),
        ).all()

        if field.type == 'text':
            by_val = {}
            for r in rows:
                v = (r.value_text or '').strip()
                if not v:
                    continue
                by_val.setdefault(v, []).append((r.media_type, r.media_id))
            for v, pairs in by_val.items():
                groups.append({"key": f'txt:{v}', "label": v, "pairs": pairs})
            groups.sort(key=lambda g: (-len(g['pairs']), g['label'].lower()))

        else:  # number / rating
            nums = [(r.value_number, r.media_type, r.media_id)
                    for r in rows if r.value_number is not None]
            if nums:
                if field.type == 'rating':
                    by_star = {}
                    for val, t, mid in nums:
                        star = int(round(val))
                        by_star.setdefault(star, []).append((t, mid))
                    for star in sorted(by_star, reverse=True):
                        groups.append({
                            "key": f'star:{star}',
                            "label": f'{star}★',
                            "pairs": by_star[star],
                        })
                else:
                    vmin = min(v for v, _, _ in nums)
                    vmax = max(v for v, _, _ in nums)
                    ranges = _bucket_ranges(vmin, vmax)
                    for lo, hi in ranges:
                        is_last = (hi == vmax)
                        pairs = [
                            (t, mid) for v, t, mid in nums
                            if (lo <= v <= hi if is_last else lo <= v < hi)
                        ]
                        if not pairs:
                            continue
                        label = f'{_fmt_num(lo)} – {_fmt_num(hi)}'
                        groups.append({"key": f'rng:{lo}:{hi}', "label": label, "pairs": pairs})

    # hydrate media json per group (capped), collecting a total per group
    wanted = {t: set() for t in types}
    for g in groups:
        for t, mid in g['pairs'][:per_group]:
            wanted[t].add(mid)
    hydrated = {t: _media_rows_by_id(t, wanted[t]) for t in types}

    out_groups = []
    for g in groups:
        items = []
        for t, mid in g['pairs'][:per_group]:
            j = hydrated[t].get(mid)
            if j:
                items.append(j)
        out_groups.append({
            "key": g['key'],
            "label": g['label'],
            "count": len(g['pairs']),
            "items": items,
        })

    return jsonify({"field": field.json(), "groups": out_groups})


# ── Compact per-clip attribute badges ──────────────────────────────────────

def _abbr_number(x):
    """1234 -> '1.23k', 2500000 -> '2.5m'. Whole small numbers stay plain."""
    try:
        n = float(x)
    except (TypeError, ValueError):
        return str(x)
    for div, suf in ((1e9, 'b'), (1e6, 'm'), (1e3, 'k')):
        if abs(n) >= div:
            v = n / div
            return (f'{v:.2f}'.rstrip('0').rstrip('.')) + suf
    if abs(n - round(n)) < 1e-9:
        return str(int(round(n)))
    return f'{n:.2f}'.rstrip('0').rstrip('.')


def _badges_for(media_type, media_ids, fields_by_key, order_keys, limit):
    """{media_id: [ {key,label,icon,type,display}, ... up to `limit` ]}"""
    out = {mid: [] for mid in media_ids}
    if not media_ids:
        return out

    # non-enum values
    rows = MediaAttribute.query.filter(
        MediaAttribute.media_type == media_type,
        MediaAttribute.media_id.in_(media_ids),
    ).all()
    scalar = {}  # media_id -> {field_key -> display}
    for r in rows:
        f = fields_by_key.get(r.field_key)
        if not f:
            continue
        if r.value_text is not None and r.value_text != '':
            disp = r.value_text
        elif r.value_number is not None:
            if f.type == 'rating':
                disp = f'{_abbr_number(r.value_number)}/{f.rating_max or 5}'
            else:
                disp = _abbr_number(r.value_number)
        else:
            continue
        scalar.setdefault(r.media_id, {})[r.field_key] = disp

    # enum values (join the option text, comma-separated, capped)
    opt_rows = MediaAttributeOption.query.filter(
        MediaAttributeOption.media_type == media_type,
        MediaAttributeOption.media_id.in_(media_ids),
    ).all()
    enum_vals = {}  # media_id -> {field_key -> [values]}
    for r in opt_rows:
        if not r.option:
            continue
        enum_vals.setdefault(r.media_id, {}).setdefault(r.field_key, []).append(r.option.value)

    for mid in media_ids:
        picked = []
        for key in order_keys:
            f = fields_by_key.get(key)
            if not f:
                continue
            disp = None
            if f.type == 'enum':
                vals = (enum_vals.get(mid) or {}).get(key)
                if vals:
                    disp = ', '.join(vals[:2]) + ('…' if len(vals) > 2 else '')
            else:
                disp = (scalar.get(mid) or {}).get(key)
            if disp is None:
                continue
            picked.append({
                "key": f.key,
                "label": f.label,
                "icon": f.icon,
                "type": f.type,
                "display": disp,
            })
            if len(picked) >= limit:
                break
        out[mid] = picked
    return out


@api.route('/api/media/<media_type>/attribute-badges', methods=["POST"])
def media_attribute_badges(media_type):
    """Body: { ids: [...], limit: int (default 5) }
    Returns { <id>: [{key,label,icon,type,display}, ...] } — the first `limit`
    attribute values (in field sort order) set on each item, formatted compactly
    for display on a clip card."""
    if media_type not in _MEDIA_MODEL:
        return Response(status=404)
    data = request.json or {}
    ids = [str(i) for i in (data.get('ids') or [])]
    if not ids:
        return jsonify({})
    try:
        limit = min(max(int(data.get('limit', 5)), 1), 10)
    except (TypeError, ValueError):
        limit = 5

    fields = AttributeField.query.order_by(AttributeField.sort_order, AttributeField.label).all()
    fields_by_key = {f.key: f for f in fields}
    order_keys = [f.key for f in fields]
    return jsonify(_badges_for(media_type, ids, fields_by_key, order_keys, limit))


# ── Values on one media item ─────────────────────────────────────────────────

def _serialize_media_values(media_type, media_id):
    result = {}
    for m in MediaAttribute.query.filter_by(media_type=media_type, media_id=media_id).all():
        result[m.field_key] = m.value_text if m.value_text is not None else m.value_number
    by_field = {}
    for link in MediaAttributeOption.query.filter_by(media_type=media_type, media_id=media_id).all():
        by_field.setdefault(link.field_key, []).append(link.option)
    for field_key, opts in by_field.items():
        result[field_key] = [o.json() for o in opts if o]
    return result


@api.route('/api/media/<media_type>/<media_id>/attributes', methods=["GET"])
def get_media_attributes(media_type, media_id):
    if media_type not in _MEDIA_MODEL:
        return Response(status=404)
    if not _media_or_404(media_type, media_id):
        return Response(status=404)
    return jsonify(_serialize_media_values(media_type, media_id))


def _set_one_value(media_type, media_id, field, value):
    """Write (or clear, if value is None/[]) one field's value(s). Raises via
    returning an error string on hierarchy/type violations, else None."""
    if value is None or value == [] or value == '':
        if field.type == 'enum':
            MediaAttributeOption.query.filter_by(
                media_type=media_type, media_id=media_id, field_key=field.key
            ).delete(synchronize_session=False)
        else:
            MediaAttribute.query.filter_by(
                media_type=media_type, media_id=media_id, field_key=field.key
            ).delete(synchronize_session=False)
        return None

    err = _hierarchy_error(media_type, media_id, field)
    if err:
        return err

    if field.type == 'enum':
        option_ids = value if isinstance(value, list) else [value]
        if not field.multi and len(option_ids) > 1:
            return f'"{field.label}" only allows one value.'
        valid_ids = set()
        scoped = _resolve_ancestor_chain(field)[-1].parent_key == 'game'
        game_id = _media_game_id(media_type, media_id) if scoped else None
        for oid in option_ids:
            try:
                opt = db.session.get(AttributeOption, int(oid))
            except (TypeError, ValueError):
                return f'Invalid option for "{field.label}".'
            if not opt or opt.field_key != field.key:
                return f'Invalid option for "{field.label}".'
            if opt.game_id != game_id:
                legacy_nested_option = scoped and field.parent_key != 'game' and opt.game_id is None
                if legacy_nested_option:
                    has_local_options = AttributeOption.query.filter_by(game_id=game_id, field_key=field.key).first()
                    already_selected = MediaAttributeOption.query.filter_by(
                        media_type=media_type, media_id=media_id, field_key=field.key, option_id=opt.id
                    ).first()
                    legacy_nested_option = not has_local_options or already_selected is not None
                if not legacy_nested_option:
                    return f'That "{field.label}" option is unavailable for this {media_type}.'
            valid_ids.add(opt.id)
        MediaAttributeOption.query.filter_by(
            media_type=media_type, media_id=media_id, field_key=field.key
        ).delete(synchronize_session=False)
        for oid in valid_ids:
            db.session.add(MediaAttributeOption(
                media_type=media_type, media_id=media_id, field_key=field.key, option_id=oid
            ))
        return None

    # text / number / rating
    row = MediaAttribute.query.filter_by(
        media_type=media_type, media_id=media_id, field_key=field.key
    ).first()
    if not row:
        row = MediaAttribute(media_type=media_type, media_id=media_id, field_key=field.key,
                              created_at=datetime.utcnow())
        db.session.add(row)
    if field.type == 'text':
        row.value_text = str(value)[:256]
        row.value_number = None
    else:
        try:
            num = float(value)
        except (TypeError, ValueError):
            return f'"{field.label}" must be a number.'
        if field.type == 'rating':
            max_r = field.rating_max or 5
            if num < 0 or num > max_r:
                return f'"{field.label}" must be between 0 and {max_r}.'
        row.value_number = num
        row.value_text = None
    row.updated_at = datetime.utcnow()
    return None


@api.route('/api/media/<media_type>/<media_id>/attributes', methods=["PUT"])
@login_required
def set_media_attributes(media_type, media_id):
    """Body: { values: { field_key: value|[option_ids]|null, ... } }"""
    if media_type not in _MEDIA_MODEL:
        return Response(status=404)
    if not _media_or_404(media_type, media_id):
        return Response(status=404)
    data = request.json or {}
    values = data.get('values')
    if not isinstance(values, dict):
        return Response(status=400, response='values (object) is required.')

    fields = {f.key: f for f in AttributeField.query.filter(AttributeField.key.in_(values.keys())).all()}
    for field_key in values:
        if field_key not in fields:
            return Response(status=400, response=f'Unknown field "{field_key}".')

    # Apply parent-first so a field being set in the same request as its
    # ancestor doesn't trip the hierarchy check.
    order = sorted(values.keys(), key=lambda k: len(_resolve_ancestor_chain(fields[k])))
    for field_key in order:
        err = _set_one_value(media_type, media_id, fields[field_key], values[field_key])
        if err:
            db.session.rollback()
            return Response(status=400, response=err)

    db.session.commit()
    return jsonify(_serialize_media_values(media_type, media_id))


@api.route('/api/attributes/bulk', methods=["POST"])
@login_required
def bulk_set_attributes():
    """Body: { media_type: 'video'|'image', ids: [...], values: {field_key: value, ...} }
    Applies the same values to every id. Per-item hierarchy is still checked —
    an id missing a required ancestor is skipped and reported."""
    data = request.json or {}
    media_type = data.get('media_type')
    ids = data.get('ids') or []
    values = data.get('values')
    if media_type not in _MEDIA_MODEL or not ids or not isinstance(values, dict):
        return Response(status=400, response='media_type, ids, and values are required.')

    fields = {f.key: f for f in AttributeField.query.filter(AttributeField.key.in_(values.keys())).all()}
    for field_key in values:
        if field_key not in fields:
            return Response(status=400, response=f'Unknown field "{field_key}".')
    order = sorted(values.keys(), key=lambda k: len(_resolve_ancestor_chain(fields[k])))

    updated, skipped = [], []
    for media_id in ids:
        if not _media_or_404(media_type, media_id):
            skipped.append({"id": media_id, "error": "not found"})
            continue
        with db.session.begin_nested() as item:
            for field_key in order:
                err = _set_one_value(media_type, media_id, fields[field_key], values[field_key])
                if err:
                    item.rollback()
                    skipped.append({"id": media_id, "error": err})
                    break
            else:
                updated.append(media_id)
    db.session.commit()
    return jsonify({"updated": len(updated), "skipped": skipped})


# ── Faceted search ──────────────────────────────────────────────────────────
#
# POST /api/media/search
# Body: {
#   media_type: 'video' | 'image' | 'all',
#   game_keys:      [steamgriddb_id | slug, ...],   OR-match
#   series_ids:     [int, ...],                     OR-match
#   collection_ids: [int, ...],                     OR-match
#   tag_ids:        [int, ...],                     AND-match (has every tag)
#   no_tags:        bool,                            item has zero tags
#   attributes: {
#     <field_key>: { option_ids: [int, ...] }   -- enum: item has >=1 of these
#     <field_key>: { min: n, max: n }           -- number/rating range
#     <field_key>: { empty: true }              -- item has no value for this field
#   },                                            AND across fields
#   duration: { min: sec, max: sec },             video only
#   sort:  'newest'|'oldest'|'longest'|'shortest'|'name_asc'|'name_desc'|'most_views'|'least_views',
#   limit: int (default 500, max 2000), offset: int
# }
#
# Returns: { items: [<full media json + media_type>], total, facets: {...} }
# `facets` carries counts computed over the result set *before* limit/offset,
# so the UI can grey out zero-count options.

_SEARCH_MAX_LIMIT = 2000


def _resolve_game_ids(game_keys):
    """Map a mix of steamgriddb ids / slugs to game_metadata.id."""
    ids = set()
    for k in game_keys:
        k = str(k)
        g = None
        if k.isdigit():
            g = GameMetadata.query.filter_by(steamgriddb_id=int(k)).first()
        if not g:
            g = GameMetadata.query.filter_by(slug=k).first()
        if g:
            ids.add(g.id)
    return ids


def _media_ids_for_games(media_type, game_ids):
    link = _LINK_MODEL[media_type]
    col = _MEDIA_ID_COL[media_type]
    rows = link.query.filter(link.game_id.in_(game_ids)).with_entities(getattr(link, col)).all()
    return {r[0] for r in rows}


def _all_media_ids(media_type):
    model = _MEDIA_MODEL[media_type]
    id_col = _MEDIA_ID_COL[media_type]
    return {r[0] for r in model.query.with_entities(getattr(model, id_col)).all()}


def _candidate_ids_for(media_type, data, fields_by_key):
    """Intersection of every active filter for one media type.
    Returns a set of media ids, or None meaning "no filter narrowed it"."""
    id_col = _MEDIA_ID_COL[media_type]
    tag_link_model = VideoTagLink if media_type == 'video' else ImageTagLink

    candidate = None

    def _restrict(new_ids):
        nonlocal candidate
        candidate = set(new_ids) if candidate is None else (candidate & set(new_ids))

    # free-text — matches the title (and, for a linked game, its name)
    q = (data.get('q') or '').strip()
    if q:
        info_model = VideoInfo if media_type == 'video' else ImageInfo
        like = f'%{q}%'
        rows = info_model.query.filter(info_model.title.ilike(like)).with_entities(
            getattr(info_model, id_col)
        ).all()
        matched = {r[0] for r in rows}
        # also match on linked game name
        link_model = _LINK_MODEL[media_type]
        game_rows = GameMetadata.query.filter(GameMetadata.name.ilike(like)).with_entities(GameMetadata.id).all()
        gids = {r[0] for r in game_rows}
        if gids:
            matched |= _media_ids_for_games(media_type, gids)
        _restrict(matched)

    # game / series / collection all collapse to a set of game_ids, OR-merged
    game_ids = set()
    game_keys = data.get('game_keys') or []
    if game_keys:
        game_ids |= _resolve_game_ids(game_keys)
    series_ids = data.get('series_ids') or []
    if series_ids:
        rows = GameMetadata.query.filter(GameMetadata.series_id.in_(series_ids)).with_entities(GameMetadata.id).all()
        game_ids |= {r[0] for r in rows}
    collection_ids = data.get('collection_ids') or []
    if collection_ids:
        rows = GameCollectionLink.query.filter(
            GameCollectionLink.collection_id.in_(collection_ids)
        ).with_entities(GameCollectionLink.game_id).all()
        game_ids |= {r[0] for r in rows}
    if game_keys or series_ids or collection_ids:
        _restrict(_media_ids_for_games(media_type, game_ids) if game_ids else set())

    # tags — AND (item must carry every requested tag)
    tag_ids = data.get('tag_ids') or []
    for tid in tag_ids:
        rows = tag_link_model.query.filter_by(tag_id=tid).with_entities(
            getattr(tag_link_model, id_col)
        ).all()
        _restrict({r[0] for r in rows})

    # no_tags — item carries no tags at all
    if data.get('no_tags'):
        rows = tag_link_model.query.with_entities(getattr(tag_link_model, id_col)).all()
        tagged_ids = {r[0] for r in rows}
        _restrict(_all_media_ids(media_type) - tagged_ids)

    # attributes — AND across fields
    attrs = data.get('attributes') or {}
    for fkey, spec in attrs.items():
        field = fields_by_key.get(fkey)
        if not field or not spec:
            continue
        if spec.get('empty'):
            # item has no value at all for this field (enum or scalar)
            if field.type == 'enum':
                rows = MediaAttributeOption.query.filter(
                    MediaAttributeOption.media_type == media_type,
                    MediaAttributeOption.field_key == fkey,
                ).with_entities(MediaAttributeOption.media_id).all()
            else:
                rows = MediaAttribute.query.filter(
                    MediaAttribute.media_type == media_type,
                    MediaAttribute.field_key == fkey,
                    (MediaAttribute.value_number.isnot(None)) | (MediaAttribute.value_text.isnot(None)),
                ).with_entities(MediaAttribute.media_id).all()
            set_ids = {r[0] for r in rows}
            _restrict(_all_media_ids(media_type) - set_ids)
            continue
        if field.type == 'enum':
            opt_ids = spec.get('option_ids') or []
            if not opt_ids:
                continue
            rows = MediaAttributeOption.query.filter(
                MediaAttributeOption.media_type == media_type,
                MediaAttributeOption.field_key == fkey,
                MediaAttributeOption.option_id.in_(opt_ids),
            ).with_entities(MediaAttributeOption.media_id).all()
            _restrict({r[0] for r in rows})
        else:
            q = MediaAttribute.query.filter(
                MediaAttribute.media_type == media_type,
                MediaAttribute.field_key == fkey,
            )
            mn, mx = spec.get('min'), spec.get('max')
            if mn is not None:
                q = q.filter(MediaAttribute.value_number >= mn)
            if mx is not None:
                q = q.filter(MediaAttribute.value_number <= mx)
            if mn is None and mx is None:
                # "has any value" filter
                q = q.filter(
                    (MediaAttribute.value_number.isnot(None)) | (MediaAttribute.value_text.isnot(None))
                )
            rows = q.with_entities(MediaAttribute.media_id).all()
            _restrict({r[0] for r in rows})

    # duration — a video-only dimension. In "all" mode an active duration
    # filter therefore excludes every image (it can't satisfy it).
    dur = data.get('duration') or {}
    if dur.get('min') is not None or dur.get('max') is not None:
        if media_type == 'image':
            _restrict(set())
        else:
            q = db.session.query(VideoInfo.video_id).select_from(VideoInfo)
            if dur.get('min') is not None:
                q = q.filter(VideoInfo.duration >= dur['min'])
            if dur.get('max') is not None:
                q = q.filter(VideoInfo.duration <= dur['max'])
            _restrict({r[0] for r in q.all()})

    return candidate


def _fetch_rows(media_type, candidate):
    """All rows of `media_type` in the candidate set (candidate None => all)."""
    model = _MEDIA_MODEL[media_type]
    id_col = _MEDIA_ID_COL[media_type]
    base = model.query
    if media_type == 'video':
        base = base.join(VideoInfo)
    else:
        base = base.outerjoin(ImageInfo)
    if candidate is not None:
        if not candidate:
            return []
        base = base.filter(getattr(model, id_col).in_(candidate))
    return base.all()


def _row_sort_key(mt, r, sort):
    if sort in ('name_asc', 'name_desc'):
        return ((r.info.title if r.info else '') or '').lower()
    if sort in ('longest', 'shortest'):
        return (r.info.duration or 0) if (mt == 'video' and r.info) else 0
    # date-based
    d = getattr(r, 'recorded_at', None) or r.created_at
    return d or datetime.min


@api.route('/api/media/search', methods=["POST"])
@login_required
def media_search():
    data = request.json or {}
    media_type = data.get('media_type', 'video')
    types = ['video', 'image'] if media_type == 'all' else [media_type]
    if any(t not in _MEDIA_MODEL for t in types):
        return Response(status=400, response='media_type must be "video", "image", or "all".')

    try:
        limit = min(int(data.get('limit', 500)), _SEARCH_MAX_LIMIT)
    except (TypeError, ValueError):
        limit = 500
    try:
        offset = max(int(data.get('offset', 0)), 0)
    except (TypeError, ValueError):
        offset = 0

    fields_by_key = {f.key: f for f in AttributeField.query.all()}
    sort = data.get('sort') or 'newest'

    # gather (media_type, row) tuples across every requested type
    tagged = []
    for t in types:
        candidate = _candidate_ids_for(t, data, fields_by_key)
        for r in _fetch_rows(t, candidate):
            tagged.append((t, r))

    total = len(tagged)

    # sort the combined set
    if sort in ('most_views', 'least_views'):
        decorated = [
            (VideoView.count(r.video_id) if t == 'video' else 0, t, r) for t, r in tagged
        ]
        decorated.sort(key=lambda d: d[0], reverse=(sort == 'most_views'))
        tagged = [(t, r) for _, t, r in decorated]
    else:
        reverse = sort not in ('oldest', 'shortest', 'name_asc')
        tagged.sort(key=lambda tr: _row_sort_key(tr[0], tr[1], sort), reverse=reverse)

    page = tagged[offset:offset + limit]
    items = []
    for t, r in page:
        j = r.json()
        j['media_type'] = t
        if t == 'video':
            j['view_count'] = VideoView.count(r.video_id)
            j['tags'] = [l.tag.json() for l in VideoTagLink.query.filter_by(video_id=r.video_id).all() if l.tag]
        else:
            j['tags'] = [l.tag.json() for l in ImageTagLink.query.filter_by(image_id=r.image_id).all() if l.tag]
        items.append(j)

    # facets — merged across types (counts summed per option)
    facets = {"games": [], "attributes": {}}
    per_type_ids = {}
    for t in types:
        per_type_ids[t] = {getattr(r, _MEDIA_ID_COL[t]) for tt, r in tagged if tt == t}
    merged = None
    for t in types:
        f = _compute_facets(t, per_type_ids[t], fields_by_key)
        merged = f if merged is None else _merge_facets(merged, f)
    facets = merged or facets

    return jsonify({"items": items, "total": total, "facets": facets})


def _merge_facets(a, b):
    """Sum two facet blocks (from different media types) into one."""
    out = {"games": [], "attributes": {}}

    # games
    gc = {}
    for g in (a.get('games') or []) + (b.get('games') or []):
        e = gc.setdefault(g['key'], {"key": g['key'], "name": g['name'], "count": 0})
        e['count'] += g['count']
    out['games'] = sorted(gc.values(), key=lambda d: -d['count'])

    # attributes
    aa, ba = a.get('attributes') or {}, b.get('attributes') or {}
    for fkey in set(aa) | set(ba):
        fa, fb = aa.get(fkey), ba.get(fkey)
        src = fa or fb
        if src.get('type') == 'enum':
            oc = {}
            for o in ((fa or {}).get('options') or []) + ((fb or {}).get('options') or []):
                e = oc.setdefault(o['option_id'], {"option_id": o['option_id'], "value": o['value'], "count": 0})
                e['count'] += o['count']
            out['attributes'][fkey] = {
                "label": src['label'], "type": "enum",
                "options": sorted(oc.values(), key=lambda d: -d['count']),
            }
        else:
            mins = [x['min'] for x in (fa, fb) if x and 'min' in x]
            maxs = [x['max'] for x in (fa, fb) if x and 'max' in x]
            cnt = sum(x.get('count', 0) for x in (fa, fb) if x)
            out['attributes'][fkey] = {
                "label": src['label'], "type": src['type'],
                "min": min(mins) if mins else 0,
                "max": max(maxs) if maxs else 0,
                "count": cnt,
            }
    return out


def _compute_facets(media_type, result_ids, fields_by_key):
    """Counts within the current result set, so the UI can show 'Map: Dust2 (12)'
    and grey out options that would yield nothing."""
    if not result_ids:
        return {}
    link_model = _LINK_MODEL[media_type]
    id_col = _MEDIA_ID_COL[media_type]

    facets = {"games": [], "attributes": {}}

    # games
    game_counts = {}
    links = link_model.query.filter(getattr(link_model, id_col).in_(result_ids)).all()
    for l in links:
        game_counts[l.game_id] = game_counts.get(l.game_id, 0) + 1
    if game_counts:
        games = GameMetadata.query.filter(GameMetadata.id.in_(game_counts.keys())).all()
        facets["games"] = sorted(
            [{"key": g.route_key, "name": g.name, "count": game_counts[g.id]} for g in games],
            key=lambda d: -d["count"],
        )

    # enum attributes
    opt_rows = MediaAttributeOption.query.filter(
        MediaAttributeOption.media_type == media_type,
        MediaAttributeOption.media_id.in_(result_ids),
    ).all()
    by_field = {}
    for row in opt_rows:
        by_field.setdefault(row.field_key, {}).setdefault(row.option_id, 0)
        by_field[row.field_key][row.option_id] += 1
    for fkey, counts in by_field.items():
        field = fields_by_key.get(fkey)
        if not field:
            continue
        opts = AttributeOption.query.filter(AttributeOption.id.in_(counts.keys())).all()
        facets["attributes"][fkey] = {
            "label": field.label,
            "type": "enum",
            "options": sorted(
                [{"option_id": o.id, "value": o.value, "count": counts[o.id]} for o in opts],
                key=lambda d: -d["count"],
            ),
        }

    # number / rating attributes → min/max range present in the result set
    num_rows = MediaAttribute.query.filter(
        MediaAttribute.media_type == media_type,
        MediaAttribute.media_id.in_(result_ids),
        MediaAttribute.value_number.isnot(None),
    ).all()
    num_by_field = {}
    for row in num_rows:
        num_by_field.setdefault(row.field_key, []).append(row.value_number)
    for fkey, vals in num_by_field.items():
        field = fields_by_key.get(fkey)
        if not field:
            continue
        facets["attributes"][fkey] = {
            "label": field.label,
            "type": field.type,
            "min": min(vals),
            "max": max(vals),
            "count": len(vals),
        }

    return facets
