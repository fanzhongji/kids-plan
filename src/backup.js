import { db } from './db.js'
import { todayKey } from './dates.js'

const APP = 'kid-planner'
// 第 2 版加了例行任务 routines；第 1 版的备份没有这一项，照样能导回来
const VERSION = 2
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function buildBackup({ tasks, groups, routines = [], settings }) {
  return {
    app: APP,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    tasks,
    groups,
    routines,
    settings: settings.filter((s) => s.key !== 'lastBackupAt'),
  }
}

/**
 * 导出备份。要在点击事件里同步调用（数据提前准备好），
 * 否则 iPad 的 Safari 会因为"不是用户操作触发"拒绝弹出分享面板。
 * 返回 true 表示已分享/下载，false 表示用户取消。
 */
export async function shareBackup(payload) {
  const name = `我的计划备份-${todayKey()}.json`
  const file = new File([JSON.stringify(payload)], name, { type: 'application/json' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name })
    } catch (e) {
      if (e.name === 'AbortError') return false
      throw e
    }
  } else {
    const url = URL.createObjectURL(file)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  await db.settings.put({ key: 'lastBackupAt', value: new Date().toISOString() })
  return true
}

/** 解析并检查备份文件，不对就抛出能直接给人看的错误 */
export function parseBackup(text) {
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('这个文件打不开，不是备份文件')
  }
  if (data?.app !== APP) throw new Error('这不是"我的计划"的备份文件')
  if (!(data.version >= 1 && data.version <= VERSION)) {
    throw new Error(`备份文件版本是 ${data.version}，当前应用不认识，请先更新应用`)
  }
  if (data.version === 1) data.routines = []
  if (![data.tasks, data.groups, data.routines, data.settings].every(Array.isArray)) throw new Error('备份文件内容不完整')
  for (const t of data.tasks) {
    const ok =
      typeof t?.id === 'string' &&
      typeof t.title === 'string' &&
      typeof t.subject === 'string' &&
      DATE_RE.test(t.planDate) &&
      (t.dueDate == null || DATE_RE.test(t.dueDate)) &&
      (t.advancedFrom == null || DATE_RE.test(t.advancedFrom)) &&
      (t.minutes == null || (Number.isInteger(t.minutes) && t.minutes > 0)) &&
      Array.isArray(t.postponedFrom)
    if (!ok) throw new Error('备份文件里有损坏的任务数据')
  }
  for (const r of data.routines) {
    const ok =
      typeof r?.id === 'string' &&
      typeof r.title === 'string' &&
      typeof r.subject === 'string' &&
      DATE_RE.test(r.startDate) &&
      (r.minutes == null || (Number.isInteger(r.minutes) && r.minutes > 0)) &&
      Array.isArray(r.days) &&
      r.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    if (!ok) throw new Error('备份文件里有损坏的例行任务')
  }
  if (!data.groups.every((g) => typeof g?.id === 'string')) throw new Error('备份文件内容有损坏')
  if (!data.settings.every((s) => typeof s?.key === 'string')) throw new Error('备份文件内容有损坏')
  return data
}

/** 用备份覆盖本机数据 */
export function restoreBackup(data) {
  return db.transaction('rw', db.tasks, db.groups, db.routines, db.settings, async () => {
    await Promise.all([db.tasks.clear(), db.groups.clear(), db.routines.clear(), db.settings.clear()])
    await db.tasks.bulkPut(data.tasks)
    await db.groups.bulkPut(data.groups)
    await db.routines.bulkPut(data.routines)
    await db.settings.bulkPut(data.settings)
  })
}
