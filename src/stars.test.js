import { describe, it, expect } from 'vitest'
import { dayStats } from './stats.js'
import { starLedger, streakBonus, spentStars } from './stars.js'
import { addDays } from './dates.js'

const today = '2026-12-14'
const doneOn = (key) => new Date(`${key}T10:00:00`).toISOString()
let n = 0
const task = (planDate, over = {}) => ({ id: `t${n++}`, title: '口算', subject: '数学', planDate, postponedFrom: [], doneAt: null, ...over })
const full = (d) => task(d, { doneAt: doneOn(d) })
const ledger = (tasks, from) => starLedger(tasks, dayStats(tasks, today), today, from)

describe('星星', () => {
  it('每件 1 颗，当天全部完成再 1 颗', () => {
    const { byDay, earned } = ledger([full(today), full(today), task(today, { advancedFrom: '2026-12-16', doneAt: doneOn(today) })], today)
    expect(byDay.get(today)).toMatchObject({ tasks: 3, full: 1, streak: 0, total: 4 })
    expect(earned).toBe(4)
  })
  it('没做完不给全部完成的那颗', () => {
    expect(ledger([full(today), task(today)], today).byDay.get(today)).toMatchObject({ tasks: 1, full: 0, total: 1 })
  })
  it('补做给 1 颗，算在补的那天；欠着的那几天不算全部完成', () => {
    const tasks = [task('2026-12-12', { doneAt: doneOn(today) }), full('2026-12-13'), full(today)]
    const { byDay } = ledger(tasks, '2026-12-12')
    expect(byDay.get('2026-12-12')).toBeUndefined()
    expect(byDay.get('2026-12-13')).toMatchObject({ tasks: 1, full: 0, total: 1 })
    expect(byDay.get(today)).toMatchObject({ tasks: 2, full: 1, total: 3 })
  })
  it('上线以前的不补星', () => {
    const tasks = [full('2026-12-13'), full('2026-12-13'), full(today)]
    expect(ledger(tasks, today).earned).toBe(2)
    expect(ledger(tasks, '2026-12-13').earned).toBe(5)
    expect(ledger(tasks, null).earned).toBe(0)
  })
  it('连续到第 3 天再给 1 颗；连续天数按全部历史数，上线以前到过的不补', () => {
    const tasks = [full('2026-12-12'), full('2026-12-13'), full(today)]
    expect(ledger(tasks, '2026-12-12').byDay.get(today)).toMatchObject({ run: 3, streak: 1, total: 3 })
    expect(ledger(tasks, today).byDay.get(today)).toMatchObject({ run: 3, streak: 1 })
    const four = [full('2026-12-11'), ...tasks]
    expect(ledger(four, today).byDay.get(today)).toMatchObject({ run: 4, streak: 0 })
  })
  it('一整周全做完：每天 5 件 → 46 颗', () => {
    const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
    const tasks = days.flatMap((d) => Array.from({ length: 5 }, () => full(d)))
    expect(ledger(tasks, days[0]).earned).toBe(7 * 6 + 1 + 3)
  })
  it('连续奖励', () => {
    expect([1, 2, 3, 4, 7, 14, 30, 31, 37, 44, 45].map(streakBonus)).toEqual([0, 0, 1, 0, 3, 5, 10, 0, 3, 3, 0])
  })
  it('兑换扣星', () => {
    expect(spentStars([{ cost: 10 }, { cost: 5 }])).toBe(15)
  })
})
