import React from 'react'
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, Typography, Box } from '@mui/material'
import { AttributeService } from '../../services'
import { dialogPaperSx, dialogTitleSx } from '../../common/modalStyles'
import AttributesEditor from './AttributesEditor'

/**
 * Set attribute values on a batch of selected videos/images at once.
 *
 * Since attribute fields are keyed by game, the caller passes `gameKey` when
 * the selection shares one game (or the user is on a single-game page like
 * GameVideos) — without it, only always-available (parentless) fields show.
 *
 * Props: open, mediaType ('video'|'image'), ids, count, gameKey, onClose(), onApplied()
 */
const BulkAttributeDialog = ({ open, mediaType, ids = [], count, gameKey, onClose, onApplied, alertHandler }) => {
  const [pending, setPending] = React.useState({})
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    if (open) setPending({})
  }, [open])

  const handleChange = (fieldKey, value) => {
    setPending((prev) => ({ ...prev, [fieldKey]: value }))
  }

  const handleApply = async () => {
    if (Object.keys(pending).length === 0) {
      onClose?.()
      return
    }
    setBusy(true)
    try {
      const res = await AttributeService.bulkSetAttributes(mediaType, ids, pending)
      const { updated, skipped } = res.data
      alertHandler?.({
        open: true,
        type: skipped?.length ? 'warning' : 'success',
        message: skipped?.length
          ? `Updated ${updated}, skipped ${skipped.length} (missing a required field first).`
          : `Updated ${updated} item${updated !== 1 ? 's' : ''}.`,
      })
      onApplied?.()
      onClose?.()
    } catch (err) {
      alertHandler?.({ open: true, type: 'error', message: err.response?.data || 'Failed to set attributes.' })
    }
    setBusy(false)
  }

  const nounPlural = mediaType === 'video' ? 'Clip' : 'Image'

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth PaperProps={{ sx: dialogPaperSx }}>
      <DialogTitle sx={dialogTitleSx}>
        Set Attributes on {count} {nounPlural}
        {count !== 1 ? 's' : ''}
      </DialogTitle>
      <DialogContent sx={{ pt: '20px !important' }}>
        {!gameKey && (
          <Typography sx={{ fontSize: 12, color: '#FFFFFF66', mb: 2 }}>
            Selection has no common game, so only fields that don't depend on a game are shown.
          </Typography>
        )}
        <AttributesEditor gameKey={gameKey} values={pending} onChange={handleChange} />
        {Object.keys(pending).length > 0 && (
          <Box sx={{ mt: 2, p: 1.5, borderRadius: '8px', bgcolor: '#FFFFFF0A' }}>
            <Typography sx={{ fontSize: 12, color: '#FFFFFF88' }}>
              Only the fields you touch above are applied — leaving one blank does not clear it.
            </Typography>
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} sx={{ color: 'white' }}>
          Cancel
        </Button>
        <Button
          onClick={handleApply}
          variant="contained"
          disabled={busy || Object.keys(pending).length === 0}
          sx={{ bgcolor: '#3399FF', '&:hover': { bgcolor: '#1976D2' } }}
        >
          Apply
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default BulkAttributeDialog
