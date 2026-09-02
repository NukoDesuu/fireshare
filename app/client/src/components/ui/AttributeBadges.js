import React from 'react'
import { Box, Tooltip } from '@mui/material'

/**
 * Compact horizontal strip of attribute values for a clip card.
 * Each badge is the field's emoji/icon (or its label initial) + a short value.
 *
 * Props:
 *   badges - [{ key, label, icon, type, display }] from
 *            AttributeService.attributeBadges(...)
 *   max    - hard cap on how many to render (default 5)
 */
const AttributeBadges = ({ badges, max = 5 }) => {
  if (!badges || badges.length === 0) return null
  const shown = badges.slice(0, max)

  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.5 }}>
      {shown.map((b) => (
        <Tooltip key={b.key} title={`${b.label}: ${b.display}`}>
          <Box
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.4,
              bgcolor: '#FFFFFF12',
              borderRadius: '6px',
              px: 0.6,
              py: 0.15,
              maxWidth: 140,
              fontSize: 11,
              color: '#FFFFFFCC',
              lineHeight: 1.5,
            }}
          >
            <Box component="span" sx={{ fontSize: 12, flexShrink: 0 }}>
              {b.icon || b.label.slice(0, 1).toUpperCase()}
            </Box>
            <Box
              component="span"
              sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            >
              {b.display}
            </Box>
          </Box>
        </Tooltip>
      ))}
    </Box>
  )
}

export default AttributeBadges
