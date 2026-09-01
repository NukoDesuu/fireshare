import React from 'react'
import { Box, Button, CircularProgress, Modal, Stack, Typography, IconButton } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import CheckIcon from '@mui/icons-material/Check'
import { GameService } from '../../services'
import CustomGameFields, { DEFAULT_GAME_COLOR } from '../game/CustomGameFields'

// ─── Style constants ──────────────────────────────────────────────────────────

const modalSx = {
  position: 'absolute',
  top: '50%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  width: 700,
  height: 560,
  maxWidth: '95vw',
  maxHeight: '90vh',
  bgcolor: '#041223',
  border: '1px solid #FFFFFF1A',
  borderRadius: '12px',
  boxShadow: '0 16px 48px #00000099',
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
}

const ALL_TABS = [
  {
    type: 'banner',
    label: 'Banner',
    aspectRatio: '16 / 5',
    gridCols: 'repeat(auto-fill, minmax(240px, 1fr))',
    fit: 'cover',
    pool: 'heroes',
  },
  {
    type: 'hero',
    label: 'Thumbnail',
    aspectRatio: '16 / 5',
    gridCols: 'repeat(auto-fill, minmax(240px, 1fr))',
    fit: 'cover',
    pool: 'heroes',
  },
  {
    type: 'logo',
    label: 'Logo',
    aspectRatio: '3 / 2',
    gridCols: 'repeat(auto-fill, minmax(160px, 1fr))',
    fit: 'contain',
    pool: 'logos',
  },
  {
    type: 'icon',
    label: 'Icon',
    aspectRatio: '1 / 1',
    gridCols: 'repeat(auto-fill, minmax(110px, 1fr))',
    fit: 'cover',
    pool: 'icons',
  },
]

const BANNER_TABS = ALL_TABS.filter((t) => t.type !== 'hero') // Banner, Logo, Icon
const CARD_TABS = ALL_TABS.filter((t) => t.type !== 'banner') // Thumbnail, Logo, Icon

// A pseudo-tab: instead of picking SteamGridDB art, give the game a plain
// colour-block look (name + colour + optional uploaded image).
const CUSTOM_TAB = { type: '__custom__', label: 'Custom Look' }

// ─── Tab bar item ─────────────────────────────────────────────────────────────

const TabItem = ({ tab, isActive, onClick }) => (
  <Box
    onClick={onClick}
    sx={{
      px: 2,
      py: 1.5,
      cursor: 'pointer',
      fontSize: 12,
      fontWeight: 600,
      letterSpacing: '0.08em',
      textTransform: 'uppercase',
      color: '#bdbdbdb3',
      borderBottom: '2px solid',
      borderColor: isActive ? '#3399FF' : 'transparent',
      transition: 'color 0.15s ease, border-color 0.15s ease',
      '&:hover': { color: 'white' },
      userSelect: 'none',
    }}
  >
    {tab.label}
  </Box>
)

// ─── Main component ───────────────────────────────────────────────────────────

const EditGameAssetsModal = ({ game, open, onClose, onSaved, bannerOnly = false }) => {
  const TABS = React.useMemo(
    () => [...(bannerOnly ? BANNER_TABS : CARD_TABS), CUSTOM_TAB],
    [bannerOnly],
  )
  const [activeTabIndex, setActiveTabIndex] = React.useState(0)
  const [options, setOptions] = React.useState(null)
  const [loadingOptions, setLoadingOptions] = React.useState(false)
  const [pendingSelections, setPendingSelections] = React.useState({})
  const [saving, setSaving] = React.useState(false)

  // Custom-look tab state
  const [customName, setCustomName] = React.useState('')
  const [customColor, setCustomColor] = React.useState(DEFAULT_GAME_COLOR)
  const [customFile, setCustomFile] = React.useState(null)

  React.useEffect(() => {
    if (open && game) {
      setActiveTabIndex(0)
      setPendingSelections({})
      setCustomName(game.name || '')
      setCustomColor(game.color || DEFAULT_GAME_COLOR)
      setCustomFile(null)
      setOptions(null)
      setLoadingOptions(true)
      GameService.getGameAssetOptions(game.steamgriddb_id)
        .then((res) => setOptions(res.data))
        .catch((err) => {
          console.error('Failed to fetch asset options:', err)
          setOptions({ heroes: [], logos: [], icons: [] })
        })
        .finally(() => setLoadingOptions(false))
    }
  }, [open, game])

  const activeTab = TABS[activeTabIndex]
  const isCustomTab = activeTab?.type === '__custom__'

  const handleSave = async () => {
    if (isCustomTab) {
      setSaving(true)
      try {
        const key = game.key ?? game.steamgriddb_id
        // No image => use the colour block (art_source 'color'). With an image,
        // the upload endpoint flips art_source to 'custom' itself.
        let saved = (
          await GameService.updateGame(key, {
            name: customName.trim() || game.name,
            color: customColor,
            ...(customFile ? {} : { art_source: 'color' }),
          })
        ).data
        if (customFile) {
          saved = (await GameService.uploadCustomAsset(saved.key, 'hero', customFile)).data
        }
        onSaved(saved)
      } catch (err) {
        console.error('Failed to save custom look:', err)
      } finally {
        setSaving(false)
      }
      return
    }
    if (Object.keys(pendingSelections).length === 0) {
      onClose()
      return
    }
    setSaving(true)
    try {
      await Promise.all(
        Object.entries(pendingSelections).map(([assetType, url]) =>
          GameService.updateGameAsset(game.steamgriddb_id, assetType, url),
        ),
      )
      onSaved()
    } catch (err) {
      console.error('Failed to save asset changes:', err)
    } finally {
      setSaving(false)
    }
  }

  const getOptionsForTab = (tabIndex) => {
    if (!options || TABS[tabIndex]?.type === '__custom__') return []
    return options[TABS[tabIndex].pool] || []
  }

  const currentOptions = getOptionsForTab(activeTabIndex)
  const hasPendingChanges = isCustomTab
    ? customFile != null || customColor !== (game?.color || DEFAULT_GAME_COLOR) || customName.trim() !== (game?.name || '')
    : Object.keys(pendingSelections).length > 0

  return (
    <Modal open={open} onClose={onClose}>
      <Box sx={{ ...modalSx, height: isCustomTab ? 'auto' : modalSx.height, maxHeight: '90vh' }}>
        {/* ── Header ── */}
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            px: 3,
            py: 2.5,
            borderBottom: '1px solid #FFFFFF14',
            flexShrink: 0,
          }}
        >
          <Typography variant="h6" sx={{ fontWeight: 800, color: 'white' }}>
            Edit {game?.name}
          </Typography>
          <IconButton
            onClick={onClose}
            size="small"
            sx={{ color: '#FFFFFF66', '&:hover': { color: 'white', bgcolor: '#FFFFFF14' } }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>

        {/* ── Tab bar ── */}
        <Box
          sx={{
            display: 'flex',
            borderBottom: '1px solid #FFFFFF14',
            px: 1,
            flexShrink: 0,
          }}
        >
          {TABS.map((tab, i) => (
            <TabItem key={tab.type} tab={tab} isActive={activeTabIndex === i} onClick={() => setActiveTabIndex(i)} />
          ))}
        </Box>

        {/* ── Content area ── */}
        <Box sx={{ flex: 1, overflow: 'auto', p: 3 }}>
          {isCustomTab ? (
            <>
              <Typography sx={{ color: '#FFFFFF99', fontSize: 13, mb: 2 }}>
                Give this game a plain colour-block look instead of SteamGridDB art — handy when the
                artwork is missing or wrong. The name and colour show on the block; an uploaded image
                replaces it if you add one.
              </Typography>
              <CustomGameFields
                name={customName}
                color={customColor}
                file={customFile}
                onName={setCustomName}
                onColor={setCustomColor}
                onFile={setCustomFile}
                existingHeroUrl={game?.hero_url}
                nameLabel="Name shown on the block"
              />
              {game?.steamgriddb_id && game?.art_source && game.art_source !== 'steamgriddb' && (
                <Button
                  size="small"
                  onClick={async () => {
                    setSaving(true)
                    try {
                      const saved = (
                        await GameService.updateGame(game.key ?? game.steamgriddb_id, { art_source: 'steamgriddb' })
                      ).data
                      onSaved(saved)
                    } finally {
                      setSaving(false)
                    }
                  }}
                  sx={{ mt: 2, color: '#FFFFFF88', textTransform: 'none' }}
                >
                  ← Go back to SteamGridDB artwork
                </Button>
              )}
            </>
          ) : loadingOptions ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 180 }}>
              <CircularProgress size={32} sx={{ color: '#3399FF' }} />
            </Box>
          ) : currentOptions.length === 0 ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 180 }}>
              <Typography sx={{ color: '#FFFFFF4D', fontSize: 14 }}>No options available from SteamGridDB</Typography>
            </Box>
          ) : (
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: activeTab.gridCols,
                gap: 1.5,
              }}
            >
              {currentOptions.map((item) => {
                const isSelected = pendingSelections[activeTab.type] === item.url
                return (
                  <Box
                    key={item.id}
                    onClick={() => setPendingSelections((prev) => ({ ...prev, [activeTab.type]: item.url }))}
                    sx={{
                      position: 'relative',
                      aspectRatio: activeTab.aspectRatio,
                      borderRadius: '8px',
                      overflow: 'hidden',
                      cursor: 'pointer',
                      border: '2px solid',
                      borderColor: isSelected ? '#3399FF' : '#FFFFFF1A',
                      bgcolor: '#FFFFFF0D',
                      transition: 'border-color 0.15s ease, transform 0.15s ease',
                      '&:hover': {
                        borderColor: isSelected ? '#3399FF' : '#FFFFFF44',
                        transform: 'scale(1.03)',
                      },
                    }}
                  >
                    <Box
                      component="img"
                      src={item.thumb || item.url}
                      alt=""
                      sx={{
                        width: '100%',
                        height: '100%',
                        objectFit: activeTab.fit,
                      }}
                    />
                    {isSelected && (
                      <Box
                        sx={{
                          position: 'absolute',
                          top: 6,
                          right: 6,
                          bgcolor: '#3399FF',
                          borderRadius: '50%',
                          width: 22,
                          height: 22,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <CheckIcon sx={{ fontSize: 14, color: 'white' }} />
                      </Box>
                    )}
                  </Box>
                )
              })}
            </Box>
          )}
        </Box>

        {/* ── Footer ── */}
        <Box
          sx={{
            px: 3,
            py: 2,
            borderTop: '1px solid #FFFFFF14',
            flexShrink: 0,
          }}
        >
          <Stack direction="row" spacing={1.5} justifyContent="flex-end">
            <Button
              variant="outlined"
              onClick={onClose}
              disabled={saving}
              sx={{
                color: 'white',
                borderColor: '#FFFFFF44',
                '&:hover': { borderColor: 'white', bgcolor: '#FFFFFF12' },
              }}
            >
              Cancel
            </Button>
            <Button
              variant="contained"
              onClick={handleSave}
              disabled={saving || !hasPendingChanges}
              sx={{ bgcolor: '#3399FF', '&:hover': { bgcolor: '#1976D2' } }}
            >
              {saving ? <CircularProgress size={16} sx={{ mr: 1, color: 'white' }} /> : null}
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </Stack>
        </Box>
      </Box>
    </Modal>
  )
}

export default EditGameAssetsModal
