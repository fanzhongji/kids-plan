import { addDays, md } from './dates.js'

export const DEFAULT_SETTINGS = {
  maxPostponePerTask: 1, // 每件任务最多挪几次
  maxPostponePerDay: 2, // 每天最多挪几件
  customSubjects: [],
  recentTitles: {}, // { 学科: [最近自己写过的作业名] }
  lastBackupAt: null,
}

/**
 * 判断一件任务能不能挪到明天。
 * postponedToday：今天已经挪走了几件。
 */
export function postponeCheck(task, { today, postponedToday, settings }) {
  if (task.doneAt) return { ok: false, reason: '这件已经完成啦' }
  if (task.routineId) return { ok: false, reason: '每天的例行任务要当天做完，明天还有明天的' }
  if (task.planDate !== today) return { ok: false, reason: '只能挪今天的任务' }
  if (task.dueDate && addDays(today, 1) > task.dueDate) {
    return { ok: false, reason: `最晚 ${md(task.dueDate)} 要做完，不能再往后挪了` }
  }
  const times = task.postponedFrom?.length ?? 0
  if (settings.maxPostponePerTask === 0 || settings.maxPostponePerDay === 0) {
    return { ok: false, reason: '现在的规则是任务不能挪' }
  }
  if (times >= settings.maxPostponePerTask) {
    return { ok: false, reason: `这件已经挪过 ${times} 次了，今天要把它做完` }
  }
  if (postponedToday >= settings.maxPostponePerDay) {
    return { ok: false, reason: `今天已经挪了 ${postponedToday} 件，剩下的要今天做完` }
  }
  return { ok: true }
}
