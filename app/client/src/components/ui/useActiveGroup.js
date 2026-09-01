import React from 'react'

/**
 * Track which media group is currently at the top of the scroll area.
 *
 * Each group section must carry `data-group-key="<key>"`. Pass the scroll
 * container element (or null for window). Returns:
 *   { activeKey, suppressWhile }
 * `suppressWhile(promiseOrMs)` mutes the observer for a beat so a programmatic
 * scroll doesn't fight the rail thumb.
 */
export default function useActiveGroup(scrollEl, groupKeys) {
  const enabled = groupKeys.length >= 2
  const [activeKey, setActiveKey] = React.useState(groupKeys[0])
  const mutedUntilRef = React.useRef(0)
  const visibleRef = React.useRef(new Map())

  React.useEffect(() => {
    // keep active valid if the group list changed
    if (groupKeys.length && !groupKeys.includes(activeKey)) {
      setActiveKey(groupKeys[0])
    }
  }, [groupKeys, activeKey])

  React.useEffect(() => {
    if (!enabled) return undefined
    const root = scrollEl || null
    let io = null
    let rafId = null
    let tries = 0

    const attach = () => {
      const sections = (root || document).querySelectorAll('[data-group-key]')
      if (!sections.length) {
        // give the grouped render a few frames to mount, then stop retrying
        if (tries++ > 90) return
        rafId = requestAnimationFrame(attach)
        return
      }
      io = makeObserver()
      sections.forEach((s) => io.observe(s))
    }

    const makeObserver = () =>
      new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const key = e.target.getAttribute('data-group-key')
          if (e.isIntersecting) visibleRef.current.set(key, e.boundingClientRect.top)
          else visibleRef.current.delete(key)
        }
        if (Date.now() < mutedUntilRef.current) return
        // the visible section whose top is closest to (but not far below) the
        // container top is the "current" one
        let best = null
        let bestTop = Infinity
        for (const [key, top] of visibleRef.current) {
          if (top <= bestTop) {
            bestTop = top
            best = key
          }
        }
        if (best) setActiveKey(best)
      },
      {
        root,
        // a thin band near the top of the container
        rootMargin: '0px 0px -80% 0px',
        threshold: [0, 1],
      },
    )

    visibleRef.current.clear()
    attach()
    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      io?.disconnect()
    }
    // re-run when the set of sections changes
  }, [enabled, scrollEl, groupKeys.join('|')])

  const suppressWhile = React.useCallback((arg) => {
    const ms = typeof arg === 'number' ? arg : 600
    mutedUntilRef.current = Date.now() + ms
    if (arg && typeof arg.then === 'function') {
      arg.finally(() => {
        mutedUntilRef.current = Date.now() + 150
      })
    }
  }, [])

  return { activeKey, setActiveKey, suppressWhile }
}
