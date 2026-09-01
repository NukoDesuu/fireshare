import React from 'react'
import { Dialog, DialogTitle, DialogContent, DialogActions, Button } from '@mui/material'
import { GameService } from '../../services'
import { dialogPaperSx, dialogTitleSx } from '../../common/modalStyles'
import { colorFromName } from '../../common/utils'
import CustomGameFields, { DEFAULT_GAME_COLOR } from './CustomGameFields'

/**
 * Create a new custom game, or edit an existing custom game's name / colour /
 * hero image. `game` null => create mode.
 */
const CustomGameDialog = ({ open, game, seedName = '', onClose, onSaved, alertHandler }) => {
  const editing = Boolean(game)
  const [name, setName] = React.useState('')
  const [color, setColor] = React.useState(DEFAULT_GAME_COLOR)
  const [file, setFile] = React.useState(null)
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    setName(game?.name || seedName || '')
    setColor(game?.color || (seedName ? colorFromName(seedName) : DEFAULT_GAME_COLOR))
    setFile(null)
  }, [open, game])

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

  return (
    <Dialog open={open} onClose={onClose} PaperProps={{ sx: dialogPaperSx }} maxWidth="xs" fullWidth>
      <DialogTitle sx={dialogTitleSx}>{editing ? 'Edit Custom Game' : 'New Custom Game'}</DialogTitle>
      <DialogContent sx={{ pt: '20px !important' }}>
        <CustomGameFields
          name={name}
          color={color}
          file={file}
          onName={setName}
          onColor={setColor}
          onFile={setFile}
          existingHeroUrl={editing ? game?.hero_url : null}
        />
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
