import React from 'react'
import { Box, Typography, TextField, Button, Popover } from '@mui/material'
import UploadIcon from '@mui/icons-material/Upload'
import { SketchPicker } from 'react-color'
import { labelSx, inputSx } from '../../common/modalStyles'
import { colorFromName } from '../../common/utils'
import GameArt from './GameArt'

export const DEFAULT_GAME_COLOR = '#3067a6'

/**
 * The name / colour / optional-image form for a game's "custom look", plus a
 * live GameArt preview. Controlled — the parent owns the state and does the
 * saving (create custom game, or PUT an existing game + upload a custom asset).
 *
 * Props:
 *   name, color, file      - current values
 *   onName, onColor, onFile
 *   existingHeroUrl        - to show in the preview when no new file picked
 *   nameLabel              - default "Name"; e.g. "Name shown on the block"
 *   showPreview            - default true
 */
const CustomGameFields = ({
  name,
  color,
  file,
  onName,
  onColor,
  onFile,
  existingHeroUrl,
  nameLabel = 'Name',
  showPreview = true,
}) => {
  const [colorAnchor, setColorAnchor] = React.useState(null)
  const [previewUrl, setPreviewUrl] = React.useState(null)
  const fileInputRef = React.useRef(null)

  React.useEffect(() => {
    if (!file) {
      setPreviewUrl(null)
      return undefined
    }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const previewGame = {
    name: name || 'Game',
    color: color || DEFAULT_GAME_COLOR,
    hero_url: previewUrl || existingHeroUrl || null,
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {showPreview && (
        <Box sx={{ height: 120, borderRadius: '10px', overflow: 'hidden' }}>
          <GameArt game={previewGame} slot="hero" radius="10px" />
        </Box>
      )}

      <Box>
        <Typography sx={labelSx}>{nameLabel}</Typography>
        <TextField
          fullWidth
          size="small"
          value={name}
          onChange={(e) => onName(e.target.value)}
          sx={inputSx}
          inputProps={{ maxLength: 256 }}
        />
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <Typography sx={{ ...labelSx, mb: 0 }}>Colour</Typography>
        <Box
          onClick={(e) => setColorAnchor(e.currentTarget)}
          sx={{
            width: 36,
            height: 36,
            borderRadius: 1,
            bgcolor: color || DEFAULT_GAME_COLOR,
            cursor: 'pointer',
            border: '2px solid rgba(255,255,255,0.3)',
          }}
        />
        <Button
          size="small"
          onClick={() => onColor(colorFromName(name))}
          sx={{ color: '#FFFFFF88', textTransform: 'none' }}
        >
          From name
        </Button>
      </Box>
      <Popover
        open={Boolean(colorAnchor)}
        anchorEl={colorAnchor}
        onClose={() => setColorAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      >
        <SketchPicker
          color={color || DEFAULT_GAME_COLOR}
          disableAlpha
          onChangeComplete={(c) => onColor(c.hex)}
          styles={{
            default: {
              picker: { background: '#1e1e2e', boxShadow: '0 4px 20px rgba(0,0,0,0.5)' },
              label: { color: '#FFFFFFB3' },
              hash: { color: '#FFFFFFB3', background: '#2a2a3e' },
              input: { color: '#fff', background: '#2a2a3e', border: '1px solid #444', boxShadow: 'none' },
            },
          }}
        />
      </Popover>

      <Box>
        <Typography sx={labelSx}>Image (optional)</Typography>
        <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0] || null)} />
        <Button
          variant="outlined"
          startIcon={<UploadIcon />}
          onClick={() => fileInputRef.current?.click()}
          sx={{ color: 'white', borderColor: '#FFFFFF26', textTransform: 'none' }}
        >
          {file ? file.name : 'Choose image'}
        </Button>
        {file && (
          <Button size="small" onClick={() => onFile(null)} sx={{ color: '#FFFFFF66', ml: 1, textTransform: 'none' }}>
            Clear
          </Button>
        )}
      </Box>
    </Box>
  )
}

export default CustomGameFields
