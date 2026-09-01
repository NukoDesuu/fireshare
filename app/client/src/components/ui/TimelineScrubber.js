import React from 'react'
import { Box, Typography, useMediaQuery } from '@mui/material'

/**
 * Immich-style date rail pinned to the right edge of a scroll container.
 *
 * Geometry comes from useTimelineLayout (estimated stacked offsets), so it's
 * stable even though far-off month groups aren't mounted. The rail maps 1:1
 * onto the scroll range; dragging sets scrollTop continuously (no month-snap).
 *
 * Props:
 *   layout        - [{ key, label, shortLabel, year, month, top, height }]
 *   contentHeight - total (estimated) scrollable content height, px
 *   maxScroll     - contentHeight - viewport height, px
 *   scrollTop     - live scrollTop, px
 *   onScrollTo(px)- jump the feed to an absolute offset
 *   topOffset     - px from viewport top where the rail starts
 *   bottomOffset  - px from viewport bottom
 */
const DESKTOP_PAD_TOP = 26
const DESKTOP_PAD_BOTTOM = 12
const MOBILE_PAD = 24
const MIN_DOT_GAP = 9
const MIN_YEAR_GAP = 22

const TimelineScrubber = ({
  layout,
  contentHeight,
  maxScroll,
  scrollTop,
  onScrollTo,
  topOffset = 0,
  bottomOffset = 0,
}) => {
  const coarse = useMediaQuery('(pointer: coarse)')
  const railRef = React.useRef(null)
  const [dragging, setDragging] = React.useState(false)
  const [hoverY, setHoverY] = React.useState(null)
  const [railH, setRailH] = React.useState(() =>
    typeof window !== 'undefined' ? window.innerHeight - topOffset - bottomOffset : 800,
  )
  const [scrolling, setScrolling] = React.useState(false)
  const idleRef = React.useRef(null)

  React.useEffect(() => {
    const el = railRef.current
    if (!el) return undefined
    const apply = () => {
      const h = el.getBoundingClientRect().height
      if (h > 0) setRailH(h)
    }
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(el)
    window.addEventListener('resize', apply)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', apply)
    }
  }, [topOffset, bottomOffset])

  React.useEffect(() => {
    setScrolling(true)
    clearTimeout(idleRef.current)
    idleRef.current = setTimeout(() => setScrolling(false), 900)
    return () => clearTimeout(idleRef.current)
  }, [scrollTop])

  if (!layout || layout.length < 2 || contentHeight <= 0) return null

  const PAD_TOP = coarse ? MOBILE_PAD : DESKTOP_PAD_TOP
  const PAD_BOTTOM = coarse ? MOBILE_PAD : DESKTOP_PAD_BOTTOM
  const trackH = Math.max(1, railH - PAD_TOP - PAD_BOTTOM)
  const span = Math.max(1, maxScroll)

  // scroll offset (px)  <->  rail Y (px, within the padded track)
  const offsetToRail = (px) => (Math.min(span, Math.max(0, px)) / span) * trackH
  const railToOffset = (y) => (Math.min(1, Math.max(0, y / trackH))) * maxScroll

  // which month is at a given scroll offset
  const monthAtOffset = (px) => {
    for (const g of layout) {
      if (px < g.top + g.height) return g
    }
    return layout[layout.length - 1]
  }

  const scrollRailY = offsetToRail(scrollTop)
  const thumbRailY = dragging && hoverY != null ? hoverY : scrollRailY
  const previewMonth = monthAtOffset(hoverY != null ? railToOffset(hoverY) : scrollTop)

  // ---- interaction ------------------------------------------------------
  const railYFromClient = (clientY) => {
    const r = railRef.current.getBoundingClientRect()
    return Math.min(trackH, Math.max(0, clientY - r.top - PAD_TOP))
  }
  const apply = (clientY) => {
    const y = railYFromClient(clientY)
    setHoverY(y)
    onScrollTo?.(railToOffset(y))
  }
  const onPointerDown = (e) => {
    e.preventDefault()
    railRef.current.setPointerCapture?.(e.pointerId)
    setDragging(true)
    apply(e.clientY)
  }
  const onPointerMove = (e) => {
    if (dragging) apply(e.clientY)
    else if (e.buttons === 0) setHoverY(railYFromClient(e.clientY))
  }
  const endDrag = (e) => {
    railRef.current.releasePointerCapture?.(e.pointerId)
    setDragging(false)
    setHoverY(null)
  }

  // ---- dots (one per month, thinned when dense) + year labels ----------
  const dots = []
  const years = []
  let lastDotY = -Infinity
  let lastYearY = -Infinity
  let lastYear = null
  for (const g of layout) {
    const y = offsetToRail(g.top)
    if (y - lastDotY >= MIN_DOT_GAP) {
      dots.push(y)
      lastDotY = y
    }
    if (g.year != null && g.year !== lastYear && y - lastYearY >= MIN_YEAR_GAP) {
      years.push({ year: g.year, y })
      lastYearY = y
      lastYear = g.year
    }
    if (g.year != null) lastYear = g.year
  }

  const active = dragging || hoverY != null
  const showBubble = active || (coarse && scrolling)
  const bubbleY = (hoverY != null ? hoverY : scrollRailY) + PAD_TOP
  const hitWidth = coarse ? 44 : 30
  const idleOpacity = coarse ? (scrolling ? 1 : 0) : scrolling ? 1 : 0.85

  return (
    <Box
      sx={{
        position: 'fixed',
        right: 0,
        top: topOffset,
        bottom: bottomOffset,
        width: dragging ? '100vw' : hitWidth,
        zIndex: 20,
        touchAction: 'none',
        userSelect: 'none',
        opacity: active ? 1 : idleOpacity,
        transition: 'opacity 0.2s ease',
        '&:hover': { opacity: 1 },
      }}
    >
      {/* Date bubble — pill with a blue left border, at the cursor/thumb */}
      {showBubble && previewMonth && (
        <Box
          sx={{
            position: 'absolute',
            right: hitWidth + 4,
            top: bubbleY - 15,
            display: 'flex',
            alignItems: 'center',
            height: 30,
            px: 1.25,
            borderRadius: '4px',
            borderLeft: '3px solid #2684FF',
            bgcolor: '#0d1b2e',
            boxShadow: '0 4px 16px rgba(0,0,0,0.45)',
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
          }}
        >
          <Typography sx={{ fontSize: 12.5, fontWeight: 600, color: 'white' }}>
            {previewMonth.shortLabel}
          </Typography>
        </Box>
      )}

      {/* Hit area */}
      <Box
        ref={railRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={() => !dragging && setHoverY(null)}
        onPointerEnter={(e) => !dragging && setHoverY(railYFromClient(e.clientY))}
        sx={{
          position: 'absolute',
          right: 0,
          top: 0,
          bottom: 0,
          width: hitWidth,
          cursor: 'row-resize',
        }}
      >
        {/* Month dots */}
        {!coarse &&
          dots.map((y, i) => (
            <Box
              key={i}
              sx={{
                position: 'absolute',
                right: 8,
                top: PAD_TOP + y - 1.5,
                width: 3,
                height: 3,
                borderRadius: '50%',
                bgcolor: active ? '#FFFFFF66' : '#FFFFFF3A',
              }}
            />
          ))}

        {/* Year labels */}
        {!coarse &&
          years.map((t) => (
            <Typography
              key={t.year}
              sx={{
                position: 'absolute',
                right: 16,
                top: PAD_TOP + t.y - 7,
                fontSize: 11,
                fontWeight: 600,
                fontFamily: 'monospace',
                color: active ? '#FFFFFF99' : '#FFFFFF66',
                pointerEvents: 'none',
              }}
            >
              {t.year}
            </Typography>
          ))}

        {/* Thumb */}
        <Box
          sx={{
            position: 'absolute',
            right: coarse ? 0 : 3,
            top: PAD_TOP + thumbRailY - (dragging ? 1.5 : 1),
            width: coarse ? 6 : dragging ? 14 : 10,
            height: dragging ? 3 : 2,
            borderRadius: 2,
            bgcolor: '#2684FF',
            boxShadow: dragging ? '0 0 0 4px rgba(38,132,255,0.25)' : 'none',
            transition: dragging ? 'none' : 'top 0.06s linear',
          }}
        />
        {/* mobile: fat handle */}
        {coarse && (scrolling || active) && (
          <Box
            sx={{
              position: 'absolute',
              right: 0,
              top: PAD_TOP + thumbRailY - 22,
              width: 8,
              height: 44,
              borderRadius: '999px 0 0 999px',
              bgcolor: '#2684FF',
            }}
          />
        )}
      </Box>
    </Box>
  )
}

export default TimelineScrubber
