import { ref, computed, watch, getCurrentScope, onScopeDispose } from 'vue'
import { liveQuery } from 'dexie'
import { db } from './db.js'
import { addDays, todayKey } from './dates.js'
import { DEFAULT_SETTINGS, postponeCheck, toggleCheck, advanceCheck } from './rules.js'
import { BASE_SUBJECTS, TEMPLATES } from './catalog.js'
import { routineOn, routineTask, routineTaskId } from './routines.js'
import { dayStats, streaks } from './stats.js'
import { starLedger, spentStars } from './stars.js'

export const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

// 应用开着过了零点，"今天"也要跟着变
export const today = ref(todayKey())
function refreshToday() {
  const k = todayKey()
  if (k !== today.value) today.value = k
}
setInterval(refreshToday, 60_000)
document.addEventListener('visibilitychange', refreshToday)

/** 把 Dexie 查询变成会自动刷新的 ref；deps 里的 ref 变了会重新查询 */
export function useLive(querier, deps, initial) {
  const value = ref(initial)
  let sub
  const start = () => {
    sub?.unsubscribe()
    sub = liveQuery(querier).subscribe({
      next: (v) => (value.value = v),
      error: (e) => console.error(e),
    })
  }
  if (deps.length) watch(deps, start, { immediate: true })
  else start()
  if (getCurrentScope()) onScopeDispose(() => sub?.unsubscribe())
  return value
}

async function loadSettings() {
  const s = structuredClone(DEFAULT_SETTINGS)
  for (const row of await db.settings.toArray()) s[row.key] = row.value
  return s
}

export const settings = useLive(loadSettings, [], structuredClone(DEFAULT_SETTINGS))

export const setSetting = (key, value) => db.settings.put({ key, value })

export const countPostponedOn = (day) => db.tasks.where('postponedFrom').equals(day).count()

export function toggleDone(taskId) {
  return db.transaction('rw', db.tasks, async () => {
    const task = await db.tasks.get(taskId)
    const check = toggleCheck(task, today.value)
    if (!check.ok) throw new Error(check.reason)
    await db.tasks.update(taskId, { doneAt: task.doneAt ? null : new Date().toISOString() })
  })
}

/** 把以后的任务拿到今天做，记下原来是哪天，没做完可以放回去 */
export function advance(taskId) {
  return db.transaction('rw', db.tasks, async () => {
    const task = await db.tasks.get(taskId)
    const check = advanceCheck(task, today.value)
    if (!check.ok) throw new Error(check.reason)
    await db.tasks.update(taskId, { planDate: today.value, advancedFrom: task.advancedFrom ?? task.planDate })
  })
}

export function putBack(taskId) {
  return db.transaction('rw', db.tasks, async () => {
    const task = await db.tasks.get(taskId)
    if (!task.advancedFrom || task.doneAt) throw new Error('这件不能放回去')
    await db.tasks.update(taskId, { planDate: task.advancedFrom, advancedFrom: undefined })
  })
}

/** 提前拿来、当天没做完的，过了那天自动放回原来的日子，不算没完成 */
function returnAdvanced(day) {
  return db.transaction('rw', db.tasks, async () => {
    const stale = await db.tasks
      .where('planDate')
      .below(day)
      .filter((t) => t.advancedFrom && !t.doneAt)
      .toArray()
    for (const t of stale) await db.tasks.update(t.id, { planDate: t.advancedFrom, advancedFrom: undefined })
  })
}

export function postpone(taskId) {
  return db.transaction('rw', db.tasks, db.settings, async () => {
    const day = today.value
    const task = await db.tasks.get(taskId)
    const check = postponeCheck(task, {
      today: day,
      postponedToday: await countPostponedOn(day),
      settings: await loadSettings(),
    })
    if (!check.ok) throw new Error(check.reason)
    await db.tasks.update(taskId, {
      planDate: addDays(day, 1),
      postponedFrom: [...(task.postponedFrom ?? []), day],
    })
  })
}

export const deleteTask = (id) => db.tasks.delete(id)

/** 删掉一次布置的作业和它生成的全部任务 */
export function deleteGroup(groupId) {
  return db.transaction('rw', db.tasks, db.groups, async () => {
    await db.tasks.where('groupId').equals(groupId).delete()
    await db.groups.delete(groupId)
  })
}

/** 布置一次作业：items = [{ title, minutes, days: [日期] }]，每个日期生成一件任务 */
export async function addAssignment({ scope, subject, dueDate, items }) {
  const groupId = newId()
  const now = new Date().toISOString()
  const tasks = items.flatMap((it, order) =>
    it.days.map((d) => ({
      id: newId(),
      order, // 布置时的先后顺序，同一批作业按它排

      groupId,
      scope,
      subject,
      title: it.title,
      minutes: it.minutes || null, // 预估要做多少分钟，没填是 null
      planDate: d,
      dueDate,
      postponedFrom: [],
      doneAt: null,
      createdAt: now,
    })),
  )
  await db.transaction('rw', db.tasks, db.groups, db.settings, async () => {
    await db.groups.add({ id: groupId, scope, subject, assignedDate: today.value, dueDate, createdAt: now })
    await db.tasks.bulkAdd(tasks)

    // 记住自定义学科和自己写过的作业名，下次直接点选
    const s = await loadSettings()
    const rows = []
    if (!BASE_SUBJECTS.includes(subject) && !s.customSubjects.includes(subject)) {
      rows.push({ key: 'customSubjects', value: [...s.customSubjects, subject] })
    }
    const templates = TEMPLATES[subject] ?? []
    const fresh = items.map((i) => i.title).filter((t) => !templates.includes(t))
    if (fresh.length) {
      const merged = [...new Set([...fresh, ...(s.recentTitles[subject] ?? [])])].slice(0, 8)
      rows.push({ key: 'recentTitles', value: { ...s.recentTitles, [subject]: merged } })
    }
    if (rows.length) await db.settings.bulkPut(rows)
  })
  return tasks.length
}

/** 给 day 这天补上该做的例行任务；已经生成过的不动，打过的勾还在 */
export function ensureRoutineTasks(day = today.value) {
  return db.transaction('rw', db.tasks, db.routines, async () => {
    const due = (await db.routines.toArray()).filter((r) => routineOn(r, day))
    const have = await db.tasks.bulkGet(due.map((r) => routineTaskId(r.id, day)))
    const fresh = due.filter((_, i) => !have[i]).map((r) => routineTask(r, day))
    if (fresh.length) await db.tasks.bulkAdd(fresh)
  })
}
/** 星星从第一次打开这个版本的那天开始攒，以前的记录不补 */
export function ensureStarsFrom() {
  return db.transaction('rw', db.settings, async () => {
    if (!(await db.settings.get('starsFrom'))) await setSetting('starsFrom', today.value)
  })
}

watch(
  today,
  (d) => Promise.all([returnAdvanced(d), ensureRoutineTasks(d), ensureStarsFrom()]).catch((e) => console.error(e)),
  { immediate: true },
)

function starsOf(tasks, s) {
  const days = dayStats(tasks, today.value)
  const { byDay, earned } = starLedger(tasks, days, today.value, s.starsFrom)
  const spent = spentStars(s.redemptions)
  return { tasks, days, byDay, earned, spent, balance: earned - spent, streak: streaks(days, today.value) }
}

/** 星星、连续天数和每天的完成情况，跟着任务和兑换记录自动更新 */
export function useStars() {
  const tasks = useLive(() => db.tasks.toArray(), [], [])
  return computed(() => starsOf(tasks.value, settings.value))
}

export function redeem(rewardId) {
  return db.transaction('rw', db.tasks, db.settings, async () => {
    const s = await loadSettings()
    const reward = s.rewards.find((r) => r.id === rewardId)
    if (!reward) throw new Error('这个奖励已经删掉了')
    const { balance } = starsOf(await db.tasks.toArray(), s)
    if (balance < reward.cost) throw new Error(`星星不够，还差 ${reward.cost - balance} 颗`)
    const record = { id: newId(), at: new Date().toISOString(), title: reward.title, cost: reward.cost }
    await setSetting('redemptions', [...s.redemptions, record])
  })
}

export function addReward(title, cost) {
  return db.transaction('rw', db.settings, async () => {
    const s = await loadSettings()
    await setSetting('rewards', [...s.rewards, { id: newId(), title, cost }])
  })
}

export function deleteReward(id) {
  return db.transaction('rw', db.settings, async () => {
    const s = await loadSettings()
    await setSetting('rewards', s.rewards.filter((r) => r.id !== id))
  })
}

/** 新建例行任务，从今天开始算 */
export async function addRoutine({ subject, title, minutes, days }) {
  const routine = {
    id: newId(),
    subject,
    title,
    minutes: minutes || null,
    days: [...days].sort(),
    startDate: today.value,
    createdAt: new Date().toISOString(),
  }
  await db.transaction('rw', db.routines, db.settings, async () => {
    await db.routines.add(routine)
    const s = await loadSettings()
    if (!BASE_SUBJECTS.includes(subject) && !s.customSubjects.includes(subject)) {
      await setSetting('customSubjects', [...s.customSubjects, subject])
    }
  })
  await ensureRoutineTasks()
  return routine
}

/**
 * 停掉一条例行任务，从明天起不再安排。今天已经排上的照样要做，
 * 免得用删除逃掉今天的；只有今天刚建的（写错了）连今天那件一起删。
 */
export function deleteRoutine(routine) {
  return db.transaction('rw', db.tasks, db.routines, async () => {
    await db.routines.delete(routine.id)
    if (routine.startDate === today.value) await db.tasks.delete(routineTaskId(routine.id, today.value))
  })
}
