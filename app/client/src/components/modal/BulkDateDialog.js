import React from 'react'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
} from '@mui/material'
import DateField from './DateField'
import { dialogPaperSx, dialogTitleSx, labelSx } from '../../common/modalStyles'

/**
 * Set one date on a batch of selected media items. Emits a naive local ISO
 * string (no Z/offset) — matching how EditImageModal / UpdateDetailsModal
 * store recorded_at / created_at so the server keeps the time as entered.
 *
 * Props:
 *   open, count, noun ("image" | "clip"), onClose(), onApply(isoOrNull)
 */
const BulkDateDialog = ({ open, count = 0, noun = 'item', onClose, onApply }) => {
  const [date, setDate] = React.useState(null)
  const [time, setTime] = React.useState('')
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    setDate(null)
    setTime('')
  }, [open])

  const toISO = () => {
    if (!date) return null
    const d = new Date(date)
    if (time) {
      const [h, m] = time.split(':')
      d.setHours(+h, +m, 0, 0)
    } else {
      d.setHours(0, 0, 0, 0)
    }
    const p = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:00`
  }

  const apply = async () => {
    const iso = toISO()
    if (!iso) return
    setBusy(true)
    try {
      await onApply?.(iso)
      onClose?.()
    } finally {
      setBusy(false)
    }
  }

  const plural = count !== 1 ? 's' : ''

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth PaperProps={{ sx: dialogPaperSx }}>
      <DialogTitle sx={dialogTitleSx}>
        Set Date on {count} {noun.charAt(0).toUpperCase() + noun.slice(1)}
        {plural}
      </DialogTitle>
      <DialogContent sx={{ pt: '20px !important' }}>
        <Typography sx={labelSx}>
          {noun === 'clip' ? 'Recorded' : 'Captured'} date &amp; time
        </Typography>
        <DateField
          selectedDate={date}
          selectedTime={time}
          onDateChange={setDate}
          onTimeChange={setTime}
        />
        <Typography sx={{ mt: 1.5, fontSize: 12, color: '#FFFFFF66' }}>
          Applies the same date to every selected {noun}. Time defaults to 00:00 if left blank.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} sx={{ borderRadius: '8px', color: 'white' }}>
          Cancel
        </Button>
        <Button
          onClick={apply}
          variant="contained"
          disabled={!date || busy}
          sx={{ borderRadius: '8px', bgcolor: '#3399FF', '&:hover': { bgcolor: '#1976D2' } }}
        >
          Set Date
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default BulkDateDialog
