import React from 'react'
import {
  Box,
  Typography,
  TextField,
  Autocomplete,
  Rating,
  Chip,
  Tooltip,
  Button,
  IconButton,
} from '@mui/material'
import LockIcon from '@mui/icons-material/Lock'
import AddIcon from '@mui/icons-material/Add'
import CloseIcon from '@mui/icons-material/Close'
import { AttributeService } from '../../services'
import { labelSx, inputSx } from '../../common/modalStyles'

/**
 * Renders every attribute field applicable to a media item — the game's
 * enabled fields (Map, Score, ...) plus always-available global fields
 * (Players, Platform, ...) — and lets the user edit values inline.
 *
 * Each edit calls onChange(fieldKey, value) immediately; the caller decides
 * whether to save per-field (single item) or stage-and-batch (bulk dialog).
 *
 * Text / number / rating fields stay collapsed behind an "+ Add <label>"
 * affordance until they hold a value, so an unset field doesn't sit there as
 * an empty input. Enum fields use a search / dropdown picker.
 *
 * Props:
 *   gameKey     - the linked game's key, or null/undefined if unlinked
 *   values      - { field_key: value|[{id,value}] } current values
 *   onChange(fieldKey, value) - value shape matches the field type:
 *                 text -> string, number/rating -> number,
 *                 enum -> array of option ids (even for single-select)
 *   disabled    - read-only display
 */
const AttributesEditor = ({ gameKey, values = {}, onChange, disabled = false }) => {
  const [fields, setFields] = React.useState([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState(false)
  // fields the user has explicitly revealed this session (non-enum, still empty)
  const [revealed, setRevealed] = React.useState({})

  React.useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(false)
    setRevealed({})
    const req = gameKey
      ? AttributeService.getGameAttributes(gameKey)
      : AttributeService.getFields().then((res) => ({
          data: (res.data || []).filter((f) => !f.game_scoped),
        }))
    req
      .then(async (res) => {
        const list = res.data || []
        // getGameAttributes already attaches `options`; the plain field list
        // (unlinked / global fields) does not — fetch them for each enum so the
        // picker has choices and can render the saved chip.
        const needOptions = list.filter((f) => f.type === 'enum' && !f.options)
        if (needOptions.length) {
          const fetched = await Promise.all(
            needOptions.map((f) =>
              AttributeService.getFieldOptions(f.key)
                .then((r) => [f.key, r.data || []]),
            ),
          )
          const byKey = Object.fromEntries(fetched)
          list.forEach((f) => {
            if (f.key in byKey) f.options = byKey[f.key]
          })
        }
        if (!cancelled) setFields(list)
      })
      .catch(() => { if (!cancelled) setError(true) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [gameKey])

  // `values[fieldKey]` for an enum field is either the server shape
  // ([{id, value}, ...], from GET .../attributes) or raw ids ([id, ...], right
  // after a local onChange) — normalise both to a list of ids.
  const optionIdsFor = (fieldKey) => {
    const v = values[fieldKey]
    if (!Array.isArray(v)) return []
    return v.map((o) => (o && typeof o === 'object' ? o.id : o))
  }

  // Options to render in an enum picker: the field's own list, plus any option
  // objects that arrived via `values` (server shape) but aren't in that list
  // yet — so a saved chip shows even before/without the option fetch.
  const optionsForField = (field) => {
    const own = field.options || []
    const v = values[field.key]
    if (!Array.isArray(v)) return own
    const known = new Set(own.map((o) => o.id))
    const extra = v.filter((o) => o && typeof o === 'object' && !known.has(o.id))
    return extra.length ? [...own, ...extra] : own
  }

  const hasValue = (field) => {
    const v = values[field.key]
    if (field.type === 'enum') return optionIdsFor(field.key).length > 0
    if (field.type === 'rating') return Number(v) > 0
    if (field.type === 'number') return v !== null && v !== undefined && v !== ''
    return typeof v === 'string' && v.trim() !== ''
  }

  const reveal = (key) => setRevealed((r) => ({ ...r, [key]: true }))
  const collapse = (key, field) => {
    setRevealed((r) => ({ ...r, [key]: false }))
    onChange(field.key, null)
  }

  const handleAddOption = async (field, value) => {
    const trimmed = (value || '').trim()
    if (!trimmed) return
    try {
      const res = gameKey
        ? await AttributeService.addGameOption(gameKey, field.key, trimmed)
        : await AttributeService.addGlobalOption(field.key, trimmed)
      const opt = res.data
      setFields((prev) =>
        prev.map((f) => (f.key === field.key ? { ...f, options: [...(f.options || []), opt] } : f)),
      )
      const current = optionIdsFor(field.key)
      onChange(field.key, field.multi ? [...new Set([...current, opt.id])] : [opt.id])
    } catch (err) {
      console.error('Failed to add option:', err)
    }
  }

  if (loading || error || !fields.length) {
    return (
      <Typography sx={{ fontSize: 13, color: '#FFFFFFAA' }}>
        {loading ? 'Loading attributes…' : error ? 'Could not load attribute choices.' : 'No attributes are available for this item.'}
      </Typography>
    )
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {fields.map((field) => {
        const parent = fields.find((item) => item.key === field.parent_key)
        const locked = field.game_scoped && parent && !hasValue(parent)
        const allowNewOptions = !field.game_scoped
        const isEnum = field.type === 'enum'
        const showInput = isEnum || locked || hasValue(field) || revealed[field.key]

        return (
          <Box key={field.key}>
            {!showInput ? (
              <Button
                size="small"
                startIcon={<AddIcon sx={{ fontSize: 16 }} />}
                onClick={() => reveal(field.key)}
                disabled={disabled}
                sx={{
                  color: '#FFFFFF88',
                  textTransform: 'none',
                  fontSize: 13,
                  px: 1,
                  justifyContent: 'flex-start',
                  '&:hover': { color: 'white', bgcolor: '#FFFFFF0D' },
                }}
              >
                {field.label}
                {field.unit ? ` (${field.unit})` : ''}
              </Button>
            ) : (
              <>
                <Typography sx={{ ...labelSx, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  {field.label}
                  {field.unit && (
                    <Box component="span" sx={{ textTransform: 'none', opacity: 0.6 }}>
                      ({field.unit})
                    </Box>
                  )}
                  {locked && (
                    <Tooltip title={`Set ${parent.label} first`}>
                      <LockIcon sx={{ fontSize: 12, opacity: 0.5 }} />
                    </Tooltip>
                  )}
                  {!isEnum && !locked && !hasValue(field) && (
                    <IconButton
                      size="small"
                      onClick={() => collapse(field.key, field)}
                      sx={{ ml: 'auto', p: 0.25, color: '#FFFFFF55', '&:hover': { color: 'white' } }}
                    >
                      <CloseIcon sx={{ fontSize: 14 }} />
                    </IconButton>
                  )}
                </Typography>

                {field.type === 'text' && (
                  <TextField
                    fullWidth
                    size="small"
                    autoFocus={Boolean(revealed[field.key])}
                    value={values[field.key] || ''}
                    onChange={(e) => onChange(field.key, e.target.value)}
                    disabled={disabled || locked}
                    sx={inputSx}
                  />
                )}

                {field.type === 'number' && (
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    autoFocus={Boolean(revealed[field.key])}
                    value={values[field.key] ?? ''}
                    onChange={(e) =>
                      onChange(field.key, e.target.value === '' ? null : Number(e.target.value))
                    }
                    disabled={disabled || locked}
                    sx={inputSx}
                  />
                )}

                {field.type === 'rating' && (
                  <Rating
                    value={values[field.key] ?? 0}
                    max={field.rating_max || 5}
                    onChange={(_, v) => onChange(field.key, v)}
                    disabled={disabled || locked}
                    sx={{ color: '#f5a623' }}
                  />
                )}

                {isEnum && !locked && (() => {
                  const enumOptions = optionsForField(field)
                  return (
                  <Autocomplete
                    multiple={field.multi}
                    freeSolo={allowNewOptions}
                    openOnFocus
                    size="small"
                    options={enumOptions}
                    getOptionLabel={(o) => (typeof o === 'string' ? o : o.value)}
                    filterOptions={(opts, params) => {
                      const filtered = opts.filter((o) =>
                        (typeof o === 'string' ? o : o.value)
                          .toLowerCase()
                          .includes(params.inputValue.toLowerCase()),
                      )
                      const q = params.inputValue.trim()
                      if (
                        allowNewOptions && q &&
                        !opts.some(
                          (o) => (typeof o === 'string' ? o : o.value).toLowerCase() === q.toLowerCase(),
                        )
                      ) {
                        filtered.push({ __add: true, value: q })
                      }
                      return filtered
                    }}
                    renderOption={(props, option) =>
                      option.__add ? (
                        <li {...props} key="__add">
                          <AddIcon sx={{ fontSize: 16, mr: 1, opacity: 0.7 }} />
                          Add “{option.value}”
                        </li>
                      ) : (
                        <li {...props} key={option.id}>
                          {option.value}
                        </li>
                      )
                    }
                    value={
                      field.multi
                        ? enumOptions.filter((o) => optionIdsFor(field.key).includes(o.id))
                        : enumOptions.find((o) => optionIdsFor(field.key).includes(o.id)) || null
                    }
                    onChange={(_, val) => {
                      if (field.multi) {
                        const picked = (val || []).filter((v) => typeof v !== 'string' && !v.__add)
                        const created = (val || []).filter((v) => typeof v === 'string' || v.__add)
                        onChange(
                          field.key,
                          picked.map((o) => o.id),
                        )
                        created.forEach((c) => handleAddOption(field, typeof c === 'string' ? c : c.value))
                      } else {
                        if (typeof val === 'string') {
                          handleAddOption(field, val)
                        } else if (val && val.__add) {
                          handleAddOption(field, val.value)
                        } else {
                          onChange(field.key, val ? [val.id] : [])
                        }
                      }
                    }}
                    disabled={disabled}
                    renderTags={(tagValues, getTagProps) =>
                      tagValues.map((opt, idx) => (
                        <Chip
                          {...getTagProps({ index: idx })}
                          key={opt.id}
                          label={opt.value}
                          size="small"
                          sx={{ bgcolor: '#FFFFFF14', color: 'white' }}
                        />
                      ))
                    }
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        size="small"
                        placeholder={allowNewOptions ? 'Search or add…' : 'Search choices…'}
                        sx={inputSx}
                      />
                    )}
                  />
                  )
                })()}

                {isEnum && locked && (
                  <TextField
                    fullWidth
                    size="small"
                    disabled
                    placeholder="Link a game first"
                    sx={inputSx}
                  />
                )}
              </>
            )}
          </Box>
        )
      })}
    </Box>
  )
}

export default AttributesEditor
