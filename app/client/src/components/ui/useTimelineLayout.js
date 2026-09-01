import React from 'react'
import { estimateGroupHeight } from '../../common/useMediaGroups'

/**
 * Virtualise a grouped media feed by month.
 *
 * Each group gets an ESTIMATED height (rows * card height) so the total scroll
 * height and every group's top offset are known before anything renders. Only
 * groups whose estimated span is within `overscan` px of the viewport actually
 * render their cards; the rest are empty spacers.
 *
 * @param scrollEl  the scroll container (#main-scroll) or null when the timeline is off
 * @param groups    from useMediaGroups
 * @param opts      { cardWidth, cardAspect (h/w), gap, headerHeight, overscan }
 * @returns {
 *   layout: [{ ...group, top, height, live }],
 *   contentHeight, maxScroll, scrollTop,
 *   columns, cardHeight,
 *   scrollToGroup(key, pct?), scrollToOffset(px),
 * }
 */
export default function useTimelineLayout(scrollEl, groups, opts) {
  const {
    cardWidth = 300,
    cardAspect = 0.62, // masonry-ish default; overridden per feed
    gap = 8,
    headerHeight = 44,
    overscan = 0.75,
  } = opts || {}

  const [viewport, setViewport] = React.useState({ width: 0, height: 0 })
  const [scrollTop, setScrollTop] = React.useState(0)

  // viewport size
  React.useEffect(() => {
    if (!scrollEl) return undefined
    const apply = () =>
      setViewport({ width: scrollEl.clientWidth, height: scrollEl.clientHeight })
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(scrollEl)
    return () => ro.disconnect()
  }, [scrollEl])

  // Scroll position — two signals, deliberately decoupled:
  //  - scrollTop: for the rail thumb, rAF-throttled (needs to feel live).
  //  - windowTop: for deciding which groups are live; only updates when the
  //    scroll has moved a meaningful fraction of the viewport, so the
  //    (expensive) windowed layout doesn't re-derive every frame.
  const [windowTop, setWindowTop] = React.useState(0)
  const windowTopRef = React.useRef(0)
  React.useEffect(() => {
    if (!scrollEl) return undefined
    let ticking = false
    const onScroll = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        const t = scrollEl.scrollTop
        setScrollTop(t)
        const threshold = Math.max(150, (scrollEl.clientHeight || 800) * 0.25)
        if (Math.abs(t - windowTopRef.current) > threshold) {
          windowTopRef.current = t
          setWindowTop(t)
        }
        ticking = false
      })
    }
    const t0 = scrollEl.scrollTop
    setScrollTop(t0)
    windowTopRef.current = t0
    setWindowTop(t0)
    scrollEl.addEventListener('scroll', onScroll, { passive: true })
    return () => scrollEl.removeEventListener('scroll', onScroll)
  }, [scrollEl])

  const columns = React.useMemo(() => {
    if (!viewport.width) return 3
    return Math.max(1, Math.floor((viewport.width + gap) / (cardWidth + gap)))
  }, [viewport.width, cardWidth, gap])

  const cardHeight = React.useMemo(() => {
    if (!viewport.width) return Math.round(cardWidth * cardAspect)
    const colW = (viewport.width - gap * (columns - 1)) / columns
    return Math.round(colW * cardAspect)
  }, [viewport.width, columns, cardWidth, cardAspect, gap])

  // Cache of measured heights for groups we've rendered, keyed by group key.
  // Once a group has been live we trust its real height over the estimate,
  // which keeps the scroll height (and the rail) from shifting as groups
  // mount/unmount.
  const measuredRef = React.useRef(new Map())
  const [measuredVersion, bumpMeasured] = React.useReducer((n) => n + 1, 0)

  const recordHeight = React.useCallback((key, h) => {
    if (!h) return
    const prev = measuredRef.current.get(key)
    if (prev == null || Math.abs(prev - h) > 2) {
      measuredRef.current.set(key, h)
      bumpMeasured()
    }
  }, [])

  // reset the cache when the grouping identity changes (new sort / list)
  const groupsKey = groups.map((g) => g.key).join('|')
  React.useEffect(() => {
    measuredRef.current = new Map()
    bumpMeasured()
  }, [groupsKey, columns])

  // estimated / measured stacked layout
  const base = React.useMemo(() => {
    let top = 0
    const rows = groups.map((g) => {
      const measured = measuredRef.current.get(g.key)
      const height =
        measured != null
          ? measured
          : estimateGroupHeight(g, { columns, cardHeight, gap, headerHeight })
      const row = { group: g, top, height }
      top += height
      return row
    })
    return { rows, contentHeight: top }
    // measuredVersion drives re-derivation when the cache updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, columns, cardHeight, gap, headerHeight, measuredVersion])

  const vh = viewport.height || 800
  // `layout` re-derives only when the coarse windowTop moves — not per frame.
  const layout = React.useMemo(() => {
    const lo = windowTop - overscan * vh
    const hi = windowTop + vh + overscan * vh
    return base.rows.map(({ group, top, height }) => ({
      ...group,
      top,
      height,
      live: top < hi && top + height > lo,
    }))
  }, [base.rows, windowTop, vh, overscan])

  const contentHeight = base.contentHeight
  const maxScroll = Math.max(0, contentHeight - vh)

  const scrollToOffset = React.useCallback(
    (px) => {
      if (!scrollEl) return
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      scrollEl.scrollTo({ top: Math.max(0, Math.min(px, scrollEl.scrollHeight)), behavior: reduce ? 'auto' : 'auto' })
    },
    [scrollEl],
  )

  const scrollToGroup = React.useCallback(
    (key, pct = 0) => {
      const row = base.rows.find((r) => r.group.key === key)
      if (!row) return
      scrollToOffset(row.top + row.height * pct)
    },
    [base.rows, scrollToOffset],
  )

  return {
    layout,
    contentHeight,
    maxScroll,
    scrollTop,
    columns,
    cardHeight,
    scrollToGroup,
    scrollToOffset,
    recordHeight,
  }
}
