import React from 'react'
import { Box, Typography } from '@mui/material'
import { colorFromName } from '../../common/utils'

/**
 * Renders a game's artwork for one slot, falling back to a solid colour block
 * with the game name when the art is missing — for custom games and for
 * SteamGridDB games where that slot was never available.
 *
 * Props:
 *   game   - game object ({ name, color, hero_url, banner_url, logo_url, icon_url })
 *   slot   - 'hero' | 'banner' | 'logo' | 'icon'   (default 'hero')
 *   sx     - extra sx for the wrapper
 *   showName - draw the name on the colour-block fallback (default true, except 'icon')
 *   radius  - border radius (default 0)
 */
const SLOT_URL = { hero: 'hero_url', banner: 'banner_url', logo: 'logo_url', icon: 'icon_url' }

const GameArt = ({ game, slot = 'hero', sx = {}, showName, radius = 0, onLoad }) => {
  const [broken, setBroken] = React.useState(false)
  React.useEffect(() => setBroken(false), [game?.[SLOT_URL[slot]]])

  if (!game) return null
  const url = game[SLOT_URL[slot]]
  const color = game.color || colorFromName(game.name)
  const withName = showName ?? slot !== 'icon'

  if (url && !broken) {
    return (
      <Box
        component="img"
        src={url}
        alt={game.name || ''}
        onError={() => setBroken(true)}
        onLoad={onLoad}
        sx={{
          display: 'block',
          width: '100%',
          height: '100%',
          objectFit: slot === 'logo' || slot === 'icon' ? 'contain' : 'cover',
          borderRadius: radius,
          ...sx,
        }}
      />
    )
  }

  // Colour-block fallback
  const initials = (game.name || '?')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()

  return (
    <Box
      sx={{
        width: '100%',
        height: '100%',
        borderRadius: radius,
        background: `linear-gradient(135deg, ${color} 0%, ${color}CC 60%, ${color}99 100%)`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        ...sx,
      }}
    >
      {withName ? (
        <Typography
          noWrap
          sx={{
            px: 2,
            fontWeight: 800,
            letterSpacing: '-0.01em',
            color: 'rgba(255,255,255,0.95)',
            textShadow: '0 2px 12px rgba(0,0,0,0.35)',
            fontSize: slot === 'hero' || slot === 'banner' ? { xs: 22, sm: 34 } : 16,
            fontFamily: '"Montserrat",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
          }}
        >
          {game.name}
        </Typography>
      ) : (
        <Typography sx={{ fontWeight: 800, color: 'rgba(255,255,255,0.95)', fontSize: 13 }}>
          {initials}
        </Typography>
      )}
    </Box>
  )
}

export default GameArt
