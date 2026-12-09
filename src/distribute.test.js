import { describe, it, expect } from 'vitest'
import { assignNext, unassignLast, nextNumberedTitles } from './distribute.js'

const MON = '2026-12-14'
const TUE = '2026-12-15'
const mk = (n) => nextNumberedTitles([], n).map((title) => ({ title, days: [] }))

describe('按天分个数', () => {
  it('8 件作业：周一 2 件、周二 3 件，剩下 3 件没分', () => {
    const items = mk(8)
    for (let i = 0; i < 2; i++) assignNext(items, MON)
    for (let i = 0; i < 3; i++) assignNext(items, TUE)
    expect(items.filter((x) => x.days.includes(MON)).map((x) => x.title)).toEqual(['作业 1', '作业 2'])
    expect(items.filter((x) => x.days.includes(TUE)).map((x) => x.title)).toEqual(['作业 3', '作业 4', '作业 5'])
    expect(items.filter((x) => !x.days.length)).toHaveLength(3)
  })

  it('都分完了再加返回 null', () => {
    const items = mk(1)
    expect(assignNext(items, MON)).not.toBeNull()
    expect(assignNext(items, TUE)).toBeNull()
  })

  it('减一件拿走这天最后放进去的，下次加会先补它', () => {
    const items = mk(3)
    assignNext(items, MON)
    assignNext(items, MON)
    assignNext(items, TUE)
    expect(unassignLast(items, MON).title).toBe('作业 2')
    expect(assignNext(items, TUE).title).toBe('作业 2')
    expect(unassignLast(items, '2026-12-16')).toBeNull()
  })
})

describe('批量起名', () => {
  it('接着已有编号往下排', () => {
    const items = [{ title: '作业 3' }, { title: '背单词' }, { title: '作业 x' }]
    expect(nextNumberedTitles(items, 2)).toEqual(['作业 4', '作业 5'])
  })
})
