import React from 'react'
import ReactDOM from 'react-dom'
import { Box, Typography, Button, Chip } from '@mui/material'
import FilterAltIcon from '@mui/icons-material/FilterAlt'
import Select from 'react-select'
import { AttributeService } from '../services'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import SnackbarAlert from '../components/alert/SnackbarAlert'
import VideoCards from '../components/cards/VideoCards'
import ImageCards from '../components/cards/ImageCards'
import OutlinedIconButton from '../components/ui/OutlinedIconButton'
import { folderSelectTheme as selectFolderTheme } from '../common/reactSelectThemes'
import { getSetting, setSetting } from '../common/utils'
import FacetFilterDrawer, {
  buildEmptyFilter,
  isFilterActive,
  filterCount,
} from '../components/modal/FacetFilterDrawer'

const MEDIA_TABS = [
  { value: 'all', label: 'Everything' },
  { value: 'video', label: 'Videos' },
  { value: 'image', label: 'Images' },
]

const SORTS = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'longest', label: ' ↓ Length' },
  { value: 'shortest', label: '↑ Length' },
  { value: 'most_views', label: ' ↓ Views' },
  { value: 'least_views', label: '↑ Views' },
  { value: 'name_asc', label: 'Name A→Z' },
  { value: 'name_desc', label: 'Name Z→A' },
]

const PAGE = 60

const Browse = ({ authenticated, cardSize, searchText }) => {
  const [toolbarTarget, setToolbarTarget] = React.useState(null)
  const [filterOpen, setFilterOpen] = React.useState(false)
  const [filterSpec, setFilterSpec] = React.useState(buildEmptyFilter())
  const [mediaType, setMediaType] = React.useState(() => getSetting('browse_media') || 'all')
  const [sort, setSort] = React.useState(
    () => SORTS.find((s) => s.value === getSetting('browse_sort')) || SORTS[0],
  )
  const [items, setItems] = React.useState([])
  const [total, setTotal] = React.useState(0)
  const [facets, setFacets] = React.useState(null)
  const [loading, setLoading] = React.useState(true)
  const [loadingMore, setLoadingMore] = React.useState(false)
  const [offset, setOffset] = React.useState(0)
  const [alert, setAlert] = React.useState({ open: false })

  React.useEffect(() => {
    setToolbarTarget(document.getElementById('navbar-toolbar-extra'))
  }, [])

  const size = cardSize || 300
  const filterOn = isFilterActive(filterSpec)

  const runSearch = React.useCallback(
    (nextOffset = 0, append = false) => {
      if (append) setLoadingMore(true)
      else setLoading(true)
      AttributeService.search({
        media_type: mediaType,
        ...filterSpec,
        q: (searchText || '').replace(/#\w+/g, '').trim(),
        sort: sort.value,
        limit: PAGE,
        offset: nextOffset,
      })
        .then((r) => {
          const data = r.data || {}
          setTotal(data.total || 0)
          setFacets(data.facets || null)
          setItems((prev) => (append ? [...prev, ...(data.items || [])] : data.items || []))
          setOffset(nextOffset)
        })
        .catch(() => {
          setAlert({ open: true, type: 'error', message: 'Search failed.' })
          if (!append) setItems([])
        })
        .finally(() => {
          setLoading(false)
          setLoadingMore(false)
        })
    },
    [mediaType, filterSpec, sort, searchText],
  )

  // debounce spec / text changes
  React.useEffect(() => {
    const t = setTimeout(() => runSearch(0, false), 250)
    return () => clearTimeout(t)
  }, [runSearch])

  const changeMedia = (v) => {
    setMediaType(v)
    setSetting('browse_media', v)
  }
  const changeSort = (v) => {
    setSort(v)
    setSetting('browse_sort', v.value)
  }

  const videos = React.useMemo(
    () => items.filter((i) => i.media_type === 'video' || (!i.media_type && i.video_id)),
    [items],
  )
  const images = React.useMemo(
    () => items.filter((i) => i.media_type === 'image' || (!i.media_type && i.image_id)),
    [items],
  )
  const hasMore = items.length < total

  return (
    <>
      <SnackbarAlert severity={alert.type} open={alert.open} setOpen={(open) => setAlert({ ...alert, open })}>
        {alert.message}
      </SnackbarAlert>

      {toolbarTarget &&
        ReactDOM.createPortal(
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'nowrap', minWidth: 0 }}>
            <Box sx={{ minWidth: { xs: 130, sm: 160 } }}>
              <Select
                value={sort}
                options={SORTS}
                onChange={changeSort}
                styles={selectFolderTheme}
                menuPortalTarget={document.body}
                menuPosition="fixed"
                isSearchable={false}
              />
            </Box>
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
              {`Filters${filterOn ? ` (${filterCount(filterSpec)})` : ''}`}
            </OutlinedIconButton>
          </Box>,
          toolbarTarget,
        )}

      <Box sx={{ p: { xs: 1.5, sm: 3 } }}>
        {/* media-type tabs + result count */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
          {MEDIA_TABS.map((tab) => (
            <Chip
              key={tab.value}
              label={tab.label}
              onClick={() => changeMedia(tab.value)}
              sx={{
                fontWeight: 700,
                bgcolor: mediaType === tab.value ? '#2684FF' : '#FFFFFF12',
                color: 'white',
                '&:hover': { bgcolor: mediaType === tab.value ? '#1976D2' : '#FFFFFF22' },
              }}
            />
          ))}
          <Box sx={{ flex: 1 }} />
          <Typography sx={{ fontSize: 13, color: '#FFFFFF88' }}>
            {loading ? 'Searching…' : `${total} result${total === 1 ? '' : 's'}`}
            {filterOn ? ` · ${filterCount(filterSpec)} filter${filterCount(filterSpec) === 1 ? '' : 's'}` : ''}
          </Typography>
        </Box>

        {loading ? (
          <LoadingSpinner />
        ) : items.length === 0 ? (
          <Box sx={{ textAlign: 'center', py: 10 }}>
            <Typography sx={{ fontWeight: 700, fontSize: 20, color: 'white', mb: 0.5 }}>
              Nothing matches
            </Typography>
            <Typography sx={{ fontSize: 14, color: '#FFFFFF66', mb: 2 }}>
              {filterOn ? 'Try loosening the filters.' : 'Your library looks empty.'}
            </Typography>
            {filterOn && (
              <Button
                variant="outlined"
                onClick={() => setFilterSpec(buildEmptyFilter())}
                sx={{ color: 'white', borderColor: '#FFFFFF33' }}
              >
                Clear filters
              </Button>
            )}
          </Box>
        ) : (
          <>
            {videos.length > 0 && (
              <Box sx={{ mb: 4 }}>
                {mediaType === 'all' && (
                  <Typography sx={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#FFFFFF77', mb: 1.5 }}>
                    Videos <Box component="span" sx={{ color: '#FFFFFF44' }}>{videos.length}</Box>
                  </Typography>
                )}
                <VideoCards videos={videos} authenticated={authenticated} size={size} feedView />
              </Box>
            )}
            {images.length > 0 && (
              <Box sx={{ mb: 4 }}>
                {mediaType === 'all' && (
                  <Typography sx={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#FFFFFF77', mb: 1.5 }}>
                    Images <Box component="span" sx={{ color: '#FFFFFF44' }}>{images.length}</Box>
                  </Typography>
                )}
                <ImageCards images={images} authenticated={authenticated} size={size} feedView />
              </Box>
            )}

            {hasMore && (
              <Box sx={{ textAlign: 'center', pt: 1, pb: 4 }}>
                <Button
                  variant="outlined"
                  disabled={loadingMore}
                  onClick={() => runSearch(offset + PAGE, true)}
                  sx={{ color: 'white', borderColor: '#FFFFFF33', px: 4 }}
                >
                  {loadingMore ? 'Loading…' : `Load more (${total - items.length} left)`}
                </Button>
              </Box>
            )}
          </>
        )}
      </Box>

      <FacetFilterDrawer
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        mediaType={mediaType === 'image' ? 'image' : 'video'}
        value={filterSpec}
        onChange={setFilterSpec}
        facets={facets}
        total={filterOn ? total : null}
        loading={loading}
      />
    </>
  )
}

export default Browse
