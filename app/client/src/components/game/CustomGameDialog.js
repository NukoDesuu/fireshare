import React from 'react'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  TextField,
  Popover,
} from '@mui/material'
import UploadIcon from '@mui/icons-material/Upload'
import { SketchPicker } from 'react-color'
import { GameService } from '../../services'
import { dialogPaperSx, dialogTitleSx, labelSx, inputSx } from '../../common/modalStyles'
import { colorFromName } from '../../common/utils'
import GameArt from './GameArt'

const DEFAULT_COLOR = '#3067a6'

/**
 * Create a new custom game, or edit an existing custom game's name / colour /
 * hero image. `game` null => create mode.
 */
const CustomGameDialog = ({ open, game, seedName = '', onClose, onSaved, alertHandler }) => {
  const editing = Boolean(game)
  const [name, setName] = React.useState('')
  const [color, setColor] = React.useState(DEFAULT_COLOR)
  const [colorAnchor, setColorAnchor] = React.useState(null)
  const [file, setFile] = React.useState(null)
  const [preview, setPreview] = React.useState(null)
  const [busy, setBusy] = React.useState(false)
  const fileInputRef = React.useRef(null)

  React.useEffect(() => {
    if (!open) return
    setName(game?.name || seedName || '')
    setColor(game?.color || (seedName ? colorFromName(seedName) : DEFAULT_COLOR))
    setFile(null)
    setPreview(null)
    setColorAnchor(null)
  }, [open, game])

  const handlePickFile = (e) => {
    const f = e.target.files?.[0]
    if (!f) return
    setFile(f)
    setPreview(URL.createObjectURL(f))
  }

  const handleSave = async () => {
    if (!name.trim()) return
    setBusy(true)
    try {
      let saved
      if (editing) {
        saved = (await GameService.updateGame(game.key, { name: name.trim(), color })).data
      } else {
        saved = (await GameService.createCustomGame({ name: name.trim(), color })).data
      }
      if (file) {
        saved = (await GameService.uploadCustomAsset(saved.key, 'hero', file)).data
      }
      alertHandler?.({ open: true, type: 'success', message: editing ? 'Game updated.' : `Created "${saved.name}"` })
      onSaved?.(saved)
      onClose?.()
    } catch (err) {
      alertHandler?.({ open: true, type: 'error', message: err.response?.data || 'Failed to save game.' })
    }
    setBusy(false)
  }

  const previewGame = { name: name || 'Game', color, hero_url: preview || (editing ? game?.hero_url : null) }

  return (
    <Dialog open={open} onClose={onClose} PaperProps={{ sx: dialogPaperSx }} maxWidth="xs" fullWidth>
      <DialogTitle sx={dialogTitleSx}>{editing ? 'Edit Custom Game' : 'New Custom Game'}</DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, pt: '20px !important' }}>
        {/* Live preview */}
        <Box sx={{ height: 120, borderRadius: '10px', overflow: 'hidden' }}>
          <GameArt game={previewGame} slot="hero" radius="10px" />
        </Box>

        <Box>
          <Typography sx={labelSx}>Name</Typography>
          <TextField
            autoFocus
            fullWidth
            size="small"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSave()}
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
              bgcolor: color,
              cursor: 'pointer',
              border: '2px solid rgba(255,255,255,0.3)',
            }}
          />
          <Button
            size="small"
            onClick={() => setColor(colorFromName(name))}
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
            color={color}
            disableAlpha
            onChangeComplete={(c) => setColor(c.hex)}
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
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={handlePickFile}
          />
          <Button
            variant="outlined"
            startIcon={<UploadIcon />}
            onClick={() => fileInputRef.current?.click()}
            sx={{ color: 'white', borderColor: '#FFFFFF26', textTransform: 'none' }}
          >
            {file ? file.name : 'Choose image'}
          </Button>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} sx={{ color: '#FFFFFF80' }}>
          Cancel
        </Button>
        <Button
          onClick={handleSave}
          variant="contained"
          disabled={!name.trim() || busy}
          sx={{ bgcolor: '#3399FF', '&:hover': { bgcolor: '#1976D2' }, px: 3 }}
        >
          {editing ? 'Save' : 'Create'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default CustomGameDialog
