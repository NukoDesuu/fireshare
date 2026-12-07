import React from 'react'
import {
  Drawer,
  Box,
  Typography,
  IconButton,
  Button,
  Chip,
  Slider,
  Divider,
  CircularProgress,
} from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import { AttributeService, GameService, TagService } from '../../services'

/**
 * Faceted filter drawer for the video / image feeds.
 *
 * Props:
 *   open, onClose
 *   mediaType   'video' | 'image'
 *   value       current filter spec (see buildEmpty)
 *   onChange(spec)     called on every edit — parent runs the search
 *   facets      the `facets` block from the last search response (for counts + greying)
 *   total       result count from the last search (shown on Apply)
 *   loading     search in flight
 */

export const buildEmptyFilter = () => ({
  game_keys: [],
  series_ids: [],
  collection_ids: [],
  tag_ids: [],
  no_tags: false,
  attributes: {},
  duration: {},
})

export const isFilterActive = (f) => {
  if (!f) return false
  return (
    (f.game_keys && f.game_keys.length) ||
    (f.series_ids && f.series_ids.length) ||
    (f.collection_ids && f.collection_ids.length) ||
    (f.tag_ids && f.tag_ids.length) ||
    !!f.no_tags ||
    (f.attributes && Object.keys(f.attributes).length) ||
    (f.duration && (f.duration.min != null || f.duration.max != null))
  )
}

export const filterCount = (f) => {
  if (!f) return 0
  let n = 0
  n += (f.game_keys || []).length
  n += (f.series_ids || []).length
  n += (f.collection_ids || []).length
  n += (f.tag_ids || []).length
  if (f.no_tags) n += 1
  n += Object.keys(f.attributes || {}).length
  if (f.duration && (f.duration.min != null || f.duration.max != null)) n += 1
  return n
}

const secLabel = (s) => {
  if (s == null) return '—'
  const m = Math.floor(s / 60)
  const r = Math.round(s % 60)
  return m ? `${m}m${r ? ` ${r}s` : ''}` : `${r}s`
}

const sectionSx = { mb: 2.5 }
const headSx = {
  fontSize: 11,
  fontWeight: 800,
  letterSpacing: '0.1em',
  textTransform: 'uppercase',
  color: '#FFFFFF77',
  mb: 1,
}

const FacetFilterDrawer = ({ open, onClose, mediaType, value, onChange, facets, total, loading }) => {
  const f = value || buildEmptyFilter()
  const [games, setGames] = React.useState([])
  const [series, setSeries] = React.useState([])
  const [collections, setCollections] = React.useState([])
  const [tags, setTags] = React.useState([])
  const [fields, setFields] = React.useState([])
  const [fieldOptions, setFieldOptions] = React.useState({}) // fieldKey -> [{id,value}]
  const [gameOptions, setGameOptions] = React.useState({})
  const [maxDuration, setMaxDuration] = React.useState(600)
  const selectedGameKeys = JSON.stringify(f.game_keys || [])

  React.useEffect(() => {
    if (!open) return
    let cancelled = false
    setGameOptions({})
    Promise.all(JSON.parse(selectedGameKeys).map((key) =>
      AttributeService.getGameAttributes(key).then(({ data }) => data).catch(() => []),
    )).then((lists) => {
      if (cancelled) return
      const options = {}
      for (const field of lists.flat()) {
        if (!field.game_scoped || !field.options) continue
        options[field.key] = [...(options[field.key] || []), ...field.options]
      }
      setGameOptions(options)
    })
    return () => { cancelled = true }
  }, [open, selectedGameKeys])

  React.useEffect(() => {
    if (!open) return
    GameService.getGames().then((r) => setGames(r.data || [])).catch(() => {})
    GameService.getSeries().then((r) => setSeries(r.data || [])).catch(() => {})
    GameService.getCollections().then((r) => setCollections(r.data || [])).catch(() => {})
    TagService.getTags().then((r) => setTags(r.data || [])).catch(() => {})
    AttributeService.getFields()
      .then((r) => {
        const fl = r.data || []
        setFields(fl)
        // preload global (non game-scoped) enum options
        fl.filter((x) => x.type === 'enum' && !x.game_scoped).forEach((x) => {
          AttributeService.getFieldOptions(x.key)
            .then((rr) => setFieldOptions((prev) => ({ ...prev, [x.key]: rr.data || [] })))
            .catch(() => {})
        })
      })
      .catch(() => {})
  }, [open, mediaType])

  React.useEffect(() => {
    if (facets?.attributes) {
      // if a duration facet ever comes back we could use it; keep a sane default
    }
  }, [facets])

  const patch = (p) => onChange({ ...f, ...p })

  const toggleInList = (key, val) => {
    const list = f[key] || []
    const next = list.includes(val) ? list.filter((x) => x !== val) : [...list, val]
    patch({ [key]: next })
  }

  const gameCount = (key) => facets?.games?.find((g) => g.key === key)?.count

  const setAttrEnum = (fieldKey, optionId) => {
    const cur = f.attributes[fieldKey]?.option_ids || []
    const next = cur.includes(optionId) ? cur.filter((x) => x !== optionId) : [...cur, optionId]
    const attributes = { ...f.attributes }
    if (next.length) attributes[fieldKey] = { option_ids: next }
    else delete attributes[fieldKey]
    patch({ attributes })
  }

  const setAttrRange = (fieldKey, min, max) => {
    const attributes = { ...f.attributes }
    if (min == null && max == null) delete attributes[fieldKey]
    else attributes[fieldKey] = { ...(min != null ? { min } : {}), ...(max != null ? { max } : {}) }
    patch({ attributes })
  }

  const toggleAttrEmpty = (fieldKey) => {
    const attributes = { ...f.attributes }
    if (attributes[fieldKey]?.empty) delete attributes[fieldKey]
    else attributes[fieldKey] = { empty: true }
    patch({ attributes })
  }

  const enumFacet = (fieldKey) => facets?.attributes?.[fieldKey]
  const optCount = (fieldKey, optionId) =>
    enumFacet(fieldKey)?.options?.find((o) => o.option_id === optionId)?.count

  // Fields worth showing: enum fields with any known options, and number/rating fields.
  const enumFields = fields.filter((x) => x.type === 'enum')
  const numFields = fields.filter((x) => x.type === 'number' || x.type === 'rating')

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: { xs: '100%', sm: 380 },
          bgcolor: '#041223',
          borderLeft: '1px solid #FFFFFF1A',
          p: 2,
          color: 'white',
        },
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
        <Typography sx={{ fontWeight: 800, flex: 1 }}>Filters</Typography>
        {loading && <CircularProgress size={16} sx={{ mr: 1, color: '#FFFFFF88' }} />}
        <Button
          size="small"
          onClick={() => onChange(buildEmptyFilter())}
          sx={{ color: '#FFFFFF88', mr: 0.5 }}
          disabled={!isFilterActive(f)}
        >
          Clear
        </Button>
        <IconButton size="small" onClick={onClose} sx={{ color: '#FFFFFF88' }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>

      <Box sx={{ overflowY: 'auto', flex: 1, pr: 0.5 }}>
        {/* Games */}
        <Box sx={sectionSx}>
          <Typography sx={headSx}>Game</Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
            {games
              .slice()
              .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
              .map((g) => {
                const c = gameCount(g.key)
                const sel = (f.game_keys || []).includes(g.key)
                const zero = facets?.games && c == null && !sel
                return (
                  <Chip
                    key={g.key}
                    label={c != null ? `${g.name} (${c})` : g.name}
                    size="small"
                    onClick={() => toggleInList('game_keys', g.key)}
                    sx={{
                      bgcolor: sel ? '#2684FF' : '#FFFFFF12',
                      color: zero ? '#FFFFFF44' : 'white',
                      '&:hover': { bgcolor: sel ? '#1976D2' : '#FFFFFF22' },
                    }}
                  />
                )
              })}
          </Box>
        </Box>

        {/* Series */}
        {series.length > 0 && (
          <Box sx={sectionSx}>
            <Typography sx={headSx}>Series</Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
              {series.map((s) => (
                <Chip
                  key={s.id}
                  label={s.name}
                  size="small"
                  onClick={() => toggleInList('series_ids', s.id)}
                  sx={{
                    bgcolor: (f.series_ids || []).includes(s.id) ? '#2684FF' : '#FFFFFF12',
                    color: 'white',
                  }}
                />
              ))}
            </Box>
          </Box>
        )}

        {/* Collections */}
        {collections.length > 0 && (
          <Box sx={sectionSx}>
            <Typography sx={headSx}>Collections</Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
              {collections.map((c) => (
                <Chip
                  key={c.id}
                  label={c.name}
                  size="small"
                  onClick={() => toggleInList('collection_ids', c.id)}
                  sx={{
                    bgcolor: (f.collection_ids || []).includes(c.id) ? '#2684FF' : '#FFFFFF12',
                    color: 'white',
                  }}
                />
              ))}
            </Box>
          </Box>
        )}

        {/* Tags */}
        {tags.length > 0 && (
          <Box sx={sectionSx}>
            <Typography sx={headSx}>Tags (must have all)</Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
              <Chip
                label="No tags"
                size="small"
                onClick={() => patch({ no_tags: !f.no_tags, tag_ids: f.no_tags ? f.tag_ids : [] })}
                sx={{
                  bgcolor: f.no_tags ? '#2684FF' : '#FFFFFF12',
                  color: 'white',
                }}
              />
              {tags.map((t) => (
                <Chip
                  key={t.id}
                  label={t.name}
                  size="small"
                  disabled={!!f.no_tags}
                  onClick={() => toggleInList('tag_ids', t.id)}
                  sx={{
                    bgcolor: (f.tag_ids || []).includes(t.id) ? '#2684FF' : '#FFFFFF12',
                    color: 'white',
                  }}
                />
              ))}
            </Box>
          </Box>
        )}

        <Divider sx={{ borderColor: '#FFFFFF14', my: 2 }} />

        {/* Duration (video only) */}
        {mediaType === 'video' && (
          <Box sx={sectionSx}>
            <Typography sx={headSx}>
              Length {(f.duration?.min != null || f.duration?.max != null) && (
                <Box component="span" sx={{ color: '#2684FF', ml: 0.5 }}>
                  {secLabel(f.duration?.min ?? 0)} – {secLabel(f.duration?.max ?? maxDuration)}
                </Box>
              )}
            </Typography>
            <Box sx={{ px: 1 }}>
              <Slider
                size="small"
                min={0}
                max={maxDuration}
                value={[f.duration?.min ?? 0, f.duration?.max ?? maxDuration]}
                onChange={(_, v) => {
                  const [mn, mx] = v
                  patch({
                    duration: {
                      ...(mn > 0 ? { min: mn } : {}),
                      ...(mx < maxDuration ? { max: mx } : {}),
                    },
                  })
                }}
                valueLabelDisplay="auto"
                valueLabelFormat={secLabel}
                sx={{ color: '#2684FF' }}
              />
              <Box sx={{ display: 'flex', gap: 1, mt: 0.5 }}>
                {[30, 60, 120, 300].map((s) => (
                  <Chip
                    key={s}
                    label={`> ${secLabel(s)}`}
                    size="small"
                    variant="outlined"
                    onClick={() => patch({ duration: { min: s } })}
                    sx={{ borderColor: '#FFFFFF33', color: '#FFFFFFAA' }}
                  />
                ))}
              </Box>
            </Box>
          </Box>
        )}

        {/* Enum attributes */}
        {enumFields.map((field) => {
          const fac = enumFacet(field.key)
          const byId = new Map()
          for (const option of (field.game_scoped ? gameOptions[field.key] : fieldOptions[field.key]) || []) {
            byId.set(option.id, option)
          }
          for (const option of fac?.options || []) {
            byId.set(option.option_id, { id: option.option_id, value: option.value, count: option.count })
          }
          const opts = [...byId.values()]
          const isEmpty = !!f.attributes[field.key]?.empty
          if (!opts.length && !isEmpty) return null
          const sel = f.attributes[field.key]?.option_ids || []
          return (
            <Box key={field.key} sx={sectionSx}>
              <Typography sx={headSx}>{field.label}</Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                <Chip
                  label="No value"
                  size="small"
                  onClick={() => toggleAttrEmpty(field.key)}
                  sx={{
                    bgcolor: isEmpty ? '#2684FF' : '#FFFFFF12',
                    color: 'white',
                  }}
                />
                {opts.map((o) => {
                  const isSel = sel.includes(o.id)
                  const c = o.count ?? optCount(field.key, o.id)
                  return (
                    <Chip
                      key={o.id}
                      label={c != null ? `${o.value} (${c})` : o.value}
                      size="small"
                      disabled={isEmpty}
                      onClick={() => setAttrEnum(field.key, o.id)}
                      sx={{
                        bgcolor: isSel ? '#2684FF' : '#FFFFFF12',
                        color: c === 0 && !isSel ? '#FFFFFF44' : 'white',
                      }}
                    />
                  )
                })}
              </Box>
            </Box>
          )
        })}

        {/* Number / rating attributes */}
        {numFields.map((field) => {
          const fac = enumFacet(field.key)
          const lo = fac?.min ?? 0
          const hi = fac?.max ?? (field.type === 'rating' ? field.rating_max || 5 : 100)
          const cur = f.attributes[field.key] || {}
          const isEmpty = !!cur.empty
          if (hi <= lo && !isEmpty) return null
          return (
            <Box key={field.key} sx={sectionSx}>
              <Typography sx={headSx}>
                {field.label}
                {(cur.min != null || cur.max != null) && (
                  <Box component="span" sx={{ color: '#2684FF', ml: 0.5 }}>
                    {cur.min ?? lo} – {cur.max ?? hi}
                  </Box>
                )}
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: hi > lo ? 1 : 0 }}>
                <Chip
                  label="No value"
                  size="small"
                  onClick={() => toggleAttrEmpty(field.key)}
                  sx={{
                    bgcolor: isEmpty ? '#2684FF' : '#FFFFFF12',
                    color: 'white',
                  }}
                />
              </Box>
              {hi > lo && (
                <Box sx={{ px: 1, opacity: isEmpty ? 0.4 : 1, pointerEvents: isEmpty ? 'none' : 'auto' }}>
                  <Slider
                    size="small"
                    min={lo}
                    max={hi}
                    value={[cur.min ?? lo, cur.max ?? hi]}
                    onChange={(_, v) => {
                      const [mn, mx] = v
                      setAttrRange(field.key, mn > lo ? mn : null, mx < hi ? mx : null)
                    }}
                    valueLabelDisplay="auto"
                    sx={{ color: '#2684FF' }}
                  />
                </Box>
              )}
            </Box>
          )
        })}
      </Box>

      <Box sx={{ pt: 1.5, borderTop: '1px solid #FFFFFF14' }}>
        <Button
          fullWidth
          variant="contained"
          onClick={onClose}
          sx={{ bgcolor: '#2684FF', '&:hover': { bgcolor: '#1976D2' } }}
        >
          {loading ? 'Searching…' : total != null ? `Show ${total} result${total === 1 ? '' : 's'}` : 'Apply'}
        </Button>
      </Box>
    </Drawer>
  )
}

export default FacetFilterDrawer
