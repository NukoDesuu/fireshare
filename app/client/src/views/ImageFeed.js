import React from 'react'
import ReactDOM from 'react-dom'
import {
  Box,
  Grid,
  Button,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Typography,
  useTheme,
  useMediaQuery,
} from '@mui/material'
import EditIcon from '@mui/icons-material/Edit'
import CheckIcon from '@mui/icons-material/Check'
import DeleteIcon from '@mui/icons-material/Delete'
import CasinoIcon from '@mui/icons-material/Casino'
import DoneAllIcon from '@mui/icons-material/DoneAll'
import RemoveDoneIcon from '@mui/icons-material/RemoveDone'
import LocalOfferIcon from '@mui/icons-material/LocalOffer'
import EventIcon from '@mui/icons-material/Event'
import Select from 'react-select'
import ImageCards from '../components/cards/ImageCards'
import EditImageModal from '../components/modal/EditImageModal'
import BulkTagDialog from '../components/modal/BulkTagDialog'
import BulkDateDialog from '../components/modal/BulkDateDialog'
import BulkAttributeDialog from '../components/modal/BulkAttributeDialog'
import TuneIcon from '@mui/icons-material/Tune'
import FilterAltIcon from '@mui/icons-material/FilterAlt'
import FacetFilterDrawer, {
  buildEmptyFilter,
  isFilterActive,
  filterCount,
} from '../components/modal/FacetFilterDrawer'
import { ImageService, TagService, AttributeService } from '../services'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import SnackbarAlert from '../components/alert/SnackbarAlert'
import TimelineScrubber from '../components/ui/TimelineScrubber'
import useMediaGroups from '../common/useMediaGroups'
import useTimelineLayout from '../components/ui/useTimelineLayout'
import useTimelineAnchor from '../components/ui/useTimelineAnchor'
import { folderSelectTheme as selectFolderTheme } from '../common/reactSelectThemes'
import OutlinedIconButton from '../components/ui/OutlinedIconButton'
import MarqueeSingleValue, { MarqueeOption } from '../components/ui/MarqueeSingleValue'
import { SORT_OPTIONS, PRIVACY_OPTIONS, SORT_SELECT_WIDTH, PRIVACY_SELECT_WIDTH } from '../common/constants'
import ToolbarFilterMenu from '../components/nav/ToolbarFilterMenu'

const getImageDate = (img) => img?.created_at || null
const GROUP_HEADER_OFFSET = 8

const ImageFeed = ({ authenticated, searchText, cardSize, selectedImageFolder, onImageFoldersLoaded, onImageFolderChange, showFolderDropdown, uploadTick }) => {
  const [images, setImages] = React.useState([])
  const [filteredImages, setFilteredImages] = React.useState([])
  const [loading, setLoading] = React.useState(true)
  const imageCountRef = React.useRef(0)
  const [search, setSearch] = React.useState(searchText)
  const [alert, setAlert] = React.useState({ open: false })
  const [modalImage, setModalImage] = React.useState(null)
  const [sortOrder, setSortOrder] = React.useState(SORT_OPTIONS?.[0] || { value: 'newest', label: 'Newest' })
  const [privacyFilter, setPrivacyFilter] = React.useState(PRIVACY_OPTIONS[0])
  const [randomized, setRandomized] = React.useState(false)
  const [randomizedImages, setRandomizedImages] = React.useState([])
  const [randomizeKey, setRandomizeKey] = React.useState(0)
  const [sortKey, setSortKey] = React.useState(0)
  const [imageFolderList, setImageFolderList] = React.useState([])
  const [toolbarTarget, setToolbarTarget] = React.useState(null)

  // Edit mode state
  const [editMode, setEditMode] = React.useState(false)
  const [selectedImages, setSelectedImages] = React.useState(new Set())
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false)
  const [tagDialogOpen, setTagDialogOpen] = React.useState(false)
  const [dateDialogOpen, setDateDialogOpen] = React.useState(false)
  const [attrDialogOpen, setAttrDialogOpen] = React.useState(false)
  // Faceted filter drawer
  const [filterOpen, setFilterOpen] = React.useState(false)
  const [filterSpec, setFilterSpec] = React.useState(buildEmptyFilter())
  const [searchResultIds, setSearchResultIds] = React.useState(null)
  const [searchFacets, setSearchFacets] = React.useState(null)
  const [searchTotal, setSearchTotal] = React.useState(null)
  const [searchLoading, setSearchLoading] = React.useState(false)
  const theme = useTheme()
  const isMdDown = useMediaQuery(theme.breakpoints.down('md'))
  const filterOn = isFilterActive(filterSpec)

  React.useEffect(() => {
    if (!filterOn) {
      setSearchResultIds(null)
      setSearchFacets(null)
      setSearchTotal(null)
      return
    }
    let cancelled = false
    setSearchLoading(true)
    const t = setTimeout(() => {
      AttributeService.search({ media_type: 'image', ...filterSpec, limit: 5000 })
        .then((r) => {
          if (cancelled) return
          setSearchResultIds(new Set((r.data.items || []).map((i) => i.image_id)))
          setSearchFacets(r.data.facets || null)
          setSearchTotal(r.data.total ?? null)
        })
        .catch(() => {
          if (!cancelled) setSearchResultIds(new Set())
        })
        .finally(() => {
          if (!cancelled) setSearchLoading(false)
        })
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [filterSpec, filterOn])
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'))

  React.useEffect(() => {
    setToolbarTarget(document.getElementById('navbar-toolbar-extra'))
  }, [])

  if (searchText !== search) {
    setSearch(searchText)
    const tagMatches = (searchText || '').match(/#(\w+)/g) || []
    const tagNames = tagMatches.map((t) => t.slice(1).toLowerCase())
    const textQuery = (searchText || '').replace(/#\w+/g, '').trim()
    setFilteredImages(
      images.filter((img) => {
        const titleMatch =
          !textQuery ||
          img.info?.title?.search(new RegExp(textQuery, 'i')) >= 0 ||
          (img.game?.name && img.game.name.search(new RegExp(textQuery, 'i')) >= 0)
        const tagMatch = tagNames.every(
          (tagName) =>
            img.tags &&
            img.tags.some(
              (t) => t.name.toLowerCase() === tagName || t.name.replace(/_/g, ' ').toLowerCase() === tagName,
            ),
        )
        return titleMatch && tagMatch
      }),
    )
  }

  function fetchImages() {
    const fetchFn = authenticated ? ImageService.getImages : ImageService.getPublicImages
    fetchFn()
      .then((res) => {
        setImages(res.data.images)
        setFilteredImages(res.data.images)
        const tfolders = []
        res.data.images.forEach((img) => {
          const split = img.path
            .split('/')
            .slice(0, -1)
            .filter((f) => f !== '')
          if (split.length > 0 && !tfolders.includes(split[0])) {
            tfolders.push(split[0])
          }
        })
        tfolders.sort((a, b) => (a.toLowerCase() > b.toLowerCase() ? 1 : -1)).unshift('All Images')
        if (onImageFoldersLoaded) onImageFoldersLoaded(tfolders)
        setImageFolderList(tfolders)
        setLoading(false)
      })
      .catch((err) => {
        setLoading(false)
        setAlert({
          open: true,
          type: 'error',
          message: typeof err.response?.data === 'string' ? err.response.data : 'Unknown Error',
        })
      })
  }

  React.useEffect(() => {
    fetchImages()
    // eslint-disable-next-line
  }, [authenticated])

  React.useEffect(() => {
    if (uploadTick === 0) return
    imageCountRef.current = images.length
    let attempts = 0
    const interval = setInterval(() => {
      attempts++
      const fetchFn = authenticated ? ImageService.getImages : ImageService.getPublicImages
      fetchFn().then((res) => {
        const fetched = res.data.images
        if (fetched.length > imageCountRef.current || attempts >= 8) {
          clearInterval(interval)
          setImages(fetched)
          setFilteredImages(fetched)
          const tfolders = []
          fetched.forEach((img) => {
            const split = img.path
              .split('/')
              .slice(0, -1)
              .filter((f) => f !== '')
            if (split.length > 0 && !tfolders.includes(split[0])) tfolders.push(split[0])
          })
          tfolders.sort((a, b) => (a.toLowerCase() > b.toLowerCase() ? 1 : -1)).unshift('All Images')
          if (onImageFoldersLoaded) onImageFoldersLoaded(tfolders)
          setImageFolderList(tfolders)
        }
      })
    }, 2000)
    return () => clearInterval(interval)
    // eslint-disable-next-line
  }, [uploadTick])

  const folder = selectedImageFolder || { value: 'All Images', label: 'All Images' }

  const prevFolderRef = React.useRef(folder.value)
  React.useEffect(() => {
    if (prevFolderRef.current !== folder.value) {
      prevFolderRef.current = folder.value
      setRandomizeKey((k) => k + 1)
      window.scrollTo({ top: 0 })
    }
  }, [folder.value])

  const displayImages = React.useMemo(() => {
    let base = (filteredImages || []).filter((img) => privacyFilter.value === 'all' || img.info?.private === (privacyFilter.value === 'private'))
    if (searchResultIds) {
      base = base.filter((img) => searchResultIds.has(img.image_id))
    }
    if (folder.value === 'All Images') {
      return base
    }
    return base.filter(
      (img) =>
        img.path
          .split('/')
          .slice(0, -1)
          .filter((f) => f !== '')[0] === folder.value,
    )
  }, [filteredImages, folder, searchResultIds, privacyFilter])

  const sortedImages = React.useMemo(() => {
    if (!displayImages) return []
    return [...displayImages].sort((a, b) => {
      if (sortOrder.value === 'most_views') {
        return (b.view_count || 0) - (a.view_count || 0)
      } else if (sortOrder.value === 'least_views') {
        return (a.view_count || 0) - (b.view_count || 0)
      } else if (sortOrder.value === 'name_asc' || sortOrder.value === 'name_desc') {
        const nameA = (a.info?.title || '').toLowerCase()
        const nameB = (b.info?.title || '').toLowerCase()
        const cmp = nameA.localeCompare(nameB)
        return sortOrder.value === 'name_asc' ? cmp : -cmp
      } else {
        const dateA = a.created_at ? new Date(a.created_at) : new Date(0)
        const dateB = b.created_at ? new Date(b.created_at) : new Date(0)
        return sortOrder.value === 'newest' ? dateB - dateA : dateA - dateB
      }
    })
  }, [displayImages, sortOrder])

  const finalImages = randomized ? randomizedImages : sortedImages

  // ── Timeline scrubber ──────────────────────────────────────────────────────
  const isDateSort = sortOrder.value === 'newest' || sortOrder.value === 'oldest'
  const { groups, hasDates } = useMediaGroups(finalImages, getImageDate)
  const showTimeline = !randomized && isDateSort && hasDates && groups.length >= 2

  const { scrollEl, railTop } = useTimelineAnchor()

  const tl = useTimelineLayout(showTimeline ? scrollEl : null, groups, {
    cardWidth: cardSize || 300,
    cardAspect: 0.7, // images: mixed ratios, ~7:10 average incl. title/meta
    gap: 8,
    headerHeight: 46,
  })

  const handleSortChange = (option) => {
    setSortOrder(option)
    setRandomized(false)
    setSortKey((k) => k + 1)
    window.scrollTo({ top: 0 })
  }

  const handlePrivacyChange = (option) => {
    setPrivacyFilter(option)
    setRandomized(false)
    setSortKey((k) => k + 1)
    window.scrollTo({ top: 0 })
  }

  // Same filters the desktop toolbar shows inline, described for the collapsed
  // mobile menu. The defaults drive the "filters are active" dot on the button.
  const mobileFilters = [
    showFolderDropdown &&
      imageFolderList.length > 1 && {
        key: 'folder',
        label: 'Folder',
        value: selectedImageFolder,
        options: imageFolderList.map((f) => ({ value: f, label: f })),
        onChange: onImageFolderChange,
        defaultValue: 'All Images',
        selectProps: { components: { SingleValue: MarqueeSingleValue, Option: MarqueeOption } },
      },
    {
      key: 'sort',
      label: 'Sort by',
      value: sortOrder,
      options: SORT_OPTIONS,
      onChange: handleSortChange,
      defaultValue: SORT_OPTIONS[0].value,
    },
    authenticated && {
      key: 'privacy',
      label: 'Visibility',
      value: privacyFilter,
      options: PRIVACY_OPTIONS,
      onChange: handlePrivacyChange,
      defaultValue: PRIVACY_OPTIONS[0].value,
    },
  ]

  const handleRandomize = () => {
    const shuffled = [...displayImages].sort(() => Math.random() - 0.5)
    setRandomizedImages(shuffled)
    setRandomized(true)
    setRandomizeKey((k) => k + 1)
    window.scrollTo({ top: 0 })
  }

  const handleImageOpen = React.useCallback((image) => {
    setModalImage(image)
  }, [])

  // Edit mode handlers
  const handleEditModeToggle = () => {
    setEditMode(!editMode)
    if (editMode) setSelectedImages(new Set())
  }

  const handleImageSelect = React.useCallback((imageId) => {
    setSelectedImages((prev) => {
      const next = new Set(prev)
      if (next.has(imageId)) next.delete(imageId)
      else next.add(imageId)
      return next
    })
  }, [])

  const allSelected = finalImages.length > 0 && selectedImages.size === finalImages.length

  const handleSelectAllToggle = () => {
    if (allSelected) setSelectedImages(new Set())
    else setSelectedImages(new Set(finalImages.map((img) => img.image_id)))
  }

  const handleDeleteClick = () => setDeleteDialogOpen(true)
  const handleDeleteCancel = () => setDeleteDialogOpen(false)

  const handleBulkTagApply = async (tags) => {
    const ids = Array.from(selectedImages)
    try {
      await Promise.all(tags.map((t) => TagService.bulkAssignImages(t.id, ids)))
      setAlert({
        open: true,
        type: 'success',
        message: `Tagged ${ids.length} image${ids.length !== 1 ? 's' : ''} with "${tags.map((t) => t.name).join(', ')}"`,
      })
      fetchImages()
      setSelectedImages(new Set())
      setEditMode(false)
    } catch (err) {
      setAlert({ open: true, type: 'error', message: err.response?.data || 'Error tagging images' })
    }
  }

  const handleBulkDateApply = async (iso) => {
    const ids = Array.from(selectedImages)
    try {
      await Promise.all(ids.map((id) => ImageService.updateDetails(id, { created_at: iso })))
      setAlert({
        open: true,
        type: 'success',
        message: `Set date on ${ids.length} image${ids.length !== 1 ? 's' : ''}`,
      })
      fetchImages()
      setSelectedImages(new Set())
      setEditMode(false)
    } catch (err) {
      setAlert({ open: true, type: 'error', message: err.response?.data || 'Error updating dates' })
    }
  }

  const selectedCommonGameKey = React.useMemo(() => {
    const selected = finalImages.filter((img) => selectedImages.has(img.image_id))
    const keys = new Set(selected.map((img) => img.game?.key).filter(Boolean))
    return keys.size === 1 ? [...keys][0] : null
  }, [finalImages, selectedImages])

  const handleDeleteConfirm = async () => {
    try {
      await Promise.all(Array.from(selectedImages).map((id) => ImageService.delete(id)))
      setAlert({
        open: true,
        type: 'success',
        message: `Deleted ${selectedImages.size} image${selectedImages.size > 1 ? 's' : ''}`,
      })
      fetchImages()
      setSelectedImages(new Set())
      setDeleteDialogOpen(false)
      setEditMode(false)
    } catch (err) {
      setAlert({
        open: true,
        type: 'error',
        message: err.response?.data || 'Error deleting images',
      })
    }
  }

  const handleNext = React.useCallback(() => {
    setModalImage((cur) => {
      if (!cur) return cur
      const idx = finalImages.findIndex((img) => img.image_id === cur.image_id)
      return idx >= 0 && idx < finalImages.length - 1 ? finalImages[idx + 1] : cur
    })
  }, [finalImages])

  const handlePrev = React.useCallback(() => {
    setModalImage((cur) => {
      if (!cur) return cur
      const idx = finalImages.findIndex((img) => img.image_id === cur.image_id)
      return idx > 0 ? finalImages[idx - 1] : cur
    })
  }, [finalImages])

  const handleModalClose = (update) => {
    if (update) {
      // Update the image in state with any changes from the modal
      const updateImage = (img) => {
        if (img.image_id !== modalImage.image_id) return img
        return {
          ...img,
          info: {
            ...img.info,
            ...(update.title !== undefined && { title: update.title }),
            ...(update.private !== undefined && { private: update.private }),
          },
          ...(update.game !== undefined && { game: update.game }),
          ...(update.created_at !== undefined && { created_at: update.created_at }),
          ...(update.tags !== undefined && { tags: update.tags }),
          ...(update.uploader !== undefined && { uploader: update.uploader }),
        }
      }
      setImages((prev) => prev.map(updateImage))
      setFilteredImages((prev) => prev.map(updateImage))
    }
    setModalImage(null)
  }

  return (
    <>
      <SnackbarAlert severity={alert.type} open={alert.open} setOpen={(open) => setAlert({ ...alert, open })}>
        {alert.message}
      </SnackbarAlert>
      {toolbarTarget &&
        ReactDOM.createPortal(
          <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.5, sm: 1 }, flexWrap: 'nowrap', minWidth: 0 }}>
            {!(editMode && isMdDown) && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.5, sm: 1 }, flexShrink: 0 }}>
                {isMobile ? (
                  <ToolbarFilterMenu filters={mobileFilters} />
                ) : (
                  <>
                    {showFolderDropdown && imageFolderList.length > 1 && (
                      <Box sx={{ minWidth: 150, maxWidth: 200, flexShrink: 0 }}>
                        <Select
                          value={selectedImageFolder}
                          options={imageFolderList.map((f) => ({ value: f, label: f }))}
                          onChange={onImageFolderChange}
                          styles={selectFolderTheme}
                          menuPortalTarget={document.body}
                          menuPosition="fixed"
                          blurInputOnSelect
                          isSearchable={false}
                          components={{ SingleValue: MarqueeSingleValue, Option: MarqueeOption }}
                        />
                      </Box>
                    )}
                    <Box sx={{ minWidth: SORT_SELECT_WIDTH }}>
                      <Select
                        value={sortOrder}
                        options={SORT_OPTIONS}
                        onChange={handleSortChange}
                        styles={selectFolderTheme}
                        menuPortalTarget={document.body}
                        menuPosition="fixed"
                        blurInputOnSelect
                        isSearchable={false}
                      />
                    </Box>
                    {authenticated && (
                      <Box sx={{ minWidth: PRIVACY_SELECT_WIDTH }}>
                        <Select
                          value={privacyFilter}
                          options={PRIVACY_OPTIONS}
                          onChange={handlePrivacyChange}
                          styles={selectFolderTheme}
                          menuPortalTarget={document.body}
                          menuPosition="fixed"
                          blurInputOnSelect
                          isSearchable={false}
                        />
                      </Box>
                    )}
                  </>
                )}
                <IconButton
                  onClick={handleRandomize}
                  title="Randomize order"
                  sx={{
                    border: '1px solid',
                    borderColor: randomized ? '#FFFFFF55' : '#FFFFFF33',
                    borderRadius: '8px',
                    height: '38px',
                    width: '38px',
                    flexShrink: 0,
                    bgcolor: randomized ? '#FFFFFF18' : 'transparent',
                    color: '#FFFFFFCC',
                    '&:hover': { borderColor: '#FFFFFF66', bgcolor: '#FFFFFF0D' },
                  }}
                >
                  <CasinoIcon fontSize="small" />
                </IconButton>
              </Box>
            )}
            {authenticated && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'nowrap', minWidth: 0 }}>
                {!editMode && (
                  <OutlinedIconButton
                    icon={<FilterAltIcon sx={{ fontSize: 16 }} />}
                    onClick={() => setFilterOpen(true)}
                    sx={
                      filterOn
                        ? { color: '#2684FF', borderColor: '#2684FF88', bgcolor: '#2684FF14' }
                        : undefined
                    }
                    title="Filter"
                  >
                    {!isMdDown ? `Filters${filterOn ? ` (${filterCount(filterSpec)})` : ''}` : filterOn ? filterCount(filterSpec) : null}
                  </OutlinedIconButton>
                )}
                {editMode && (
                  <Box sx={{ display: 'flex', gap: { xs: 0.5, sm: 1 }, flexShrink: 1, minWidth: 0 }}>
                    <OutlinedIconButton
                      onClick={handleSelectAllToggle}
                      icon={
                        isMdDown ? (
                          allSelected ? <RemoveDoneIcon sx={{ fontSize: 16 }} /> : <DoneAllIcon sx={{ fontSize: 16 }} />
                        ) : undefined
                      }
                      title={allSelected ? 'Select None' : 'Select All'}
                    >
                      {!isMdDown ? (allSelected ? 'Select None' : 'Select All') : null}
                    </OutlinedIconButton>
                    <OutlinedIconButton
                      icon={<LocalOfferIcon sx={{ fontSize: 16 }} />}
                      onClick={() => setTagDialogOpen(true)}
                      disabled={selectedImages.size === 0}
                      title="Tag selected"
                    >
                      {!isMdDown ? `Tag${selectedImages.size > 0 ? ` (${selectedImages.size})` : ''}` : null}
                    </OutlinedIconButton>
                    <OutlinedIconButton
                      icon={<EventIcon sx={{ fontSize: 16 }} />}
                      onClick={() => setDateDialogOpen(true)}
                      disabled={selectedImages.size === 0}
                      title="Set date on selected"
                    >
                      {!isMdDown ? 'Date' : null}
                    </OutlinedIconButton>
                    <OutlinedIconButton
                      icon={<TuneIcon sx={{ fontSize: 16 }} />}
                      onClick={() => setAttrDialogOpen(true)}
                      disabled={selectedImages.size === 0}
                      title="Set attributes on selected"
                    >
                      {!isMdDown ? 'Attrs' : null}
                    </OutlinedIconButton>
                    <OutlinedIconButton
                      icon={<DeleteIcon sx={{ fontSize: 16 }} />}
                      onClick={handleDeleteClick}
                      disabled={selectedImages.size === 0}
                      sx={{ color: selectedImages.size > 0 ? '#FF6B6B' : undefined, borderColor: selectedImages.size > 0 ? '#FF6B6B66' : undefined }}
                    >
                      {!isMdDown ? `Delete${selectedImages.size > 0 ? ` (${selectedImages.size})` : ''}` : null}
                    </OutlinedIconButton>
                  </Box>
                )}
                <IconButton
                  onClick={handleEditModeToggle}
                  sx={{
                    border: '1px solid',
                    borderColor: editMode ? '#FFFFFF55' : '#FFFFFF33',
                    borderRadius: '8px',
                    height: '38px',
                    width: '38px',
                    flexShrink: 0,
                    bgcolor: editMode ? '#FFFFFF18' : 'transparent',
                    color: '#FFFFFFCC',
                    '&:hover': { borderColor: '#FFFFFF66', bgcolor: '#FFFFFF0D' },
                  }}
                >
                  {editMode ? <CheckIcon /> : <EditIcon />}
                </IconButton>
              </Box>
            )}
          </Box>,
          toolbarTarget,
        )}
      <EditImageModal
        open={Boolean(modalImage)}
        onClose={handleModalClose}
        image={modalImage}
        alertHandler={setAlert}
        authenticated={authenticated}
        onNext={handleNext}
        onPrev={handlePrev}
      />
      <Box>
        <Grid container item justifyContent="center">
          <Grid item xs={12}>
            <Box>
              <Box>
                {loading && <LoadingSpinner />}
                {!loading && (
                  <ImageCards
                    key={`${randomizeKey}-${sortKey}`}
                    images={finalImages}
                    authenticated={authenticated}
                    feedView={!authenticated}
                    size={cardSize}
                    onImageOpen={handleImageOpen}
                    editMode={editMode}
                    selectedImages={selectedImages}
                    onImageSelect={handleImageSelect}
                    layout={showTimeline ? tl.layout : null}
                    onGroupMeasure={tl.recordHeight}
                    groupHeaderOffset={railTop + GROUP_HEADER_OFFSET}
                  />
                )}
                {showTimeline && (
                  <TimelineScrubber
                    layout={tl.layout}
                    contentHeight={tl.contentHeight}
                    maxScroll={tl.maxScroll}
                    scrollTop={tl.scrollTop}
                    onScrollTo={tl.scrollToOffset}
                    topOffset={railTop}
                    bottomOffset={0}
                  />
                )}
              </Box>
            </Box>
          </Grid>
        </Grid>
      </Box>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={handleDeleteCancel}>
        <DialogTitle>
          Delete {selectedImages.size} Image{selectedImages.size > 1 ? 's' : ''}?
        </DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete the selected image{selectedImages.size > 1 ? 's' : ''}? This will
            permanently delete the original file{selectedImages.size > 1 ? 's' : ''}.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleDeleteCancel}>Cancel</Button>
          <Button onClick={handleDeleteConfirm} variant="contained" color="error">
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      <BulkTagDialog
        open={tagDialogOpen}
        count={selectedImages.size}
        noun="image"
        onClose={() => setTagDialogOpen(false)}
        onApply={handleBulkTagApply}
      />
      <BulkDateDialog
        open={dateDialogOpen}
        count={selectedImages.size}
        noun="image"
        onClose={() => setDateDialogOpen(false)}
        onApply={handleBulkDateApply}
      />
      <BulkAttributeDialog
        open={attrDialogOpen}
        mediaType="image"
        ids={Array.from(selectedImages)}
        count={selectedImages.size}
        gameKey={selectedCommonGameKey}
        onClose={() => setAttrDialogOpen(false)}
        onApplied={() => {
          fetchImages()
          setSelectedImages(new Set())
          setEditMode(false)
        }}
        alertHandler={setAlert}
      />
      <FacetFilterDrawer
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        mediaType="image"
        value={filterSpec}
        onChange={setFilterSpec}
        facets={searchFacets}
        total={filterOn ? searchTotal : null}
        loading={searchLoading}
      />
    </>
  )
}

export default ImageFeed
