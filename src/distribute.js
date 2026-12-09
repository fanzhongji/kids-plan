// "按天分个数"：items = [{ title, days: [] }]，直接改 items 里的 days

/** 把还没分配日期的第一件作业放到 day，返回放进去的那件；都分完了返回 null */
export function assignNext(items, day) {
  const it = items.find((x) => x.days.length === 0)
  if (!it) return null
  it.days.push(day)
  return it
}

/** 从 day 拿走最后放进去的一件作业，让它回到"还没分"；day 上没有返回 null */
export function unassignLast(items, day) {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i]
    const k = it.days.indexOf(day)
    if (k !== -1) {
      it.days.splice(k, 1)
      return it
    }
  }
  return null
}

/** 批量加作业时的名字：作业 1、作业 2……接着已有的编号往下排 */
export function nextNumberedTitles(items, n, prefix = '作业 ') {
  let max = 0
  for (const it of items) {
    const m = it.title.startsWith(prefix) && /^\d+$/.test(it.title.slice(prefix.length))
    if (m) max = Math.max(max, Number(it.title.slice(prefix.length)))
  }
  return Array.from({ length: n }, (_, i) => `${prefix}${max + i + 1}`)
}
