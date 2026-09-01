import React from 'react'

/**
 * Measure the on-screen geometry of the grouped feed so the scrubber can map
 * rail position <-> scroll position the way Immich does (by real pixel heights,
 * not item counts).
 *
 * Returns, for the scroll container `scrollEl`:
 *   segments : [{ key, label, year, top, height }]  (top/height in px, content-relative)
 *   contentHeight : total scrollable content height (px)
 *   maxScroll     : scrollHeight - clientHeight
 *   scrollTop     : live scrollTop (throttled to rAF)
 *   remeasure()   : force a re-measure
 *
 * `deps` should change whenever the feed content/layout changes (item list,
 * card size, column count, visibleCount…).
 */
export default function useTimelineGeometry(scrollEl, groups, deps = []) {
  const [geo, setGeo] = React.useState({ segments: [], contentHeight: 0, maxScroll: 0 })
  const [scrollTop, setScrollTop] = React.useState(0)
  const rafRef = React.useRef(0)

  const measure = React.useCallback(() => {
    if (!scrollEl) return
    const contentHeight = scrollEl.scrollHeight
    const maxScroll = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight)
    const sections = scrollEl.querySelectorAll('[data-group-key]')
    const segments = []
    sections.forEach((el) => {
      const key = el.getAttribute('data-group-key')
      const g = groups.find((x) => x.key === key)
      // offsetTop is relative to the offsetParent; walk up to the scroll container
      let top = 0
      let node = el
      while (node && node !== scrollEl) {
        top += node.offsetTop
        node = node.offsetParent
      }
      segments.push({
        key,
        label: g?.label ?? key,
        year: g?.year ?? null,
        isFirstOfYear: g?.isFirstOfYear ?? false,
        top,
        height: el.offsetHeight,
      })
    })
    setGeo({ segments, contentHeight, maxScroll })
  }, [scrollEl, groups])

  // Measure after layout settles, and whenever deps change.
  React.useEffect(() => {
    if (!scrollEl) return undefined
    let raf1 = requestAnimationFrame(() => {
      const raf2 = requestAnimationFrame(measure)
      rafRef.current = raf2
    })
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(rafRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measure, ...deps])

  // Re-measure on container resize (window resize, sidebar toggle, images loading).
  React.useEffect(() => {
    if (!scrollEl || typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = requestAnimationFrame(measure)
    })
    ro.observe(scrollEl)
    // also observe the direct content wrapper if present
    const content = scrollEl.querySelector('[data-timeline-content]')
    if (content) ro.observe(content)
    return () => ro.disconnect()
  }, [scrollEl, measure])

  // Track scroll position (rAF-throttled).
  React.useEffect(() => {
    if (!scrollEl) return undefined
    let ticking = false
    const onScroll = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        setScrollTop(scrollEl.scrollTop)
        ticking = false
      })
    }
    setScrollTop(scrollEl.scrollTop)
    scrollEl.addEventListener('scroll', onScroll, { passive: true })
    return () => scrollEl.removeEventListener('scroll', onScroll)
  }, [scrollEl])

  return { ...geo, scrollTop, remeasure: measure }
}
