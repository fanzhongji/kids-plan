import { describe, it, expect } from 'vitest'
import { dayStats, fullDay, streaks, summarize } from './stats.js'

const today = '2026-12-14'
const doneOn = (key) => new Date(`${key}T10:00:00`).toISOString()
let n = 0
const task = (planDate, over = {}) => ({
  id: `t${n++}`,
  title: '背单词',
  subject: '英语',
  planDate,
  postponedFrom: [],
  doneAt: null,
  minutes: 10,
  ...over,
})

describe('每天的完成情况', () => {
  const tasks = [
    task('2026-12-12', { doneAt: doneOn('2026-12-12') }),
    task('2026-12-12', { doneAt: doneOn('2026-12-13') }), // 第二天补的
    task('2026-12-12', { routineId: 'r1' }), // 例行没做，过了就算了
    task('2026-12-13', { doneAt: doneOn('2026-12-13'), advancedFrom: '2026-12-15' }), // 提前做
    task('2026-12-14', { postponedFrom: ['2026-12-13'] }), // 从昨天挪来，今天还没做
  ]
  const days = dayStats(tasks, today)
  it('按时、补做、没做分开算', () => {
    expect(days.get('2026-12-12')).toMatchObject({ total: 3, onTime: 1, late: 1, missed: 1, minutes: 10 })
  })
  it('提前做的算在做的那天，挪走的记在挪出的那天', () => {
    expect(days.get('2026-12-13')).toMatchObject({ total: 1, onTime: 1, early: 1, moved: 1 })
    expect(fullDay(days.get('2026-12-13'))).toBe(true)
  })
  it('今天没做的是还在做，不算没做', () => {
    expect(days.get(today)).toMatchObject({ total: 1, pending: 1, missed: 0 })
  })
})

describe('连续全部完成', () => {
  const full = (d) => task(d, { doneAt: doneOn(d) })
  it('没任务的日子跳过，今天没做完不打断', () => {
    const tasks = [full('2026-12-09'), task('2026-12-10', { routineId: 'r1' }), full('2026-12-11'), full('2026-12-13'), task(today)]
    expect(streaks(dayStats(tasks, today), today)).toEqual({ current: 2, best: 2 })
  })
  it('欠着以前的作业，补完之前每天都不算全部完成', () => {
    const owed = task('2026-12-11', { doneAt: doneOn(today) }) // 12/11 的作业今天才补
    const tasks = [full('2026-12-10'), owed, full('2026-12-12'), full('2026-12-13'), full(today)]
    const days = dayStats(tasks, today)
    expect(days.get('2026-12-12').backlog).toBe(1)
    expect(fullDay(days.get('2026-12-13'))).toBe(false)
    expect(fullDay(days.get(today))).toBe(true)
    expect(streaks(days, today)).toEqual({ current: 1, best: 1 })
  })
  it('今天做完了算上', () => {
    const tasks = [full('2026-12-12'), full('2026-12-13'), full(today)]
    expect(streaks(dayStats(tasks, today), today).current).toBe(3)
  })
  it('补做的那天不算全部完成，连续从头算', () => {
    const tasks = [full('2026-12-11'), full('2026-12-12'), task('2026-12-13', { doneAt: doneOn(today) }), full(today)]
    expect(streaks(dayStats(tasks, today), today)).toEqual({ current: 1, best: 2 })
  })
})

describe('汇总', () => {
  const tasks = [
    task('2026-12-12', { doneAt: doneOn('2026-12-12') }),
    task('2026-12-12', { subject: '数学', title: '口算' }),
    task('2026-12-13', { subject: '数学', title: '口算' }),
    task('2026-12-13', { doneAt: doneOn('2026-12-13') }),
    task('2026-12-10', { doneAt: doneOn('2026-12-10') }),
    task(today), // 今天的不进汇总
  ]
  const s = summarize(tasks, dayStats(tasks, today), '2026-12-11', '2026-12-13')
  it('只算范围里的日子', () => {
    expect(s).toMatchObject({ planned: 4, onTime: 2, missed: 2, activeDays: 2, fullDays: 0, rate: 0.5 })
  })
  it('分学科、常没做完的', () => {
    expect(s.subjects).toEqual([
      { subject: '英语', total: 2, onTime: 2 },
      { subject: '数学', total: 2, onTime: 0 },
    ])
    expect(s.slipped).toEqual([{ subject: '数学', title: '口算', n: 2 }])
  })
  it('没有任务时完成率是空的', () => {
    expect(summarize([], new Map(), '2026-12-11', '2026-12-13').rate).toBeNull()
  })
})
