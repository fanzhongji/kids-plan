import { toKey } from './dates.js'
import { fullDay } from './stats.js'

// 连续全部完成到第几天，那天多给几颗；30 天以后每再连续 7 天给 3 颗
const STREAK_BONUS = new Map([
  [3, 1],
  [7, 3],
  [14, 5],
  [30, 10],
])
export const streakBonus = (run) => STREAK_BONUS.get(run) ?? (run > 30 && (run - 30) % 7 === 0 ? 3 : 0)

/**
 * 按任务记录现算星星，不单独记账，取消打勾就退回。只算 starsFrom（上线那天）以后的：
 * 每打一个勾 1 颗（按时、提前、补做都一样，算在打勾那天），
 * 当天全部完成再 1 颗，连续全部完成到 3/7/14/30 天再给。
 * 连续天数按全部历史数（和统计页一致），只是 starsFrom 之前到过的不补发。
 * days 是 dayStats 的结果。返回 { byDay: Map(日期 → { tasks, full, streak, run, total }), earned }
 */
export function starLedger(tasks, days, today, starsFrom) {
  const byDay = new Map()
  if (!starsFrom) return { byDay, earned: 0 }
  const get = (day) => {
    if (!byDay.has(day)) byDay.set(day, { day, tasks: 0, full: 0, streak: 0, run: 0, total: 0 })
    return byDay.get(day)
  }
  for (const t of tasks) {
    if (!t.doneAt) continue
    const d = toKey(new Date(t.doneAt))
    if (d >= starsFrom && d <= today) get(d).tasks++
  }

  const keys = [...days.values()].filter((s) => s.total > 0 && s.day <= today).map((s) => s.day).sort()
  let run = 0
  for (const k of keys) {
    if (fullDay(days.get(k))) {
      run++
      if (k >= starsFrom) Object.assign(get(k), { full: 1, run, streak: streakBonus(run) })
    } else if (k !== today) run = 0
  }

  let earned = 0
  for (const e of byDay.values()) {
    e.total = e.tasks + e.full + e.streak
    earned += e.total
  }
  return { byDay, earned }
}

export const spentStars = (redemptions) => redemptions.reduce((n, r) => n + r.cost, 0)
