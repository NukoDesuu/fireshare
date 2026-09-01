import React from 'react'

/**
 * Resolve the two things every timeline view needs:
 *   - scrollEl : the #main-scroll container
 *   - railTop  : the viewport Y where the date rail should start, i.e. just
 *                below the fixed AppBar (the rail is position:fixed, and
 *                #main-scroll sits *behind* the AppBar, so its own top is 0-ish).
 */
export default function useTimelineAnchor() {
  const [scrollEl, setScrollEl] = React.useState(null)
  const [railTop, setRailTop] = React.useState(64)

  React.useEffect(() => {
    const el = document.getElementById('main-scroll') || null
    setScrollEl(el)

    const measure = () => {
      const bar = document.querySelector('header.MuiAppBar-root')
      const extra = document.getElementById('navbar-toolbar-extra')
      let top = 64
      if (bar) top = Math.round(bar.getBoundingClientRect().bottom)
      else if (extra) top = Math.round(extra.getBoundingClientRect().bottom + 8)
      else if (el) top = Math.round(el.getBoundingClientRect().top)
      setRailTop(Math.max(0, top))
    }
    measure()
    // the AppBar height / demo banner can change; recheck on resize + a beat later
    window.addEventListener('resize', measure)
    const t = setTimeout(measure, 300)
    return () => {
      window.removeEventListener('resize', measure)
      clearTimeout(t)
    }
  }, [])

  return { scrollEl, railTop }
}
