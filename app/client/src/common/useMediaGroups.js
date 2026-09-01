import React from 'react'

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const NO_DATE_KEY = 'no-date'

/**
 * Pull a naive Y-M out of a date value without any timezone math. Dates in this
 * app are stored as naive local ISO strings (see the modal DateField comments),
 * so we slice the string rather than round-tripping through Date().
 */
const parseYearMonth = (val) => {
  if (!val) return null
  const s = String(val)
  const m = s.match(/^(\d{4})-(\d{2})/)
  if (!m) {
    const d = new Date(s)
    if (Number.isNaN(d.getTime())) return null
    return { year: d.getFullYear(), month: d.getMonth() + 1 }
  }
  return { year: Number(m[1]), month: Number(m[2]) }
}

/**
 * Group an already-sorted list of media into month buckets.
 *
 * @param {Array} items - the list, ALREADY sorted the way it will render
 * @param {(item) => string|null} getDate - date accessor
 * @returns {{
 *   groups: Array<{
 *     key, label, shortLabel, year, month, items, startIndex, count, isFirstOfYear
 *   }>,
 *   hasDates: boolean,
 * }}
 */
export default function useMediaGroups(items, getDate) {
  return React.useMemo(() => {
    const list = Array.isArray(items) ? items : []
    const groups = []
    let cur = null
    let seenYear = null
    let anyDated = false

    list.forEach((item, index) => {
      const ym = parseYearMonth(getDate(item))
      const key = ym ? `${ym.year}-${String(ym.month).padStart(2, '0')}` : NO_DATE_KEY
      if (ym) anyDated = true

      if (!cur || cur.key !== key) {
        const isFirstOfYear = ym ? ym.year !== seenYear : false
        if (ym) seenYear = ym.year
        cur = {
          key,
          label: ym ? `${MONTH_NAMES[ym.month - 1]} ${ym.year}` : 'No date',
          shortLabel: ym ? `${MONTH_ABBR[ym.month - 1]} ${ym.year}` : 'No date',
          year: ym ? ym.year : null,
          month: ym ? ym.month : null,
          items: [],
          startIndex: index,
          count: 0,
          isFirstOfYear,
        }
        groups.push(cur)
      }
      cur.items.push(item)
      cur.count += 1
    })

    return { groups, hasDates: anyDated }
  }, [items, getDate])
}

/**
 * Estimate the rendered pixel height of a group so the feed can reserve space
 * for groups that aren't mounted yet.
 */
export const estimateGroupHeight = (group, { columns, cardHeight, gap, headerHeight }) => {
  const cols = Math.max(1, columns)
  const rows = Math.max(1, Math.ceil(group.count / cols))
  return headerHeight + rows * (cardHeight + gap) + (group.isFirstOfYear ? 56 : 0)
}
