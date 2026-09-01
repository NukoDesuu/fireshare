import React from 'react'
import { Box, Typography } from '@mui/material'

/**
 * Sticky month header for a media group, with an optional larger year divider
 * rendered above it the first time a year appears.
 *
 * Props:
 *   group     - a group object from useMediaGroups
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
            mt: 4,
            mb: 1.5,
            px: { xs: 1.5, sm: 0 },
          }}
        >
          <Typography
            sx={{
              fontWeight: 800,
              fontSize: { xs: 22, sm: 28 },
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

      {/* Sticky month bar. It's a solid strip with generous padding so the
          card row it scrolls over is fully covered, not showing through. */}
      <Box
        sx={{
          position: 'sticky',
          top: topOffset,
          zIndex: 4,
          mx: { xs: -1.5, sm: 0 },
          px: { xs: 1.5, sm: 0 },
          pt: 1.25,
          pb: 1,
          mb: 1.5,
          // opaque app-bg (theme background.default) so cards above don't bleed
          // through the sticky header as it slides over them
          bgcolor: '#001E3C',
          boxShadow: '0 6px 10px -4px #001E3C',
        }}
      >
        <Typography
          sx={{
            fontSize: 12,
            fontWeight: 800,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            color: '#FFFFFFB0',
          }}
        >
          {group.key === 'no-date' ? 'No date' : group.label}
          <Box component="span" sx={{ color: '#FFFFFF40', ml: 1, fontWeight: 600 }}>
            {group.count}
          </Box>
        </Typography>
      </Box>
    </>
  )
}

export default MediaGroupHeader
