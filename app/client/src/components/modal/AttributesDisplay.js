import React from 'react'
import { Box, Typography, Chip, Rating } from '@mui/material'
import StarIcon from '@mui/icons-material/Star'
import { AttributeService } from '../../services'

/**
 * Read-only view of the attribute values set on a media item — shown in the
 * expanded modal (not edit mode). Only renders fields that have a real value:
 * a non-empty string, a number that isn't null, a rating > 0, or at least one
 * chosen enum option. Fields with nothing set are omitted entirely.
 *
 * Props:
 *   gameKey  - the linked game's key, or null/undefined
 *   values   - { field_key: value | [{id,value}] } from GET .../attributes
 */
const AttributesDisplay = ({ gameKey, values = {} }) => {
  const [fields, setFields] = React.useState([])

  React.useEffect(() => {
    let cancelled = false
    const req = gameKey
      ? AttributeService.getGameAttributes(gameKey)
      : AttributeService.getFields().then((res) => ({
          data: (res.data || []).filter((f) => !f.parent_key || f.parent_key !== 'game'),
        }))
    req
      .then((res) => {
        if (!cancelled) setFields(res.data || [])
      })
      .catch(() => {
        if (!cancelled) setFields([])
      })
    return () => {
      cancelled = true
    }
  }, [gameKey])

  const rows = fields
    .map((field) => {
      const raw = values[field.key]
      if (field.type === 'enum') {
        const opts = Array.isArray(raw) ? raw.filter((o) => o && typeof o === 'object') : []
        if (opts.length === 0) return null
        return { field, kind: 'enum', opts }
      }
      if (field.type === 'rating') {
        const n = Number(raw)
        if (!n || n <= 0) return null
        return { field, kind: 'rating', value: n }
      }
      if (field.type === 'number') {
        if (raw === null || raw === undefined || raw === '' || Number(raw) === 0) return null
        return { field, kind: 'number', value: raw }
      }
      // text
      if (!raw || String(raw).trim() === '') return null
      return { field, kind: 'text', value: String(raw) }
    })
    .filter(Boolean)

  if (rows.length === 0) return null

  return (
    <Box>
      <Typography
        sx={{
          fontSize: 11,
          color: '#FFFFFFB3',
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
          mb: 1,
        }}
      >
        Attributes
      </Typography>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        {rows.map(({ field, kind, opts, value }) => (
          <Box
            key={field.key}
            sx={{ display: 'flex', alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}
          >
            <Typography
              sx={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: '#FFFFFF66',
                flexShrink: 0,
                minWidth: 64,
              }}
            >
              {field.label}
            </Typography>
            {kind === 'enum' && (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                {opts.map((o) => (
                  <Chip
                    key={o.id}
                    label={o.value}
                    size="small"
                    sx={{ bgcolor: '#FFFFFF14', color: 'white', height: 22, fontSize: 12 }}
                  />
                ))}
              </Box>
            )}
            {kind === 'rating' && (
              <Rating
                value={value}
                max={field.rating_max || 5}
                readOnly
                size="small"
                icon={<StarIcon fontSize="inherit" />}
                sx={{ color: '#f5a623' }}
              />
            )}
            {(kind === 'number' || kind === 'text') && (
              <Typography sx={{ fontSize: 14, color: 'white' }}>
                {value}
                {kind === 'number' && field.unit ? ` ${field.unit}` : ''}
              </Typography>
            )}
          </Box>
        ))}
      </Box>
    </Box>
  )
}

export default AttributesDisplay
