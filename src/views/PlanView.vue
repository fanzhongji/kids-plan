<script setup>
import { ref, computed } from 'vue'
import { db } from '../db.js'
import { today, useLive, toggleDone, deleteTask, deleteGroup } from '../store.js'
import { longDate, relName, md, weekday } from '../dates.js'
import { sortTasks, byOrder, scopeLabel, subjectColor, sumMinutes, fmtMinutes } from '../catalog.js'
import { ask, toast } from '../ui.js'
import { routineOn } from '../routines.js'
import TaskItem from '../components/TaskItem.vue'
import RoutineView from './RoutineView.vue'

const view = ref('date')

// 例行任务只在当天生成，以后的日子在这里提一句，看得出那天一共要做多少
const routines = useLive(() => db.routines.toArray(), [], [])
const routinesOn = (day) => (day > today.value ? routines.value.filter((r) => routineOn(r, day)) : [])
function routineNote(day) {
  const rs = routinesOn(day)
  const mins = sumMinutes(rs)
  return `还有每天例行：${rs.map((r) => r.title).join('、')}${mins ? `，约 ${fmtMinutes(mins)}` : ''}`
}

// 只能删当天布置的作业（写错了能改）；以前布置的删不掉，避免用删除绕过"挪任务"的限制
const editableGroups = useLive(
  async () => new Set((await db.groups.toArray()).filter((g) => g.assignedDate === today.value).map((g) => g.id)),
  [today],
  new Set(),
)

const upcoming = useLive(() => db.tasks.where('planDate').aboveOrEqual(today.value).toArray(), [today], [])

const byDate = computed(() => {
  const m = new Map()
  for (const t of sortTasks(upcoming.value)) {
    if (!m.has(t.planDate)) m.set(t.planDate, [])
    m.get(t.planDate).push(t)
  }
  return [...m.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, tasks]) => ({ key, tasks, done: tasks.filter((t) => t.doneAt).length, minutes: sumMinutes(tasks) }))
})

// 还没交的作业，按布置批次看进度
const groups = useLive(
  async () => {
    const gs = (await db.groups.toArray()).filter((g) => !g.dueDate || g.dueDate >= today.value)
    const out = []
    for (const g of gs) {
      const tasks = (await db.tasks.where('groupId').equals(g.id).toArray()).sort(
        (a, b) => a.planDate.localeCompare(b.planDate) || byOrder(a, b),
      )
      if (tasks.length) out.push({ ...g, tasks, done: tasks.filter((t) => t.doneAt).length })
    }
    return out.sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
  },
  [today],
  [],
)

async function doDelete(t) {
  if (!(await ask(`删除「${t.title}」（${md(t.planDate)}）？`, { okText: '删除' }))) return
  await deleteTask(t.id)
  toast('已删除')
}

async function doDeleteGroup(g) {
  const doneNote = g.done ? `\n其中 ${g.done} 件已经打勾了，也会一起删掉。` : ''
  const msg = `删除这次布置的${g.subject}作业（${md(g.dueDate)} 交）？\n一共 ${g.tasks.length} 件任务会全部删掉。${doneNote}`
  if (!(await ask(msg, { okText: '全部删除' }))) return
  await deleteGroup(g.id)
  toast(`已删除 ${g.tasks.length} 件任务`)
}
</script>

<template>
  <div>
    <div class="header">
      <h2>计划</h2>
      <div class="toggle">
        <button :class="{ on: view === 'date' }" @click="view = 'date'">按日期</button>
        <button :class="{ on: view === 'group' }" @click="view = 'group'">按作业</button>
        <button :class="{ on: view === 'routine' }" @click="view = 'routine'">每天例行</button>
      </div>
    </div>

    <RoutineView v-if="view === 'routine'" />

    <template v-else-if="view === 'date'">
      <div v-for="d in byDate" :key="d.key" class="section">
        <h3>
          {{ relName(d.key, today) }} <small>{{ longDate(d.key) }} · {{ d.done }}/{{ d.tasks.length }}<template v-if="d.minutes"> · 约 {{ fmtMinutes(d.minutes) }}</template></small>
        </h3>
        <TaskItem
          v-for="t in d.tasks"
          :key="t.id"
          :task="t"
          :deletable="editableGroups.has(t.groupId)"
          @toggle="toggleDone(t)"
          @delete="doDelete(t)"
        />
        <p v-if="routinesOn(d.key).length" class="routine-note">🔁 {{ routineNote(d.key) }}</p>
      </div>
      <p v-if="!byDate.length" class="empty">接下来没有安排</p>
    </template>

    <template v-else>
      <div v-for="g in groups" :key="g.id" class="card">
        <div class="g-head">
          <span class="subject-tag" :style="{ background: subjectColor(g.subject) }">{{ g.subject }}</span>
          <span>{{ scopeLabel(g.scope) }} · {{ md(g.dueDate) }}{{ weekday(g.dueDate) }} 交</span>
          <b>{{ g.done }}/{{ g.tasks.length }}</b>
        </div>
        <div v-if="editableGroups.has(g.id)" class="g-edit">
          <span>今天布置的，写错了可以删</span>
          <button class="btn small ghost danger" @click="doDeleteGroup(g)">删除这次作业</button>
        </div>
        <TaskItem
          v-for="t in g.tasks"
          :key="t.id"
          :task="t"
          :date-label="`${relName(t.planDate, today)} ${md(t.planDate)}`"
          :deletable="editableGroups.has(t.groupId)"
          @toggle="toggleDone(t)"
          @delete="doDelete(t)"
        />
      </div>
      <p v-if="!groups.length" class="empty">没有待交的作业</p>
    </template>
  </div>
</template>

<style scoped>
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.header h2 {
  margin-bottom: 16px;
}
.toggle {
  display: flex;
  background: #fff;
  border-radius: 12px;
  padding: 4px;
  margin-bottom: 16px;
}
.toggle button {
  padding: 8px 16px;
  font-size: 15px;
  font-weight: 600;
  background: transparent;
  border: none;
  border-radius: 10px;
  color: var(--muted);
  cursor: pointer;
}
.toggle .on {
  background: var(--primary);
  color: var(--fg);
}
h3 small {
  font-size: 14px;
  font-weight: 600;
  color: var(--muted);
  margin-left: 6px;
}
.g-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
  color: var(--muted);
}
.g-head b {
  margin-left: auto;
  color: var(--fg);
  font-size: 18px;
}
.g-edit {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
  padding: 8px 8px 8px 14px;
  background: #fff5f5;
  border-radius: 12px;
  font-size: 14px;
  color: var(--muted);
}
.routine-note {
  font-size: 14px;
  color: #0c8599;
  font-weight: 600;
  padding: 0 6px;
}
.danger {
  color: #e03131;
  border: 2px solid #ffc9c9;
}
.card :deep(.task) {
  box-shadow: none;
  border: 2px solid #f3ede1;
}
</style>
