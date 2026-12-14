import { addDays, md, toKey } from './dates.js'

export const DEFAULT_SETTINGS = {
  maxPostponePerTask: 1, // 每件任务最多挪几次
  maxPostponePerDay: 2, // 每天最多挪几件
  customSubjects: [],
  recentTitles: {}, // { 学科: [最近自己写过的作业名] }
  lastBackupAt: null,
  starsFrom: null, // 从哪天开始攒星星，第一次打开有星星的版本那天
  rewards: [], // 家长写的奖励 [{ id, title, cost }]
  redemptions: [], // 兑换记录 [{ id, at, title, cost }]
}

/**
 * 判断一件任务能不能挪到明天。
 * postponedToday：今天已经挪走了几件。
 */
export function postponeCheck(task, { today, postponedToday, settings }) {
  if (task.doneAt) return { ok: false, reason: '这件已经完成啦' }
  if (task.routineId) return { ok: false, reason: '每天的例行任务要当天做完，明天还有明天的' }
  if (task.advancedFrom) return { ok: false, reason: `这件是提前拿来的，不做可以放回 ${md(task.advancedFrom)}` }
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

/**
 * 能不能打勾/取消打勾：只在今天做。今天的任务、之前没完成的（补做）可以打勾；
 * 以后的任务要先拿到今天；以前打过的勾改不了，今天打的勾今天还能撤销。
 */
export function toggleCheck(task, today) {
  if (task.doneAt) {
    return toKey(new Date(task.doneAt)) === today ? { ok: true } : { ok: false, reason: '以前打的勾不能改了' }
  }
  if (task.planDate === today) return { ok: true }
  if (task.planDate > today) return { ok: false, reason: '还没到这天，想提前做先点「今天做」' }
  if (task.routineId) return { ok: false, reason: '例行任务过了那天就不能补了' }
  return { ok: true }
}

/** 能不能把以后的任务拿到今天提前做 */
export function advanceCheck(task, today) {
  if (task.doneAt) return { ok: false, reason: '这件已经完成啦' }
  if (task.planDate <= today) return { ok: false, reason: '这件本来就是今天或者以前的' }
  return { ok: true }
}
