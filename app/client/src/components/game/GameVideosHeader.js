import React from 'react'
import { Box, Typography } from '@mui/material'
import ImageIcon from '@mui/icons-material/Image'
import GameArt from './GameArt'

const GameVideosHeader = ({ game, height = 200, editMode, onEditAssets }) => {
  const hasBanner = Boolean(game?.banner_url || game?.hero_url)

  return (
    <Box
      sx={{
        position: 'relative',
        width: '100%',
        height,
        overflow: 'hidden',
        mb: 2,
      }}
    >
      {/* Background: banner art, or the colour block via GameArt */}
      <Box sx={{ position: 'absolute', inset: 0 }}>
        <GameArt
          game={game}
          slot={game?.banner_url ? 'banner' : 'hero'}
          showName={!hasBanner}
          sx={{ opacity: hasBanner ? 0.7 : 1 }}
        />
      </Box>
      <Box
        sx={{
          position: 'relative',
          height: '100%',
          display: 'flex',
          justifyContent: { xs: 'center', sm: 'flex-start' },
          alignItems: 'center',
          px: 3,
        }}
      >
        {game?.logo_url ? (
          <Box
            component="img"
            src={game.logo_url}
            sx={{
              maxHeight: 80,
              maxWidth: 300,
              objectFit: 'contain',
            }}
          />
        ) : hasBanner ? (
          <Typography
            sx={{
              fontWeight: 800,
              fontSize: { xs: 28, sm: 44 },
              color: 'white',
              letterSpacing: '-0.02em',
              textShadow: '0 2px 16px rgba(0,0,0,0.5)',
              fontFamily: '"Montserrat",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
            }}
          >
            {game?.name}
          </Typography>
        ) : null}
      </Box>
      {editMode && game && (
        <Box
          onClick={onEditAssets}
          sx={{
            position: 'absolute',
            inset: 0,
            bgcolor: '#00000080',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 1,
            cursor: 'pointer',
            transition: 'background-color 0.2s',
            '&:hover': { bgcolor: '#000000A6' },
          }}
        >
          <ImageIcon sx={{ color: 'white', fontSize: 52, pointerEvents: 'none' }} />
        </Box>
      )}
    </Box>
  )
}

export default GameVideosHeader
