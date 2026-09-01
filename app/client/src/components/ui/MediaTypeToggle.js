import React from 'react'
import { ToggleButton, ToggleButtonGroup, Tooltip } from '@mui/material'
import CollectionsIcon from '@mui/icons-material/Collections'
import MovieIcon from '@mui/icons-material/Movie'
import ImageIcon from '@mui/icons-material/Image'

/**
 * Filter a mixed media feed by type. value is one of 'all' | 'videos' | 'images'.
 * Hidden entirely when there is only one kind of media present.
 */
const MediaTypeToggle = ({ value, onChange, hasVideos, hasImages, size = 'small' }) => {
  if (!hasVideos || !hasImages) return null

  return (
    <ToggleButtonGroup
      exclusive
      size={size}
      value={value}
      onChange={(_, v) => v && onChange(v)}
      sx={{
        height: 38,
        flexShrink: 0,
        '& .MuiToggleButton-root': {
          color: '#FFFFFF88',
          borderColor: '#FFFFFF26',
          px: 1.25,
          '&.Mui-selected': {
            color: 'white',
            bgcolor: '#2684FF33',
            '&:hover': { bgcolor: '#2684FF44' },
          },
        },
      }}
    >
      <ToggleButton value="all">
        <Tooltip title="All media">
          <CollectionsIcon fontSize="small" />
        </Tooltip>
      </ToggleButton>
      <ToggleButton value="videos">
        <Tooltip title="Videos only">
          <MovieIcon fontSize="small" />
        </Tooltip>
      </ToggleButton>
      <ToggleButton value="images">
        <Tooltip title="Images only">
          <ImageIcon fontSize="small" />
        </Tooltip>
      </ToggleButton>
    </ToggleButtonGroup>
  )
}

export default MediaTypeToggle
