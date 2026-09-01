import React from 'react'
import { Box } from '@mui/material'

/**
 * A live timeline group section that reports its rendered height back to
 * useTimelineLayout (via onMeasure) so the cache can replace the estimate.
 */
const TimelineGroupSection = ({ groupKey, onMeasure, children, sx }) => {
  const ref = React.useRef(null)

  React.useEffect(() => {
    const el = ref.current
    if (!el || !onMeasure) return undefined
    const report = () => onMeasure(groupKey, el.offsetHeight)
    report()
    const ro = new ResizeObserver(report)
    ro.observe(el)
    return () => ro.disconnect()
  }, [groupKey, onMeasure])

  return (
    <Box ref={ref} component="section" data-group-key={groupKey} sx={sx}>
      {children}
    </Box>
  )
}

export default TimelineGroupSection
