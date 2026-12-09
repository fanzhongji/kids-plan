// 日期统一用本地时区的 'YYYY-MM-DD' 字符串，字符串大小比较即日期先后
const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export function toKey(d) {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function fromKey(key) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const todayKey = () => toKey(new Date())

export function addDays(key, n) {
  const d = fromKey(key)
  d.setDate(d.getDate() + n)
  return toKey(d)
}

export function daysBetween(from, to) {
  return Math.round((fromKey(to) - fromKey(from)) / 86400000)
}

export function range(from, to) {
  const out = []
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k)
  return out
}

export const weekday = (key) => WEEK[fromKey(key).getDay()]

export function md(key) {
  const d = fromKey(key)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

export function longDate(key) {
  const d = fromKey(key)
  return `${d.getMonth() + 1}月${d.getDate()}日 ${weekday(key)}`
}

export function relName(key, today) {
  const n = daysBetween(today, key)
  if (n === 0) return '今天'
  if (n === 1) return '明天'
  if (n === 2) return '后天'
  if (n === -1) return '昨天'
  return weekday(key)
}
