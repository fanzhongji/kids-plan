import { describe, it, expect } from 'vitest'
import { postponeCheck, DEFAULT_SETTINGS } from './rules.js'
import { addDays, range, daysBetween } from './dates.js'
import { parseBackup, buildBackup } from './backup.js'
import { fmtMinutes, sumMinutes, sortTasks } from './catalog.js'

const today = '2026-12-08'
const base = { id: 'a', title: '背单词', subject: '英语', planDate: today, dueDate: '2026-12-12', postponedFrom: [], doneAt: null }
const ctx = (over = {}) => ({ today, postponedToday: 0, settings: { ...DEFAULT_SETTINGS }, ...over })

describe('postponeCheck', () => {
  it('普通任务可以挪', () => {
    expect(postponeCheck(base, ctx()).ok).toBe(true)
  })
  it('已完成的不能挪', () => {
    expect(postponeCheck({ ...base, doneAt: '2026-12-08T10:00:00Z' }, ctx()).ok).toBe(false)
  })
  it('不是今天的任务不能挪', () => {
    expect(postponeCheck({ ...base, planDate: '2026-12-07' }, ctx()).ok).toBe(false)
  })
  it('交作业当天不能再挪', () => {
    const r = postponeCheck({ ...base, dueDate: today }, ctx())
    expect(r.ok).toBe(false)
    expect(r.reason).toContain('12/8')
  })
  it('交作业前一天可以挪到交作业当天', () => {
    expect(postponeCheck({ ...base, dueDate: addDays(today, 1) }, ctx()).ok).toBe(true)
  })
  it('每件任务的挪动次数有上限', () => {
    expect(postponeCheck({ ...base, postponedFrom: ['2026-12-07'] }, ctx()).ok).toBe(false)
    const s = { ...DEFAULT_SETTINGS, maxPostponePerTask: 2 }
    expect(postponeCheck({ ...base, postponedFrom: ['2026-12-07'] }, ctx({ settings: s })).ok).toBe(true)
  })
  it('每天挪动件数有上限', () => {
    expect(postponeCheck(base, ctx({ postponedToday: 2 })).ok).toBe(false)
  })
  it('设成 0 就不能挪', () => {
    expect(postponeCheck(base, ctx({ settings: { ...DEFAULT_SETTINGS, maxPostponePerDay: 0 } })).ok).toBe(false)
  })
})

describe('dates', () => {
  it('跨月', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(range('2026-12-30', '2027-01-02')).toHaveLength(4)
    expect(daysBetween('2026-12-08', '2026-12-15')).toBe(7)
  })
})

describe('backup', () => {
  it('导出的文件能导回来', () => {
    const data = buildBackup({ tasks: [base], groups: [{ id: 'g' }], settings: [{ key: 'lastBackupAt', value: 'x' }] })
    const back = parseBackup(JSON.stringify(data))
    expect(back.tasks).toHaveLength(1)
    expect(back.settings).toHaveLength(0) // 备份时间不随备份走
  })
  it('拒绝别的文件', () => {
    expect(() => parseBackup('{"a":1}')).toThrow()
    expect(() => parseBackup('not json')).toThrow()
  })
})

describe('预估时间', () => {
  it('格式', () => {
    expect(fmtMinutes(0)).toBe('')
    expect(fmtMinutes(20)).toBe('20 分钟')
    expect(fmtMinutes(60)).toBe('1 小时')
    expect(fmtMinutes(90)).toBe('1 小时 30 分钟')
  })
  it('合计时跳过没填的', () => {
    expect(sumMinutes([{ minutes: 20 }, { minutes: null }, {}, { minutes: 15 }])).toBe(35)
  })
  it('备份里有时间、没时间都能导回来，乱写的时间不行', () => {
    const pack = (t) => JSON.stringify(buildBackup({ tasks: [t], groups: [], settings: [] }))
    expect(parseBackup(pack({ ...base, minutes: 30 })).tasks[0].minutes).toBe(30)
    expect(() => parseBackup(pack(base))).not.toThrow()
    expect(() => parseBackup(pack({ ...base, minutes: -5 }))).toThrow()
  })
})

describe('同一批作业的顺序', () => {
  it('按布置顺序；没有顺序的按名字里的数字排', () => {
    const t = (title, order) => ({ title, order, subject: '英语', createdAt: 'x' })
    expect(sortTasks([t('作业 8', 7), t('作业 7', 6)]).map((x) => x.title)).toEqual(['作业 7', '作业 8'])
    expect(sortTasks([t('作业 10'), t('作业 2')]).map((x) => x.title)).toEqual(['作业 2', '作业 10'])
  })
})
