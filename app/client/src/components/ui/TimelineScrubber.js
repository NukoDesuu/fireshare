import React from 'react'
import { Box, Typography, useMediaQuery } from '@mui/material'

/**
 * Immich-style date rail pinned to the right edge of a scroll container.
 *
 * Mechanic (mirrors immich web Scrubber.svelte):
 *  - rail segment heights are proportional to each month's REAL rendered pixel
 *    height in the feed (from useTimelineGeometry), not item count.
 *  - dragging maps the cursor's Y on the rail directly to `scrollEl.scrollTop`
 *    — continuous, follows the cursor, no month-snapping.
 *  - the thumb + current-month label are driven by the live scroll position.
 *
 * Props:
 *   scrollEl      - the scroll container element
 *   segments      - [{ key, label, year, isFirstOfYear, top, height }] (px, content-relative)
 *   contentHeight - total scrollable content height (px)
 *   maxScroll     - scrollHeight - clientHeight (px)
 *   scrollTop     - live scrollTop (px)
 *   topOffset     - px from viewport top where the rail starts (navbar/toolbar)
 *   bottomOffset  - px from viewport bottom
 */
const HOVER_LABEL_H = 30

const TimelineScrubber = ({
  scrollEl,
  segments,
  contentHeight,
  maxScroll,
  scrollTop,
  topOffset = 0,
  bottomOffset = 0,
}) => {
  const coarse = useMediaQuery('(pointer: coarse)')
  const railRef = React.useRef(null)
  const [dragging, setDragging] = React.useState(false)
  const [hoverY, setHoverY] = React.useState(null) // px within the rail track, or null
  const [railH, setRailH] = React.useState(() =>
    typeof window !== 'undefined' ? window.innerHeight - topOffset - bottomOffset : 800,
  )
  const idleTimerRef = React.useRef(null)
  const [scrolling, setScrolling] = React.useState(false)

  // rail pixel height — fall back to the viewport span so the maths are never
  // run against a zero/negative track height before the observer fires.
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

  // brief "scrolling" flag so the mobile rail/label shows while the feed moves
  React.useEffect(() => {
    setScrolling(true)
    clearTimeout(idleTimerRef.current)
    idleTimerRef.current = setTimeout(() => setScrolling(false), 900)
    return () => clearTimeout(idleTimerRef.current)
  }, [scrollTop])

  if (!segments || segments.length < 2 || !scrollEl || contentHeight <= 0) return null

  const PAD = coarse ? 24 : HOVER_LABEL_H
  const trackH = Math.max(1, railH - PAD * 2)
  const span = Math.max(1, maxScroll)

  // ---- mappings ----------------------------------------------------------
  // The rail track maps 1:1 onto the scrollable range: rail Y 0 == scrollTop 0,
  // rail Y trackH == scrollTop maxScroll. Segment boundaries are placed by
  // where you'd have to scroll to bring that month to the top (clamped to the
  // scrollable range — months in the last screenful pile at the bottom, same
  // as immich).
  const contentToRail = (contentPx) => (Math.min(span, Math.max(0, contentPx)) / span) * trackH
  const railToScroll = (railPx) => (Math.min(1, Math.max(0, railPx / trackH))) * maxScroll
  // which segment sits at a given scrollTop, and how far into it (0..1)
  const segmentAtScroll = (sy) => {
    for (const s of segments) {
      if (sy < s.top + s.height) {
        return { seg: s, pct: s.height > 0 ? Math.min(1, Math.max(0, (sy - s.top) / s.height)) : 0 }
      }
    }
    const last = segments[segments.length - 1]
    return { seg: last, pct: 1 }
  }

  // thumb position: follow the pointer while dragging (instant feedback),
  // otherwise track the live scroll position.
  const scrollRailY = contentToRail(scrollTop)
  const thumbRailY = dragging && hoverY != null ? hoverY : scrollRailY
  const current = segmentAtScroll(scrollTop)

  // preview (while hovering/dragging) — map the pointer straight to a scrollTop,
  // then read back which month that lands on
  const previewScroll = hoverY != null ? railToScroll(hoverY) : scrollTop
  const preview = segmentAtScroll(previewScroll)
  const bubbleY = hoverY != null ? hoverY : scrollRailY

  // ---- interaction -------------------------------------------------------
  const railYFromClient = (clientY) => {
    const r = railRef.current.getBoundingClientRect()
    return Math.min(trackH, Math.max(0, clientY - r.top - PAD))
  }
  const applyScroll = (clientY) => {
    const y = railYFromClient(clientY)
    setHoverY(y)
    scrollEl.scrollTop = railToScroll(y)
  }

  const onPointerDown = (e) => {
    e.preventDefault()
    railRef.current.setPointerCapture?.(e.pointerId)
    setDragging(true)
    applyScroll(e.clientY)
  }
  const onPointerMove = (e) => {
    if (dragging) {
      applyScroll(e.clientY)
    } else if (e.buttons === 0) {
      setHoverY(railYFromClient(e.clientY))
    }
  }
  const endDrag = (e) => {
    railRef.current.releasePointerCapture?.(e.pointerId)
    setDragging(false)
    setHoverY(null)
  }

  // ---- year tick labels (dedupe, keep min spacing) -----------------------
  const yearTicks = []
  let lastTickRailY = -Infinity
  let lastYear = null
  for (const s of segments) {
    if (s.year != null && s.year !== lastYear) {
      lastYear = s.year
      const railY = contentToRail(s.top)
      if (railY - lastTickRailY >= 16) {
        yearTicks.push({ year: s.year, railY })
        lastTickRailY = railY
      }
    }
  }

  const active = dragging || hoverY != null
  const hitWidth = coarse ? 44 : 32
  const showMobileRail = coarse && (active || scrolling)
  const showLabel = active || (coarse && scrolling)

  return (
    <Box
      sx={{
        position: 'fixed',
        right: 0,
        top: topOffset,
        bottom: bottomOffset,
        width: dragging ? '100vw' : coarse ? (showMobileRail ? 44 : 0) : hitWidth,
        zIndex: 20,
        touchAction: 'none',
        userSelect: 'none',
        transition: 'width 0.15s ease',
        opacity: coarse ? 1 : active || scrolling ? 1 : 0.75,
        '&:hover': { opacity: 1 },
      }}
    >
      {/* Date bubble */}
      {showLabel && (preview.seg || current.seg) && (
        <Box
          sx={{
            position: 'absolute',
            right: coarse ? 46 : hitWidth + 6,
            top: `calc(${topOffset ? 0 : 0}px + ${bubbleY + PAD - HOVER_LABEL_H / 2}px)`,
            px: 1.25,
            py: 0.5,
            borderRadius: '6px',
            bgcolor: '#0b132b',
            border: '1px solid #FFFFFF22',
            boxShadow: '0 6px 20px #00000099',
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
          }}
        >
          <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'white' }}>
            {(hoverY != null ? preview.seg : current.seg)?.label}
          </Typography>
        </Box>
      )}

      {/* Rail hit area */}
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
          width: coarse ? 44 : hitWidth,
          cursor: 'row-resize',
        }}
      >
        {/* Track line */}
        <Box
          sx={{
            position: 'absolute',
            right: coarse ? 8 : 6,
            top: PAD,
            height: trackH,
            width: active ? 4 : 3,
            borderRadius: 4,
            bgcolor: coarse ? (showMobileRail ? '#FFFFFF33' : 'transparent') : active ? '#FFFFFF40' : '#FFFFFF2A',
            transition: 'background-color 0.15s ease, width 0.15s ease',
          }}
        />

        {/* Year ticks (desktop) */}
        {!coarse &&
          yearTicks.map((t) => (
            <Typography
              key={t.year}
              sx={{
                position: 'absolute',
                right: hitWidth + 2,
                top: PAD + t.railY - 7,
                fontSize: 10,
                fontWeight: 700,
                color: '#FFFFFF66',
                fontFamily: 'monospace',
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
            right: coarse ? 2 : 1,
            top: PAD + thumbRailY - (dragging ? 11 : 7),
            width: dragging ? 12 : coarse ? 10 : 9,
            height: dragging ? 22 : coarse ? 40 : 16,
            borderRadius: coarse ? '999px 0 0 999px' : 3,
            bgcolor: '#2684FF',
            boxShadow: '0 0 0 3px rgba(38,132,255,0.22)',
            transition: dragging ? 'none' : 'top 0.08s linear',
            opacity: coarse && !showMobileRail ? 0 : 1,
          }}
        />
      </Box>
    </Box>
  )
}

export default TimelineScrubber
