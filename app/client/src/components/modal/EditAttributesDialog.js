import React from 'react'
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material'
import { AttributeService, GameService, ImageService } from '../../services'
import { dialogPaperSx } from '../../common/modalStyles'
import AttributesEditor from './AttributesEditor'

// Mounted only while the card's attribute dialog is open.
const EditAttributesDialog = ({ mediaType, id, onClose, onSaved }) => {
  const [loaded, setLoaded] = React.useState(null)
  const [changes, setChanges] = React.useState({})
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState('')

  React.useEffect(() => {
    let cancelled = false
    const gameRequest = mediaType === 'video' ? GameService.getVideoGame(id) : ImageService.getGame(id)
    Promise.all([gameRequest, AttributeService.getMediaAttributes(mediaType, id)])
      .then(([game, values]) => {
        const gameKey = (mediaType === 'video' ? game.data : game.data?.game)?.key
        if (!cancelled) setLoaded({ gameKey, values: values.data })
      })
      .catch(() => { if (!cancelled) setError('Could not load attributes.') })
    return () => { cancelled = true }
  }, [mediaType, id])

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      await AttributeService.setMediaAttributes(mediaType, id, changes)
      onSaved?.()
      onClose()
    } catch (err) {
      setError(typeof err.response?.data === 'string' ? err.response.data : 'Could not save attributes.')
      setSaving(false)
    }
  }

  return (
    <Dialog open onClose={saving ? undefined : onClose} fullWidth maxWidth="xs" PaperProps={{ sx: dialogPaperSx }}>
      <DialogTitle>Edit attributes</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {loaded && (
          <AttributesEditor
            gameKey={loaded.gameKey}
            values={{ ...loaded.values, ...changes }}
            onChange={(key, value) => setChanges((previous) => ({ ...previous, [key]: value }))}
            disabled={saving}
          />
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button onClick={save} disabled={saving || !Object.keys(changes).length} variant="contained">
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default EditAttributesDialog
