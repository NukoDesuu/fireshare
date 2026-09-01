import React from 'react'
import { Box, Typography } from '@mui/material'

/**
 * Sticky month header for a media group, with an optional larger year divider
 * rendered above it the first time a year appears.
 *
 * Props:
 *   group    - a group object from useMediaGroups
 *   topOffset - px to stick below (navbar / toolbar height). Default 0.
 */
const MediaGroupHeader = ({ group, topOffset = 0 }) => {
  return (
    <>
      {group.isFirstOfYear && (
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            mt: 3,
            mb: 1,
            px: { xs: 1.5, sm: 0 },
          }}
        >
          <Typography
            sx={{
              fontWeight: 800,
              fontSize: { xs: 20, sm: 26 },
              color: 'white',
              letterSpacing: '-0.02em',
              fontFamily: '"Montserrat",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
              flexShrink: 0,
            }}
          >
            {group.year}
          </Typography>
          <Box sx={{ flex: 1, height: '1px', bgcolor: '#FFFFFF1A' }} />
        </Box>
      )}
      <Box
        sx={{
          position: 'sticky',
          top: topOffset,
          zIndex: 3,
          py: 0.75,
          mb: 1,
          px: { xs: 1.5, sm: 0 },
          backdropFilter: 'blur(8px)',
          background: 'linear-gradient(to bottom, rgba(4,18,35,0.92) 60%, rgba(4,18,35,0))',
        }}
      >
        <Typography
          sx={{
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: '#FFFFFF99',
          }}
        >
          {group.key === 'no-date' ? 'No date' : group.label}
          <Box component="span" sx={{ color: '#FFFFFF44', ml: 1, fontWeight: 500 }}>
            {group.count}
          </Box>
        </Typography>
      </Box>
    </>
  )
}

export default MediaGroupHeader
