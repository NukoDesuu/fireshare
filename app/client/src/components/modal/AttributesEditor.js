import React from 'react'
import {
  Box,
  Typography,
  TextField,
  Autocomplete,
  Rating,
  Chip,
  Tooltip,
} from '@mui/material'
import LockIcon from '@mui/icons-material/Lock'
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
  const [newOptionInput, setNewOptionInput] = React.useState({})

  const load = React.useCallback(() => {
    setLoading(true)
    const req = gameKey
      ? AttributeService.getGameAttributes(gameKey)
      : AttributeService.getFields().then((res) => ({
          data: (res.data || []).filter((f) => !f.parent_key || f.parent_key !== 'game'),
        }))
    req
      .then((res) => setFields(res.data || []))
      .catch(() => setFields([]))
      .finally(() => setLoading(false))
  }, [gameKey])

  React.useEffect(() => {
    load()
  }, [load])

  // `values[fieldKey]` for an enum field is either the server shape
  // ([{id, value}, ...], from GET .../attributes) or raw ids ([id, ...], right
  // after a local onChange) — normalise both to a list of ids.
  const optionIdsFor = (fieldKey) => {
    const v = values[fieldKey]
    if (!Array.isArray(v)) return []
    return v.map((o) => (o && typeof o === 'object' ? o.id : o))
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
      onChange(field.key, [...current, opt.id])
      setNewOptionInput((prev) => ({ ...prev, [field.key]: '' }))
    } catch (err) {
      console.error('Failed to add option:', err)
    }
  }

  if (loading) return null
  if (fields.length === 0) {
    return gameKey ? null : (
      <Typography sx={{ fontSize: 12, color: '#FFFFFF55' }}>
        No attribute fields defined yet — add some from the Attributes page.
      </Typography>
    )
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {fields.map((field) => {
        const locked = field.parent_key === 'game' && !gameKey
        return (
          <Box key={field.key}>
            <Typography sx={{ ...labelSx, display: 'flex', alignItems: 'center', gap: 0.5 }}>
              {field.label}
              {field.unit && <Box component="span" sx={{ textTransform: 'none', opacity: 0.6 }}>({field.unit})</Box>}
              {locked && (
                <Tooltip title="Link a game first">
                  <LockIcon sx={{ fontSize: 12, opacity: 0.5 }} />
                </Tooltip>
              )}
            </Typography>

            {field.type === 'text' && (
              <TextField
                fullWidth
                size="small"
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
                value={values[field.key] ?? ''}
                onChange={(e) => onChange(field.key, e.target.value === '' ? null : Number(e.target.value))}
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

            {field.type === 'enum' && !locked && (
              <Autocomplete
                multiple={field.multi}
                freeSolo
                size="small"
                options={field.options || []}
                getOptionLabel={(o) => (typeof o === 'string' ? o : o.value)}
                value={
                  field.multi
                    ? (field.options || []).filter((o) => optionIdsFor(field.key).includes(o.id))
                    : (field.options || []).find((o) => optionIdsFor(field.key).includes(o.id)) || null
                }
                onChange={(_, val) => {
                  if (field.multi) {
                    const picked = (val || []).filter((v) => typeof v !== 'string')
                    const created = (val || []).filter((v) => typeof v === 'string')
                    onChange(field.key, picked.map((o) => o.id))
                    created.forEach((name) => handleAddOption(field, name))
                  } else {
                    if (typeof val === 'string') {
                      handleAddOption(field, val)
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
                    placeholder={field.multi ? 'Select or type to add…' : 'Select…'}
                    sx={inputSx}
                  />
                )}
              />
            )}

            {field.type === 'enum' && locked && (
              <TextField fullWidth size="small" disabled placeholder="Link a game first" sx={inputSx} />
            )}
          </Box>
        )
      })}
    </Box>
  )
}

export default AttributesEditor
