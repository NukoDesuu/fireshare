import React from 'react'
import ReactDOM from 'react-dom'
import {
  Box,
  Typography,
  IconButton,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  Select as MuiSelect,
  FormControlLabel,
  Checkbox,
  Chip,
  CircularProgress,
  Collapse,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import EditIcon from '@mui/icons-material/Edit'
import DeleteIcon from '@mui/icons-material/Delete'
import TextFieldsIcon from '@mui/icons-material/TextFields'
import TagIcon from '@mui/icons-material/Sell'
import NumbersIcon from '@mui/icons-material/Numbers'
import StarIcon from '@mui/icons-material/Star'
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import GridViewIcon from '@mui/icons-material/GridView'
import { AttributeService } from '../services'
import GameAttributeSettings from '../components/game/GameAttributeSettings'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import VideoCards from '../components/cards/VideoCards'
import ImageCards from '../components/cards/ImageCards'
import { labelSx, inputSx, dialogPaperSx, dialogTitleSx } from '../common/modalStyles'

const TYPE_META = {
  text: { label: 'Text', icon: <TextFieldsIcon fontSize="small" />, color: '#8899aa' },
  number: { label: 'Number', icon: <NumbersIcon fontSize="small" />, color: '#3399FF' },
  enum: { label: 'Choice', icon: <TagIcon fontSize="small" />, color: '#2ecc71' },
  rating: { label: 'Rating', icon: <StarIcon fontSize="small" />, color: '#f5a623' },
}

const emptyForm = { key: '', label: '', type: 'text', parent_key: '', rating_max: 5, multi: true, icon: '' }

// ── Browse-by-value section for one field ──────────────────────────────────

const FieldBrowse = ({ fieldKey, authenticated }) => {
  const [data, setData] = React.useState(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState(false)

  React.useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(false)
    AttributeService.browseField(fieldKey, { mediaType: 'all', perGroup: 24 })
      .then((res) => {
        if (!cancelled) setData(res.data || null)
      })
      .catch(() => {
        if (!cancelled) setError(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [fieldKey])

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
        <CircularProgress size={26} sx={{ color: '#FFFFFF44' }} />
      </Box>
    )
  }
  if (error) {
    return (
      <Typography sx={{ color: '#FF6B6B', fontSize: 13, py: 2 }}>Failed to load groups.</Typography>
    )
  }
  const groups = data?.groups || []
  if (groups.length === 0) {
    return (
      <Typography sx={{ color: '#FFFFFF55', fontSize: 13, py: 2 }}>
        No clips have a value for this field yet.
      </Typography>
    )
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, pt: 1 }}>
      {groups.map((g) => {
        const videos = (g.items || []).filter((i) => i.media_type === 'video')
        const images = (g.items || []).filter((i) => i.media_type === 'image')
        return (
          <Box key={g.key}>
            <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, mb: 1 }}>
              <Typography sx={{ fontWeight: 800, fontSize: 15, color: 'white' }}>{g.label}</Typography>
              <Typography sx={{ fontSize: 12, color: '#FFFFFF66' }}>
                ({g.count})
                {g.count > (g.items || []).length ? ` · showing ${(g.items || []).length}` : ''}
              </Typography>
            </Box>
            {videos.length > 0 && (
              <VideoCards videos={videos} authenticated={authenticated} size={220} feedView />
            )}
            {images.length > 0 && (
              <Box sx={{ mt: videos.length > 0 ? 2 : 0 }}>
                <ImageCards images={images} authenticated={authenticated} size={220} feedView />
              </Box>
            )}
          </Box>
        )
      })}
    </Box>
  )
}

const Attributes = ({ authenticated, searchText }) => {
  const [fields, setFields] = React.useState([])
  const [loading, setLoading] = React.useState(true)
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [editingField, setEditingField] = React.useState(null)
  const [form, setForm] = React.useState(emptyForm)
  const [deleteTarget, setDeleteTarget] = React.useState(null)
  const [toolbarTarget, setToolbarTarget] = React.useState(null)
  const [browseKey, setBrowseKey] = React.useState(null)
  const [reordering, setReordering] = React.useState(false)

  const load = React.useCallback(() => {
    AttributeService.getOverview()
      .then((res) => {
        setFields(res.data || [])
        setLoading(false)
      })
      .catch((err) => {
        console.error('Error loading attributes:', err)
        setLoading(false)
      })
  }, [])

  React.useEffect(() => {
    load()
  }, [load])

  React.useEffect(() => {
    setToolbarTarget(document.getElementById('navbar-toolbar-extra'))
  }, [])

  const filteredFields = React.useMemo(() => {
    if (!searchText) return fields
    const q = searchText.toLowerCase()
    return fields.filter((f) => f.label.toLowerCase().includes(q) || f.key.includes(q))
  }, [fields, searchText])

  const openCreate = () => {
    setEditingField(null)
    setForm(emptyForm)
    setDialogOpen(true)
  }

  const openEdit = (field) => {
    setEditingField(field)
    setForm({
      key: field.key,
      label: field.label,
      type: field.type,
      parent_key: field.parent_key || '',
      rating_max: field.rating_max || 5,
      multi: field.multi,
      icon: field.icon || '',
    })
    setDialogOpen(true)
  }

  const handleSave = async () => {
    if (!form.label.trim()) return
    try {
      if (editingField) {
        await AttributeService.updateField(editingField.key, {
          label: form.label.trim(),
          parent_key: form.parent_key || null,
          rating_max: form.type === 'rating' ? form.rating_max : undefined,
          multi: form.multi,
          icon: form.icon.trim(),
        })
      } else {
        await AttributeService.createField({
          label: form.label.trim(),
          type: form.type,
          parent_key: form.parent_key || null,
          rating_max: form.type === 'rating' ? form.rating_max : undefined,
          multi: form.multi,
          icon: form.icon.trim(),
        })
      }
      setDialogOpen(false)
      load()
    } catch (err) {
      console.error('Error saving field:', err)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await AttributeService.deleteField(deleteTarget.key)
      setDeleteTarget(null)
      load()
    } catch (err) {
      console.error('Error deleting field:', err)
    }
  }

  // Move a field up/down and persist the new order. Reorder works on the full
  // list (not the search-filtered view) so positions stay meaningful.
  const move = async (key, dir) => {
    const idx = fields.findIndex((f) => f.key === key)
    if (idx < 0) return
    const swap = idx + dir
    if (swap < 0 || swap >= fields.length) return
    const next = fields.slice()
    ;[next[idx], next[swap]] = [next[swap], next[idx]]
    setFields(next)
    setReordering(true)
    try {
      await AttributeService.reorderFields(next.map((f) => f.key))
    } catch (err) {
      console.error('Error reordering:', err)
      load()
    } finally {
      setReordering(false)
    }
  }

  const parentOptions = fields.filter((f) => f.key !== editingField?.key)
  const canReorder = !searchText

  if (loading) return <LoadingSpinner />

  return (
    <>
      {toolbarTarget &&
        authenticated &&
        ReactDOM.createPortal(
          <Button
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={openCreate}
            sx={{
              height: 38,
              color: 'white',
              borderRadius: '8px',
              bgcolor: '#3399FF',
              '&:hover': { bgcolor: '#1976D2' },
            }}
          >
            New Field
          </Button>,
          toolbarTarget,
        )}

      <Box sx={{ p: 3 }}>
        {authenticated && <GameAttributeSettings fields={fields} onChange={load} />}
        {filteredFields.length === 0 ? (
          <Box sx={{ textAlign: 'center', mt: 10 }}>
            <Typography sx={{ color: '#FFFFFF44', fontSize: 16 }}>
              {searchText ? 'No fields match your search.' : 'No attribute fields yet. Create one to get started.'}
            </Typography>
          </Box>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            {filteredFields.map((f) => {
              const meta = TYPE_META[f.type] || TYPE_META.text
              const fullIdx = fields.findIndex((x) => x.key === f.key)
              const isBrowsing = browseKey === f.key
              return (
                <Box
                  key={f.key}
                  sx={{
                    border: '1px solid #FFFFFF14',
                    borderRadius: '10px',
                    bgcolor: '#00000030',
                    p: 2,
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    {authenticated && canReorder && (
                      <Box sx={{ display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
                        <IconButton
                          size="small"
                          disabled={fullIdx <= 0 || reordering}
                          onClick={() => move(f.key, -1)}
                          sx={{ color: '#FFFFFF66', p: 0.25, '&:hover': { color: 'white' } }}
                        >
                          <KeyboardArrowUpIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                          size="small"
                          disabled={fullIdx >= fields.length - 1 || reordering}
                          onClick={() => move(f.key, 1)}
                          sx={{ color: '#FFFFFF66', p: 0.25, '&:hover': { color: 'white' } }}
                        >
                          <KeyboardArrowDownIcon fontSize="small" />
                        </IconButton>
                      </Box>
                    )}
                    <Box
                      sx={{
                        width: 34,
                        height: 34,
                        borderRadius: '8px',
                        bgcolor: `${meta.color}22`,
                        color: meta.color,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        fontSize: 18,
                      }}
                    >
                      {f.icon || meta.icon}
                    </Box>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Typography sx={{ fontWeight: 700, fontSize: 15, color: 'white' }}>{f.label}</Typography>
                        <Typography sx={{ fontSize: 12, color: '#FFFFFF55', fontFamily: 'monospace' }}>
                          {f.key}
                        </Typography>
                      </Box>
                      <Typography sx={{ fontSize: 12, color: '#FFFFFF77' }}>
                        {meta.label}
                        {f.type === 'enum' && ` · ${f.multi ? 'multi-select' : 'single-select'}`}
                        {f.type === 'rating' && ` · out of ${f.rating_max}`}
                        {f.parent_key && ` · depends on ${f.parent_key === 'game' ? 'Game' : f.parent_key}`}
                        {!f.parent_key && ' · always available'}
                        {' · '}
                        {f.value_count} value{f.value_count !== 1 ? 's' : ''} set
                      </Typography>
                    </Box>
                    <Button
                      size="small"
                      startIcon={isBrowsing ? <ExpandMoreIcon /> : <GridViewIcon />}
                      onClick={() => setBrowseKey(isBrowsing ? null : f.key)}
                      sx={{
                        flexShrink: 0,
                        color: isBrowsing ? '#3399FF' : '#FFFFFF99',
                        textTransform: 'none',
                        '&:hover': { bgcolor: '#FFFFFF0D' },
                      }}
                    >
                      {isBrowsing ? 'Hide' : 'Browse'}
                    </Button>
                    {authenticated && (
                      <Box sx={{ display: 'flex', gap: 0.5, flexShrink: 0 }}>
                        <IconButton size="small" onClick={() => openEdit(f)} sx={{ color: '#FFFFFF88' }}>
                          <EditIcon fontSize="small" />
                        </IconButton>
                        <IconButton size="small" onClick={() => setDeleteTarget(f)} sx={{ color: '#FF6B6B' }}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Box>
                    )}
                  </Box>

                  {f.type === 'enum' && f.option_groups?.length > 0 && !isBrowsing && (
                    <Box sx={{ mt: 1.5, pl: 5.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
                      {f.option_groups.map((g) => (
                        <Box key={g.game} sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          <Typography
                            sx={{
                              fontSize: 11,
                              fontWeight: 700,
                              textTransform: 'uppercase',
                              letterSpacing: '0.06em',
                              color: '#FFFFFF55',
                              minWidth: 80,
                            }}
                          >
                            {g.game}
                          </Typography>
                          {g.values.map((v) => (
                            <Chip
                              key={v}
                              label={v}
                              size="small"
                              sx={{ bgcolor: '#FFFFFF0D', color: '#FFFFFFCC', height: 22, fontSize: 11 }}
                            />
                          ))}
                        </Box>
                      ))}
                    </Box>
                  )}

                  <Collapse in={isBrowsing} unmountOnExit mountOnEnter>
                    <Box sx={{ mt: 2, borderTop: '1px solid #FFFFFF14', pt: 1 }}>
                      {isBrowsing && <FieldBrowse fieldKey={f.key} authenticated={authenticated} />}
                    </Box>
                  </Collapse>
                </Box>
              )
            })}
          </Box>
        )}
      </Box>

      {/* Create / Edit dialog */}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} PaperProps={{ sx: dialogPaperSx }} maxWidth="xs" fullWidth>
        <DialogTitle sx={dialogTitleSx}>{editingField ? 'Edit Field' : 'New Attribute Field'}</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '20px !important' }}>
          <Box sx={{ display: 'flex', gap: 1.5 }}>
            <Box sx={{ width: 76, flexShrink: 0 }}>
              <Typography sx={labelSx}>Icon</Typography>
              <TextField
                fullWidth
                size="small"
                value={form.icon}
                onChange={(e) => setForm((f) => ({ ...f, icon: e.target.value }))}
                sx={{ ...inputSx, '& input': { textAlign: 'center', fontSize: 18 } }}
                placeholder="🎯"
                inputProps={{ maxLength: 8 }}
              />
            </Box>
            <Box sx={{ flex: 1 }}>
              <Typography sx={labelSx}>Label</Typography>
              <TextField
                autoFocus
                fullWidth
                size="small"
                value={form.label}
                onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                sx={inputSx}
                placeholder="e.g. Map, Players, Score, Platform"
              />
            </Box>
          </Box>

          {!editingField && (
            <Box>
              <Typography sx={labelSx}>Type</Typography>
              <MuiSelect
                fullWidth
                size="small"
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
                sx={{ color: 'white', bgcolor: '#FFFFFF0D', borderRadius: '8px' }}
              >
                <MenuItem value="text">Text</MenuItem>
                <MenuItem value="number">Number</MenuItem>
                <MenuItem value="enum">Choice (pick from a list)</MenuItem>
                <MenuItem value="rating">Rating</MenuItem>
              </MuiSelect>
            </Box>
          )}

          <Box>
            <Typography sx={labelSx}>Depends on</Typography>
            <MuiSelect
              fullWidth
              size="small"
              value={form.parent_key}
              onChange={(e) => setForm((f) => ({ ...f, parent_key: e.target.value }))}
              displayEmpty
              sx={{ color: 'white', bgcolor: '#FFFFFF0D', borderRadius: '8px' }}
            >
              <MenuItem value="">
                <em>Always available</em>
              </MenuItem>
              <MenuItem value="game">Game</MenuItem>
              {parentOptions.map((p) => (
                <MenuItem key={p.key} value={p.key}>
                  {p.label}
                </MenuItem>
              ))}
            </MuiSelect>
            <Typography sx={{ fontSize: 11, color: '#FFFFFF66', mt: 0.5 }}>
              {form.parent_key === 'game'
                ? 'Enable this field and manage its choices in Game attributes.'
                : form.parent_key
                  ? `Only settable once ${form.parent_key} has a value.`
                  : 'Can be set on any clip regardless of other fields.'}
            </Typography>
          </Box>

          {form.type === 'rating' && (
            <Box>
              <Typography sx={labelSx}>Max rating</Typography>
              <TextField
                type="number"
                size="small"
                value={form.rating_max}
                onChange={(e) => setForm((f) => ({ ...f, rating_max: Number(e.target.value) }))}
                sx={inputSx}
                inputProps={{ min: 2, max: 20 }}
              />
            </Box>
          )}

          {form.type === 'enum' && (
            <FormControlLabel
              control={
                <Checkbox
                  checked={form.multi}
                  onChange={(e) => setForm((f) => ({ ...f, multi: e.target.checked }))}
                  sx={{ color: '#FFFFFF66', '&.Mui-checked': { color: '#3399FF' } }}
                />
              }
              label={<Typography sx={{ fontSize: 13, color: '#FFFFFFCC' }}>Allow multiple values per clip</Typography>}
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)} sx={{ color: 'white' }}>
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            variant="contained"
            disabled={!form.label.trim()}
            sx={{ bgcolor: '#3399FF', '&:hover': { bgcolor: '#1976D2' } }}
          >
            {editingField ? 'Save' : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete confirm */}
      <Dialog open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} PaperProps={{ sx: dialogPaperSx }}>
        <DialogTitle sx={dialogTitleSx}>Delete "{deleteTarget?.label}"?</DialogTitle>
        <DialogContent>
          <Typography sx={{ color: '#FFFFFFB3', fontSize: 14 }}>
            This removes the field from every game and clears every value set on your media
            {deleteTarget?.value_count > 0 ? ` (${deleteTarget.value_count} currently set)` : ''}. This can't be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)} sx={{ color: 'white' }}>
            Cancel
          </Button>
          <Button onClick={handleDelete} variant="contained" color="error">
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}

export default Attributes
