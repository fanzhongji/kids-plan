import { describe, it, expect } from 'vitest'
import { postponeCheck, toggleCheck, advanceCheck, DEFAULT_SETTINGS } from './rules.js'
import { addDays, range, daysBetween } from './dates.js'
import { parseBackup, buildBackup } from './backup.js'
import { fmtMinutes, sumMinutes, sortTasks, guessMinutes, TEMPLATES, MINUTE_CHOICES } from './catalog.js'
import { routineOn, routineTask, daysLabel, ROUTINE_TEMPLATES } from './routines.js'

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
  it('例行任务不能挪', () => {
    expect(postponeCheck({ ...base, dueDate: null, routineId: 'r1' }, ctx()).ok).toBe(false)
  })
  it('提前拿来的不能挪到明天，只能放回去', () => {
    const r = postponeCheck({ ...base, advancedFrom: '2026-12-10' }, ctx())
    expect(r.ok).toBe(false)
    expect(r.reason).toContain('12/10')
  })
})

// 本地时间某天上午 10 点打的勾
const doneOn = (key) => new Date(`${key}T10:00:00`).toISOString()

describe('只在今天打勾', () => {
  it('今天的任务能打勾，今天打的勾能撤销', () => {
    expect(toggleCheck(base, today).ok).toBe(true)
    expect(toggleCheck({ ...base, doneAt: doneOn(today) }, today).ok).toBe(true)
  })
  it('以后的任务不能直接打勾', () => {
    const r = toggleCheck({ ...base, planDate: '2026-12-09' }, today)
    expect(r.ok).toBe(false)
    expect(r.reason).toContain('今天做')
  })
  it('以前打的勾改不了', () => {
    expect(toggleCheck({ ...base, planDate: '2026-12-07', doneAt: doneOn('2026-12-07') }, today).ok).toBe(false)
  })
  it('以前没做完的作业可以今天补，例行任务不行', () => {
    expect(toggleCheck({ ...base, planDate: '2026-12-07' }, today).ok).toBe(true)
    expect(toggleCheck({ ...base, planDate: '2026-12-07', routineId: 'r1' }, today).ok).toBe(false)
  })
})

describe('提前做', () => {
  it('以后没做的任务能拿到今天', () => {
    expect(advanceCheck({ ...base, planDate: '2026-12-10' }, today).ok).toBe(true)
  })
  it('今天的、以前的、做完的不用拿', () => {
    expect(advanceCheck(base, today).ok).toBe(false)
    expect(advanceCheck({ ...base, planDate: '2026-12-07' }, today).ok).toBe(false)
    expect(advanceCheck({ ...base, planDate: '2026-12-10', doneAt: doneOn(today) }, today).ok).toBe(false)
  })
  it('备份里带着原定日期能导回来，乱写的不行', () => {
    const pack = (t) => JSON.stringify(buildBackup({ tasks: [t], groups: [], settings: [] }))
    expect(parseBackup(pack({ ...base, advancedFrom: '2026-12-10' })).tasks[0].advancedFrom).toBe('2026-12-10')
    expect(() => parseBackup(pack({ ...base, advancedFrom: '12/10' }))).toThrow()
  })
})

describe('例行任务', () => {
  // 2026-12-08 是周二
  const r = { id: 'r1', title: '读书', subject: '语文', minutes: 30, days: [1, 2, 3, 4, 5], startDate: today, createdAt: 'x' }
  it('按星期几安排，从开始那天起算', () => {
    expect(routineOn(r, today)).toBe(true)
    expect(routineOn(r, '2026-12-12')).toBe(false) // 周六
    expect(routineOn(r, '2026-12-14')).toBe(true) // 下周一
    expect(routineOn(r, '2026-12-07')).toBe(false) // 开始之前
  })
  it('同一天生成的任务 id 一样，不会重复', () => {
    expect(routineTask(r, today).id).toBe(routineTask(r, today).id)
    expect(routineTask(r, today).id).not.toBe(routineTask(r, '2026-12-09').id)
    expect(routineTask(r, today)).toMatchObject({ routineId: 'r1', planDate: today, minutes: 30, doneAt: null })
  })
  it('天数的说法', () => {
    expect(daysLabel([0, 1, 2, 3, 4, 5, 6])).toBe('每天')
    expect(daysLabel([5, 4, 3, 2, 1])).toBe('上学日')
    expect(daysLabel([6, 0])).toBe('周末')
    expect(daysLabel([0, 3, 1])).toBe('每周一、三、日')
  })
  it('备份带上例行任务；旧版备份没有也能导回来', () => {
    const v2 = parseBackup(JSON.stringify(buildBackup({ tasks: [routineTask(r, today)], groups: [], routines: [r], settings: [] })))
    expect(v2.routines).toHaveLength(1)
    const v1 = parseBackup(JSON.stringify({ app: 'kid-planner', version: 1, tasks: [base], groups: [], settings: [] }))
    expect(v1.routines).toEqual([])
    const bad = buildBackup({ tasks: [], groups: [], routines: [{ ...r, days: [7] }], settings: [] })
    expect(() => parseBackup(JSON.stringify(bad))).toThrow()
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
  it('按名字估默认时间', () => {
    expect(guessMinutes('写作文')).toBe(40)
    expect(guessMinutes('背单词 Unit3')).toBe(10)
    expect(guessMinutes('语文练习册 P12')).toBe(20)
    expect(guessMinutes('读书 30 页')).toBe(20)
    expect(guessMinutes('作业 3')).toBe(15)
    expect(guessMinutes('', 10)).toBe(10)
  })
  it('常用作业和例行任务估出来的时间都能在下拉里选到', () => {
    const titles = [...Object.values(TEMPLATES).flat(), ...ROUTINE_TEMPLATES.map((t) => t.title)]
    for (const t of titles) expect(MINUTE_CHOICES, t).toContain(guessMinutes(t))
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
