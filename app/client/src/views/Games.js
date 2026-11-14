import React from 'react'
import ReactDOM from 'react-dom'
import { motion } from 'framer-motion'
import {
  Box,
  Grid,
  Typography,
  IconButton,
  Checkbox,
  Button,
  ButtonGroup,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControlLabel,
  useTheme,
  useMediaQuery,
} from '@mui/material'
import EditIcon from '@mui/icons-material/Edit'
import DeleteIcon from '@mui/icons-material/Delete'
import CheckIcon from '@mui/icons-material/Check'
import ImageIcon from '@mui/icons-material/Image'
import AddIcon from '@mui/icons-material/Add'
import GridViewIcon from '@mui/icons-material/GridView'
import ViewListIcon from '@mui/icons-material/ViewList'
import CategoryIcon from '@mui/icons-material/Category'
import { useNavigate } from 'react-router-dom'
import { GameService } from '../services'
import { dialogPaperSx, dialogTitleSx, helperTextSx, checkboxSx } from '../common/modalStyles'
import { recordAssetBust, applyAssetBusts } from '../services/GameService'
import { getGameAssetUrl, getSetting, setSetting } from '../common/utils'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import EditGameAssetsModal from '../components/modal/EditGameAssetsModal'
import CustomGameModal from '../components/modal/CustomGameModal'
import SnackbarAlert from '../components/alert/SnackbarAlert'
import GameArt from '../components/game/GameArt'
import CustomGameDialog from '../components/game/CustomGameDialog'
import GameOrgDialog from '../components/game/GameOrgDialog'
import { ToggleButton, ToggleButtonGroup, Tooltip } from '@mui/material'

const Games = ({ authenticated, searchText, isAdmin, can }) => {
  const [games, setGames] = React.useState([])
  const [loading, setLoading] = React.useState(true)
  const [editMode, setEditMode] = React.useState(false)
  const [selectedGames, setSelectedGames] = React.useState(new Set())
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false)
  const [deleteAssociatedVideos, setDeleteAssociatedVideos] = React.useState(false)
  const [toolbarTarget, setToolbarTarget] = React.useState(null)
  const [editingGame, setEditingGame] = React.useState(null)
  const [addingGame, setAddingGame] = React.useState(false)
  const [loadedHeroes, setLoadedHeroes] = React.useState(new Set())
  const handleCustomGameSaved = () => { setAddingGame(false); setEditingGame(null); loadGames() }
  const [customDialog, setCustomDialog] = React.useState({ open: false, game: null })
  const [orgDialog, setOrgDialog] = React.useState({ open: false, game: null })
  const [alert, setAlert] = React.useState({ open: false })
  const [viewMode, setViewMode] = React.useState(() => getSetting('games_view') || 'grid')
  const [groupBy, setGroupBy] = React.useState(() => getSetting('games_group_by') || 'none')
  const navigate = useNavigate()
  const theme = useTheme()
  const isMdDown = useMediaQuery(theme.breakpoints.down('md'))
  const canManageGames = Boolean(isAdmin) || (typeof can === 'function' && can('manage_games'))

  // Filter games based on search text
  const filteredGames = React.useMemo(() => {
    if (!searchText) return games
    return games.filter((game) => (game.name || '').toLowerCase().includes(searchText.toLowerCase()))
  }, [games, searchText])

  const loadGames = React.useCallback(() => {
    GameService.getGames()
      .then((res) => {
        setGames(applyAssetBusts(res.data))
        setLoading(false)
      })
      .catch((err) => {
        console.error('Error fetching games:', err)
        setLoading(false)
      })
  }, [])

  const changeView = (v) => {
    if (!v) return
    setViewMode(v)
    setSetting('games_view', v)
  }
  const changeGroupBy = (v) => {
    if (!v) return
    setGroupBy(v)
    setSetting('games_group_by', v)
  }

  // Group filtered games for rendering
  const gameGroups = React.useMemo(() => {
    const sorted = [...filteredGames].sort((a, b) =>
      (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }),
    )
    if (groupBy === 'none') return [{ key: '', label: null, games: sorted }]

    const buckets = new Map()
    const ungrouped = []
    for (const g of sorted) {
      if (groupBy === 'series') {
        if (g.series) {
          if (!buckets.has(g.series.id)) buckets.set(g.series.id, { key: g.series.id, label: g.series.name, games: [] })
          buckets.get(g.series.id).games.push(g)
        } else ungrouped.push(g)
      } else {
        // collection — a game can be in several
        const cols = g.collections || []
        if (cols.length === 0) ungrouped.push(g)
        for (const c of cols) {
          if (!buckets.has(c.id)) buckets.set(c.id, { key: c.id, label: c.name, games: [] })
          buckets.get(c.id).games.push(g)
        }
      }
    }
    const groups = [...buckets.values()].sort((a, b) => a.label.localeCompare(b.label))
    if (ungrouped.length) groups.push({ key: '__ungrouped__', label: 'Ungrouped', games: ungrouped })
    return groups
  }, [filteredGames, groupBy])

  React.useEffect(() => {
    loadGames()
  }, [loadGames])

  React.useEffect(() => {
    setToolbarTarget(document.getElementById('navbar-toolbar-extra'))
  }, [])

  // Hide search bar when in edit mode on md and smaller
  React.useEffect(() => {
    const searchContainer = document.getElementById('navbar-search-container')
    if (searchContainer) {
      searchContainer.style.display = editMode && isMdDown ? 'none' : ''
    }
  }, [editMode, isMdDown])

  const handleEditModeToggle = () => {
    setEditMode(!editMode)
    if (editMode) {
      setSelectedGames(new Set())
    }
  }

  const allSelected = filteredGames.length > 0 && selectedGames.size === filteredGames.length

  const handleSelectAllToggle = () => {
    if (allSelected) {
      setSelectedGames(new Set())
    } else {
      setSelectedGames(new Set(filteredGames.map((g) => g.key)))
    }
  }

  const handleGameSelect = (gameId) => {
    const newSelected = new Set(selectedGames)
    if (newSelected.has(gameId)) {
      newSelected.delete(gameId)
    } else {
      newSelected.add(gameId)
    }
    setSelectedGames(newSelected)
  }

  const handleDeleteClick = () => {
    setDeleteDialogOpen(true)
  }

  const handleDeleteConfirm = async () => {
    try {
      const deletePromises = Array.from(selectedGames).map((gameId) =>
        GameService.deleteGame(gameId, deleteAssociatedVideos),
      )
      await Promise.all(deletePromises)

      // Refresh games list
      const res = await GameService.getGames()
      setGames(res.data)

      // Reset state
      setSelectedGames(new Set())
      setDeleteDialogOpen(false)
      setDeleteAssociatedVideos(false)
      setEditMode(false)
    } catch (err) {
      console.error('Error deleting games:', err)
    }
  }

  const handleDeleteCancel = () => {
    setDeleteDialogOpen(false)
    setDeleteAssociatedVideos(false)
  }

  const handleGameClick = (gameId) => {
    if (editMode) {
      handleGameSelect(gameId)
    } else {
      navigate(`/games/${gameId}`)
    }
  }

  const handleAssetSaved = () => {
    const editedKey = editingGame?.key
    const bust = Date.now()
    recordAssetBust(editedKey)
    window.dispatchEvent(new CustomEvent('gameAssetsUpdated', { detail: { gameKey: editedKey, bust } }))
    setEditingGame(null)
    setGames((prev) =>
      prev.map((g) => {
        if (g.key !== editedKey) return g
        const bustIf = (val, slot) => (val ? getGameAssetUrl(g.key, slot, bust) : val)
        return {
          ...g,
          hero_url: bustIf(g.hero_url, 'hero_1'),
          banner_url: bustIf(g.banner_url, 'hero_2'),
          logo_url: bustIf(g.logo_url, 'logo_1'),
          icon_url: bustIf(g.icon_url, 'icon_1'),
        }
      }),
    )
  }

  const handleCustomSaved = () => {
    setCustomDialog({ open: false, game: null })
    loadGames()
  }

  if (loading) return <LoadingSpinner />

  return (
    <Box>
      <SnackbarAlert severity={alert.type} open={alert.open} setOpen={(open) => setAlert({ ...alert, open })}>
        {alert.message}
      </SnackbarAlert>
      <>
        {toolbarTarget
          ? ReactDOM.createPortal(
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'nowrap', minWidth: 0 }}>
                {authenticated ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'nowrap', minWidth: 0 }}>
                    {editMode ? (
                      <ButtonGroup
                        variant="contained"
                        sx={{
                          height: 38,
                          flexShrink: 1,
                          minWidth: 0,
                          '& .MuiButton-root': {
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            px: { xs: 1, sm: 2 },
                          },
                        }}
                      >
                        <Button color="primary" onClick={handleSelectAllToggle}>
                          {allSelected ? 'Select None' : 'Select All'}
                        </Button>
                        <Button
                          color="error"
                          startIcon={<DeleteIcon />}
                          onClick={handleDeleteClick}
                          disabled={selectedGames.size === 0}
                        >
                          Delete{selectedGames.size > 0 && !isMdDown ? ` (${selectedGames.size})` : null}
                        </Button>
                      </ButtonGroup>
                    ) : null}
                    {!editMode && !isMdDown && (
                      <>
                        <ToggleButtonGroup
                          exclusive
                          size="small"
                          value={groupBy}
                          onChange={(_, v) => changeGroupBy(v)}
                          sx={{
                            height: 38,
                            '& .MuiToggleButton-root': {
                              color: '#FFFFFF88',
                              borderColor: '#FFFFFF26',
                              textTransform: 'none',
                              px: 1.25,
                              '&.Mui-selected': { color: 'white', bgcolor: '#2684FF33' },
                            },
                          }}
                        >
                          <ToggleButton value="none">Flat</ToggleButton>
                          <ToggleButton value="series">By series</ToggleButton>
                          <ToggleButton value="collection">By collection</ToggleButton>
                        </ToggleButtonGroup>
                        <ToggleButtonGroup
                          exclusive
                          size="small"
                          value={viewMode}
                          onChange={(_, v) => changeView(v)}
                          sx={{
                            height: 38,
                            '& .MuiToggleButton-root': {
                              color: '#FFFFFF88',
                              borderColor: '#FFFFFF26',
                              px: 1,
                              '&.Mui-selected': { color: 'white', bgcolor: '#2684FF33' },
                            },
                          }}
                        >
                          <ToggleButton value="grid">
                            <Tooltip title="Grid"><GridViewIcon fontSize="small" /></Tooltip>
                          </ToggleButton>
                          <ToggleButton value="list">
                            <Tooltip title="List"><ViewListIcon fontSize="small" /></Tooltip>
                          </ToggleButton>
                        </ToggleButtonGroup>
                      </>
                    )}
                    {!editMode && (
                      <Button
                        variant="outlined"
                        startIcon={<AddIcon />}
                        onClick={() => setCustomDialog({ open: true, game: null })}
                        sx={{
                          height: 38,
                          flexShrink: 0,
                          color: 'white',
                          borderRadius: '8px',
                          bgcolor: '#3399FF',
                          whiteSpace: 'nowrap',
                          '&:hover': { bgcolor: '#1976D2' },
                        }}
                      >
                        {isMdDown ? 'New' : 'New Custom'}
                      </Button>
                    )}
                    <IconButton
                      onClick={handleEditModeToggle}
                      sx={{
                        bgcolor: editMode ? 'primary.main' : '#001E3C',
                        borderRadius: '8px',
                        height: '38px',
                        flexShrink: 0,
                        border: !editMode ? '1px solid #2684FF' : 'none',
                        '&:hover': {
                          bgcolor: editMode ? 'primary.dark' : '#FFFFFF33',
                        },
                      }}
                    >
                      {editMode ? <CheckIcon /> : <EditIcon />}
                    </IconButton>
                  </Box>
                ) : null}
              </Box>,
              toolbarTarget,
            )
          : null}
      </>

      {gameGroups.map((grp) => (
        <Box key={grp.key || 'all'} sx={{ mb: 3 }}>
          {grp.label && (
            <Typography
              sx={{
                fontSize: 12,
                fontWeight: 800,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: '#FFFFFF88',
                mb: 1.5,
                mt: grp.key === '__ungrouped__' ? 2 : 0,
              }}
            >
              {grp.label}
              <Box component="span" sx={{ color: '#FFFFFF44', ml: 1, fontWeight: 600 }}>
                {grp.games.length}
              </Box>
            </Typography>
          )}

          {viewMode === 'list' ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
              {grp.games.map((game) => {
                const isSelected = selectedGames.has(game.key)
                return (
                  <Box
                    key={game.id}
                    onClick={() => handleGameClick(game.key)}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1.5,
                      p: 1,
                      borderRadius: '8px',
                      cursor: 'pointer',
                      bgcolor: isSelected ? '#2684FF22' : 'transparent',
                      border: '1px solid',
                      borderColor: isSelected ? '#2684FF66' : '#FFFFFF10',
                      '&:hover': { bgcolor: '#FFFFFF0A' },
                    }}
                  >
                    {editMode && (
                      <Checkbox
                        checked={isSelected}
                        onChange={(e) => {
                          e.stopPropagation()
                          handleGameSelect(game.key)
                        }}
                        sx={{ p: 0.5, color: '#FFFFFF66', '&.Mui-checked': { color: 'primary.main' } }}
                      />
                    )}
                    <Box sx={{ width: 64, height: 36, borderRadius: '4px', overflow: 'hidden', flexShrink: 0 }}>
                      <GameArt game={game} slot={game.banner_url ? 'banner' : 'hero'} showName={false} />
                    </Box>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography noWrap sx={{ fontWeight: 600, fontSize: 14, color: 'white' }}>
                        {game.name}
                        {game.is_custom && (
                          <Box component="span" sx={{ ml: 1, fontSize: 10, color: '#FFFFFF55', textTransform: 'uppercase' }}>
                            custom
                          </Box>
                        )}
                      </Typography>
                      <Typography noWrap sx={{ fontSize: 12, color: '#FFFFFF66' }}>
                        {game.series?.name ? `${game.series.name} · ` : ''}
                        {(game.collections || []).map((c) => c.name).join(', ') || 'no collections'}
                      </Typography>
                    </Box>
                    {editMode && (
                      <>
                        <IconButton
                          size="small"
                          onClick={(e) => {
                            e.stopPropagation()
                            setOrgDialog({ open: true, game })
                          }}
                          sx={{ color: '#FFFFFF88' }}
                          title="Groups"
                        >
                          <CategoryIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={(e) => {
                            e.stopPropagation()
                            if (game.is_custom) setCustomDialog({ open: true, game })
                            else setEditingGame(game)
                          }}
                          sx={{ color: '#FFFFFF88' }}
                        >
                          {game.is_custom ? <EditIcon fontSize="small" /> : <ImageIcon fontSize="small" />}
                        </IconButton>
                      </>
                    )}
                  </Box>
                )
              })}
            </Box>
          ) : (
            <Grid container spacing={2}>
              {grp.games.map((game, index) => {
                const isSelected = selectedGames.has(game.key)
                return (
                  <Grid item xs={12} sm={6} md={4} key={game.id}>
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, delay: Math.min(index, 10) * 0.04 }}
                    >
                      <Box
                        onClick={() => handleGameClick(game.key)}
                        sx={{
                          position: 'relative',
                          height: 170,
                          borderRadius: 2,
                          overflow: 'hidden',
                          cursor: 'pointer',
                          transition: 'transform 0.2s ease, box-shadow 0.2s ease, border 0.2s ease',
                          border: isSelected ? '3px solid' : '3px solid transparent',
                          borderColor: isSelected ? 'primary.main' : 'transparent',
                          '&:hover': { transform: 'scale(1.04)', boxShadow: '0 8px 24px #00000080' },
                        }}
                      >
                        {editMode && (
                          <Checkbox
                            checked={isSelected}
                            onChange={(e) => {
                              e.stopPropagation()
                              handleGameSelect(game.key)
                            }}
                            sx={{
                              position: 'absolute',
                              top: 8,
                              left: 8,
                              zIndex: 2,
                              color: 'white',
                              bgcolor: '#00000080',
                              borderRadius: '4px',
                              '&.Mui-checked': { color: 'primary.main' },
                            }}
                          />
                        )}
                        {editMode && (
                          <Box sx={{ position: 'absolute', top: 8, right: 8, zIndex: 2, display: 'flex', gap: 0.5 }}>
                            <IconButton
                              size="small"
                              onClick={(e) => {
                                e.stopPropagation()
                                setOrgDialog({ open: true, game })
                              }}
                              sx={{ bgcolor: '#00000099', color: 'white', '&:hover': { bgcolor: '#000000D9' } }}
                              title="Groups"
                            >
                              <CategoryIcon fontSize="small" />
                            </IconButton>
                            <IconButton
                              size="small"
                              onClick={(e) => {
                                e.stopPropagation()
                                if (game.is_custom) setCustomDialog({ open: true, game })
                                else setEditingGame(game)
                              }}
                              sx={{ bgcolor: '#00000099', color: 'white', '&:hover': { bgcolor: '#000000D9' } }}
                            >
                              {game.is_custom ? <EditIcon fontSize="small" /> : <ImageIcon fontSize="small" />}
                            </IconButton>
                          </Box>
                        )}
                        <Box sx={{ position: 'absolute', inset: 0 }}>
                          <GameArt game={game} slot="hero" sx={{ filter: 'brightness(0.72)' }} />
                        </Box>
                        {game.logo_url && (
                          <Box
                            component="img"
                            src={game.logo_url}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none'
                            }}
                            sx={{
                              position: 'absolute',
                              top: '50%',
                              left: '50%',
                              transform: 'translate(-50%, -50%)',
                              maxWidth: '65%',
                              maxHeight: '65%',
                              objectFit: 'contain',
                              zIndex: 1,
                            }}
                          />
                        )}
                        {game.is_custom && (
                          <Typography
                            sx={{
                              position: 'absolute',
                              bottom: 6,
                              right: 8,
                              zIndex: 1,
                              fontSize: 10,
                              fontWeight: 700,
                              letterSpacing: '0.08em',
                              textTransform: 'uppercase',
                              color: 'rgba(255,255,255,0.6)',
                              bgcolor: '#00000066',
                              px: 0.6,
                              borderRadius: '4px',
                            }}
                          >
                            Custom
                          </Typography>
                        )}
                      </Box>
                    </motion.div>
                  </Grid>
                )
              })}
            </Grid>
          )}
        </Box>
      ))}

      {/* Edit Game Assets Modal (SteamGridDB games) */}
      <EditGameAssetsModal
        game={editingGame}
        open={Boolean(editingGame) && !editingGame.custom}
        onClose={() => setEditingGame(null)}
        onSaved={handleAssetSaved}
      />
      <CustomGameModal
        game={editingGame?.custom ? editingGame : null}
        open={addingGame || Boolean(editingGame?.custom)}
        onClose={() => {
          setAddingGame(false)
          setEditingGame(null)
        }}
        onSaved={handleCustomGameSaved}
      />

      {/* Create / edit custom game */}
      <CustomGameDialog
        open={customDialog.open}
        game={customDialog.game}
        onClose={() => setCustomDialog({ open: false, game: null })}
        onSaved={handleCustomSaved}
        alertHandler={setAlert}
      />

      {/* Assign series + collections */}
      <GameOrgDialog
        open={orgDialog.open}
        game={orgDialog.game}
        onClose={() => setOrgDialog({ open: false, game: null })}
        onSaved={() => {
          setOrgDialog({ open: false, game: null })
          loadGames()
        }}
        alertHandler={setAlert}
      />

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={handleDeleteCancel} PaperProps={{ sx: dialogPaperSx }}>
        <DialogTitle sx={{ ...dialogTitleSx, px: 3, pt: 2.5, pb: 0 }}>
          Delete {selectedGames.size} Game{selectedGames.size > 1 ? 's' : ''}?
        </DialogTitle>
        <DialogContent sx={{ px: 3, pt: '20px !important', pb: 1 }}>
          <Typography sx={{ ...helperTextSx, mb: 2 }}>
            Are you sure you want to delete the selected game{selectedGames.size > 1 ? 's' : ''}?
          </Typography>
          <FormControlLabel
            control={
              <Checkbox
                checked={deleteAssociatedVideos}
                onChange={(e) => setDeleteAssociatedVideos(e.target.checked)}
                sx={{ ...checkboxSx, '&.Mui-checked': { color: 'error.main' } }}
              />
            }
            label={<Typography sx={helperTextSx}>Also delete associated videos</Typography>}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, pt: 1 }}>
          <Button
            onClick={handleDeleteCancel}
            sx={{ color: '#FFFFFF80', '&:hover': { color: 'white', bgcolor: '#FFFFFF0F' } }}
          >
            Cancel
          </Button>
          <Button onClick={handleDeleteConfirm} variant="contained" color="error" sx={{ fontWeight: 600, px: 3 }}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

export default Games
