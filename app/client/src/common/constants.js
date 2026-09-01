export const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'most_views', label: ' ↓ Views' },
  { value: 'least_views', label: '↑ Views' },
  { value: 'name_asc', label: 'Name A→Z' },
  { value: 'name_desc', label: 'Name Z→A' },
]

// Extra sort options that only make sense for video feeds (images have no duration).
export const VIDEO_SORT_OPTIONS = [
  ...SORT_OPTIONS,
  { value: 'longest', label: ' ↓ Length' },
  { value: 'shortest', label: '↑ Length' },
]

export const AUTH_REQUIRED_PAGES = ['/', '/settings']
