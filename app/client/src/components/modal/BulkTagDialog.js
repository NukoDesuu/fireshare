import React from 'react'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Autocomplete,
  TextField,
} from '@mui/material'
import { TagService } from '../../services'
import TagChip from '../ui/TagChip'
import { dialogPaperSx, dialogTitleSx, inputSx } from '../../common/modalStyles'

/**
 * Assign one or more tags to a set of selected media items.
 *
 * Props:
 *   open       - dialog open
 *   count      - how many items are selected (for the title)
 *   noun       - "clip" | "image" (pluralised in the title/button)
 *   onClose()  - close without applying
 *   onApply(tags) - called with the resolved tag objects (each has an id after
 *                   creating any new ones) so the caller can bulk-assign + refresh
 */
const BulkTagDialog = ({ open, count = 0, noun = 'item', onClose, onApply }) => {
  const [allTags, setAllTags] = React.useState([])
  const [selected, setSelected] = React.useState([])
  const [input, setInput] = React.useState('')
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    setSelected([])
    setInput('')
    TagService.getTags()
      .then((res) => setAllTags(res.data || []))
      .catch(() => setAllTags([]))
  }, [open])

  const apply = async () => {
    if (selected.length === 0) return
    setBusy(true)
    try {
      const resolved = []
      for (const t of selected) {
        if (t.id) {
          resolved.push(t)
        } else {
          const res = await TagService.createTag({ name: t.name })
          resolved.push(res.data)
        }
      }
      await onApply?.(resolved)
      onClose?.()
    } finally {
      setBusy(false)
    }
  }

  const plural = count !== 1 ? 's' : ''

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth PaperProps={{ sx: dialogPaperSx }}>
      <DialogTitle sx={dialogTitleSx}>
        Tag {count} {noun.charAt(0).toUpperCase() + noun.slice(1)}
        {plural}
      </DialogTitle>
      <DialogContent sx={{ pt: 3 }}>
        <Autocomplete
          multiple
          freeSolo
          componentsProps={{ root: { sx: { '& .MuiAutocomplete-tag': { my: 0.25 } } } }}
          sx={{ ...inputSx, '& .MuiOutlinedInput-root': { ...inputSx['& .MuiOutlinedInput-root'], gap: 0.5 } }}
          options={allTags.filter((t) => !selected.find((s) => s.id === t.id))}
          getOptionLabel={(o) => (typeof o === 'string' ? o : o.name)}
          value={selected}
          inputValue={input}
          onInputChange={(_, v) => setInput(v)}
          onChange={(_, values) => {
            const seen = new Set()
            setSelected(
              values
                .map((v) => (typeof v === 'string' ? { name: v.trim().replace(/\s+/g, '_').slice(0, 12) } : v))
                .filter((t) => {
                  const key = (t.name || '').toLowerCase()
                  if (!key || seen.has(key)) return false
                  seen.add(key)
                  return true
                }),
            )
            setInput('')
          }}
          renderTags={(value, getTagProps) =>
            value.map((tag, idx) => {
              const { key, onDelete, ...rest } = getTagProps({ index: idx })
              return (
                <TagChip
                  key={tag.id ?? `new-${idx}`}
                  name={tag.name}
                  color={tag.color}
                  size="small"
                  onDelete={onDelete}
                  {...rest}
                />
              )
            })
          }
          renderInput={(params) => (
            <TextField
              {...params}
              placeholder={selected.length === 0 ? 'Select or create tags…' : ''}
              inputProps={{ ...params.inputProps, maxLength: 12 }}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ',') && input.trim()) {
                  e.preventDefault()
                  const parts = input
                    .split(',')
                    .map((s) => s.trim().replace(/\s+/g, '_').slice(0, 12))
                    .filter(Boolean)
                  setInput('')
                  setSelected((prev) => {
                    const merged = [...prev]
                    parts.forEach((p) => {
                      if (!merged.find((t) => (t.name || '').toLowerCase() === p.toLowerCase())) {
                        merged.push(allTags.find((t) => t.name.toLowerCase() === p.toLowerCase()) || { name: p })
                      }
                    })
                    return merged
                  })
                }
              }}
            />
          )}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} sx={{ borderRadius: '8px', color: 'white' }}>
          Cancel
        </Button>
        <Button
          onClick={apply}
          variant="contained"
          disabled={selected.length === 0 || busy}
          sx={{ borderRadius: '8px', bgcolor: '#3399FF', '&:hover': { bgcolor: '#1976D2' } }}
        >
          Tag
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default BulkTagDialog
