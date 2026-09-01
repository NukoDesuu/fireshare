import React from 'react'
import { Box, Typography, useMediaQuery } from '@mui/material'

/**
 * Immich-style date rail pinned to the right edge of a scroll container.
 *
 * Position on the rail is COUNT-proportional: a group's slice of the rail equals
 * its slice of the total item count. Dragging to 50% lands on the median item.
 *
 * Props:
 *   groups        - from useMediaGroups (each { key, label, year, startIndex, count, isFirstOfYear })
 *   totalItems    - number
 *   activeKey     - key of the group currently on screen (drives the thumb)
 *   onSeek(key)   - called on click / drag with the target group key
 *   topOffset     - px from the top of the viewport the rail should start (navbar)
 *   bottomOffset  - px from the bottom
 */
const TimelineScrubber = ({
  groups,
  totalItems,
  activeKey,
  onSeek,
  topOffset = 0,
  bottomOffset = 0,
}) => {
  const coarse = useMediaQuery('(pointer: coarse)')
  const railRef = React.useRef(null)
  const [hoverFrac, setHoverFrac] = React.useState(null) // 0..1 while pointer on rail
  const [dragging, setDragging] = React.useState(false)

  if (!groups || groups.length < 2 || totalItems < 1) return null

  // fraction (0..1) -> group
  const groupAtFraction = (frac) => {
    const target = Math.min(totalItems - 1, Math.max(0, Math.round(frac * totalItems)))
    // last group whose startIndex <= target
    let g = groups[0]
    for (const cand of groups) {
      if (cand.startIndex <= target) g = cand
      else break
    }
    return g
  }

  const fractionOfGroupStart = (g) => g.startIndex / totalItems

  const activeGroup = groups.find((g) => g.key === activeKey) || groups[0]
  const thumbFrac =
    dragging || hoverFrac != null ? hoverFrac ?? 0 : fractionOfGroupStart(activeGroup)

  const previewGroup =
    hoverFrac != null || dragging ? groupAtFraction(hoverFrac ?? 0) : activeGroup

  const fracFromEvent = (clientY) => {
    const rail = railRef.current
    if (!rail) return 0
    const r = rail.getBoundingClientRect()
    return Math.min(1, Math.max(0, (clientY - r.top) / r.height))
  }

  const commitSeek = (frac) => {
    const g = groupAtFraction(frac)
    if (g) onSeek?.(g.key)
  }

  const handlePointerDown = (e) => {
    e.preventDefault()
    railRef.current?.setPointerCapture?.(e.pointerId)
    setDragging(true)
    const f = fracFromEvent(e.clientY)
    setHoverFrac(f)
    commitSeek(f)
  }
  const handlePointerMove = (e) => {
    if (!dragging && e.buttons === 0) {
      setHoverFrac(fracFromEvent(e.clientY))
      return
    }
    if (dragging) {
      const f = fracFromEvent(e.clientY)
      setHoverFrac(f)
      commitSeek(f)
    }
  }
  const endDrag = (e) => {
    railRef.current?.releasePointerCapture?.(e.pointerId)
    setDragging(false)
    if (!coarse) setHoverFrac(null)
    else setHoverFrac(null)
  }

  // Year tick labels — one per distinct year, placed at that year's first group.
  const yearTicks = []
  let lastYear = null
  for (const g of groups) {
    if (g.year != null && g.year !== lastYear) {
      lastYear = g.year
      yearTicks.push({ year: g.year, frac: fractionOfGroupStart(g) })
    }
  }

  const hitWidth = coarse ? 44 : 28

  return (
    <Box
      sx={{
        position: 'fixed',
        right: 0,
        top: topOffset,
        bottom: bottomOffset,
        width: hitWidth,
        zIndex: 20,
        display: 'flex',
        justifyContent: 'flex-end',
        touchAction: 'none',
        userSelect: 'none',
        opacity: dragging || hoverFrac != null ? 1 : 0.55,
        transition: 'opacity 0.15s ease',
        '&:hover': { opacity: 1 },
      }}
    >
      {/* Preview / active bubble */}
      {(dragging || hoverFrac != null) && previewGroup && (
        <Box
          sx={{
            position: 'absolute',
            right: hitWidth + 6,
            top: `calc(${(hoverFrac ?? thumbFrac) * 100}% - 14px)`,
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
            {previewGroup.key === 'no-date' ? 'No date' : previewGroup.label}
          </Typography>
        </Box>
      )}

      {/* Rail hit area */}
      <Box
        ref={railRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerLeave={() => !dragging && setHoverFrac(null)}
        onPointerEnter={(e) => !dragging && setHoverFrac(fracFromEvent(e.clientY))}
        sx={{
          position: 'relative',
          width: hitWidth,
          height: '100%',
          cursor: 'ns-resize',
        }}
      >
        {/* Visible track line */}
        <Box
          sx={{
            position: 'absolute',
            right: coarse ? 6 : 4,
            top: 0,
            bottom: 0,
            width: 3,
            borderRadius: 3,
            bgcolor: '#FFFFFF1F',
          }}
        />

        {/* Year tick labels */}
        {yearTicks.map((t) => (
          <Typography
            key={t.year}
            sx={{
              position: 'absolute',
              right: hitWidth + 2,
              top: `calc(${t.frac * 100}% - 7px)`,
              fontSize: 10,
              fontWeight: 700,
              color: '#FFFFFF66',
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
            top: `calc(${thumbFrac * 100}% - ${dragging ? 10 : 6}px)`,
            width: dragging ? 11 : 9,
            height: dragging ? 20 : 14,
            borderRadius: 3,
            bgcolor: '#2684FF',
            boxShadow: '0 0 0 3px rgba(38,132,255,0.25)',
            transition: dragging ? 'none' : 'top 0.12s ease, height 0.12s ease',
          }}
        />
      </Box>
    </Box>
  )
}

export default TimelineScrubber
