import { toKey, range, addDays } from './dates.js'

const doneDay = (t) => (t.doneAt ? toKey(new Date(t.doneAt)) : null)

/**
 * 按计划日期汇总每天的完成情况。一件任务算在它最后的计划日期那天：
 * 当天或更早打勾算按时完成（提前拿来做的也算在做的那天），过了那天才打勾算补做，
 * 还没打勾的，以前的算没完成，今天的算还在做。挪走的另记在挪出的那天。
 * backlog：那天结束时还欠着几件以前的作业（例行任务过了就算了，不欠）。
 */
export function dayStats(tasks, today) {
  const days = new Map()
  const get = (day) => {
    if (!days.has(day)) {
      days.set(day, { day, total: 0, onTime: 0, late: 0, missed: 0, pending: 0, early: 0, moved: 0, minutes: 0, backlog: 0 })
    }
    return days.get(day)
  }
  for (const t of tasks) {
    const s = get(t.planDate)
    s.total++
    if (t.doneAt) {
      if (doneDay(t) <= t.planDate) {
        s.onTime++
        s.minutes += t.minutes || 0
        if (t.advancedFrom) s.early++
      } else s.late++
    } else if (t.planDate < today) s.missed++
    else s.pending++
    for (const d of t.postponedFrom ?? []) get(d).moved++
  }
  for (const t of tasks) {
    const dd = doneDay(t)
    if (t.routineId || (dd && dd <= t.planDate)) continue
    const last = dd ? addDays(dd, -1) : today
    for (let d = addDays(t.planDate, 1); d <= last && d <= today; d = addDays(d, 1)) {
      if (days.has(d)) days.get(d).backlog++
    }
  }
  return days
}

/** 这天全部完成：当天的任务都按时做完，以前欠的也补完了 */
export const fullDay = (s) => !!s && s.total > 0 && s.onTime === s.total && !s.backlog

/**
 * 连续全部完成的天数。没有任务的日子跳过，不算也不打断；今天还没做完不打断，做完了算上。
 * current 是到今天为止的，best 是历史最长。
 */
export function streaks(days, today) {
  const keys = [...days.values()].filter((s) => s.total > 0 && s.day <= today).map((s) => s.day).sort()
  let best = 0
  let run = 0
  for (const k of keys) {
    const s = days.get(k)
    if (fullDay(s)) best = Math.max(best, ++run)
    else if (k !== today) run = 0
  }
  let current = 0
  for (const k of keys.reverse()) {
    const s = days.get(k)
    if (fullDay(s)) current++
    else if (k !== today) break
  }
  return { current, best }
}

/** from..to（都已经过去的日子）的汇总，给统计页用 */
export function summarize(tasks, days, from, to) {
  const list = range(from, to).map((d) => days.get(d) ?? { day: d, total: 0, onTime: 0, late: 0, missed: 0, early: 0, moved: 0, minutes: 0 })
  const sum = (k) => list.reduce((n, s) => n + s[k], 0)
  const planned = sum('total')

  const inRange = tasks.filter((t) => t.planDate >= from && t.planDate <= to)
  const onTime = (t) => t.doneAt && doneDay(t) <= t.planDate

  const bySubject = new Map()
  for (const t of inRange) {
    const s = bySubject.get(t.subject) ?? { subject: t.subject, total: 0, onTime: 0 }
    s.total++
    if (onTime(t)) s.onTime++
    bySubject.set(t.subject, s)
  }

  // 没按时做完最多的作业，看出哪件总拖
  const slipped = new Map()
  for (const t of inRange.filter((t) => !onTime(t))) {
    const key = `${t.subject}\u0000${t.title}`
    const s = slipped.get(key) ?? { subject: t.subject, title: t.title, n: 0 }
    s.n++
    slipped.set(key, s)
  }

  return {
    planned,
    onTime: sum('onTime'),
    late: sum('late'),
    missed: sum('missed'),
    early: sum('early'),
    moved: sum('moved'),
    minutes: sum('minutes'),
    activeDays: list.filter((s) => s.total > 0).length,
    fullDays: list.filter(fullDay).length,
    rate: planned ? sum('onTime') / planned : null,
    subjects: [...bySubject.values()].sort((a, b) => b.total - a.total),
    slipped: [...slipped.values()].sort((a, b) => b.n - a.n).slice(0, 5),
  }
}
