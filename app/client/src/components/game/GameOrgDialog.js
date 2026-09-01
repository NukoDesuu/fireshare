import React from 'react'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  Autocomplete,
  TextField,
  Chip,
} from '@mui/material'
import { GameService } from '../../services'
import { dialogPaperSx, dialogTitleSx, labelSx, inputSx } from '../../common/modalStyles'

/**
 * Assign a game to a franchise series (single) and any number of collections.
 * Both support create-on-type.
 *
 * Props: open, game, onClose(), onSaved(updatedGame), alertHandler
 */
const GameOrgDialog = ({ open, game, onClose, onSaved, alertHandler }) => {
  const [allSeries, setAllSeries] = React.useState([])
  const [allCollections, setAllCollections] = React.useState([])
  const [series, setSeries] = React.useState(null)
  const [collections, setCollections] = React.useState([])
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    if (!open || !game) return
    setSeries(game.series || null)
    setCollections(game.collections || [])
    GameService.getSeries().then((r) => setAllSeries(r.data || [])).catch(() => {})
    GameService.getCollections().then((r) => setAllCollections(r.data || [])).catch(() => {})
  }, [open, game])

  const handleSave = async () => {
    setBusy(true)
    try {
      // series
      let seriesId = series?.id ?? null
      if (series && !series.id) {
        const created = (await GameService.createSeries({ name: series.name })).data
        seriesId = created.id
      }
      let saved = (await GameService.setGameSeries(game.key, seriesId)).data

      // collections
      const colIds = []
      for (const c of collections) {
        if (c.id) colIds.push(c.id)
        else {
          const created = (await GameService.createCollection({ name: c.name })).data
          colIds.push(created.id)
        }
      }
      saved = (await GameService.setGameCollections(game.key, colIds)).data

      alertHandler?.({ open: true, type: 'success', message: 'Groups updated.' })
      onSaved?.(saved)
      onClose?.()
    } catch (err) {
      alertHandler?.({ open: true, type: 'error', message: err.response?.data || 'Failed to save.' })
    }
    setBusy(false)
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth PaperProps={{ sx: dialogPaperSx }}>
      <DialogTitle sx={dialogTitleSx}>Groups — {game?.name}</DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, pt: '20px !important' }}>
        <Box>
          <Typography sx={labelSx}>Series (franchise)</Typography>
          <Autocomplete
            freeSolo
            size="small"
            options={allSeries}
            getOptionLabel={(o) => (typeof o === 'string' ? o : o.name)}
            value={series}
            onChange={(_, v) => setSeries(v ? (typeof v === 'string' ? { name: v.trim() } : v) : null)}
            renderInput={(params) => (
              <TextField {...params} sx={inputSx} placeholder="e.g. Battlefield" />
            )}
          />
        </Box>

        <Box>
          <Typography sx={labelSx}>Collections</Typography>
          <Autocomplete
            multiple
            freeSolo
            size="small"
            options={allCollections.filter((c) => !collections.find((x) => x.id === c.id))}
            getOptionLabel={(o) => (typeof o === 'string' ? o : o.name)}
            value={collections}
            onChange={(_, vals) => {
              const seen = new Set()
              setCollections(
                vals
                  .map((v) => (typeof v === 'string' ? { name: v.trim() } : v))
                  .filter((c) => {
                    const k = (c.name || '').toLowerCase()
                    if (!k || seen.has(k)) return false
                    seen.add(k)
                    return true
                  }),
              )
            }}
            renderTags={(vals, getTagProps) =>
              vals.map((c, idx) => (
                <Chip
                  {...getTagProps({ index: idx })}
                  key={c.id ?? `new-${idx}`}
                  label={c.name}
                  size="small"
                  sx={{ bgcolor: '#FFFFFF14', color: 'white' }}
                />
              ))
            }
            renderInput={(params) => (
              <TextField {...params} sx={inputSx} placeholder="e.g. Competitive, Reviewing" />
            )}
          />
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} sx={{ color: 'white' }}>
          Cancel
        </Button>
        <Button
          onClick={handleSave}
          variant="contained"
          disabled={busy}
          sx={{ bgcolor: '#3399FF', '&:hover': { bgcolor: '#1976D2' } }}
        >
          Save
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default GameOrgDialog
