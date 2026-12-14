<script setup>
import { computed, watch } from 'vue'
import { db } from '../db.js'
import { today, settings, useLive, useStars, toggleDone, postpone, putBack, countPostponedOn } from '../store.js'
import { longDate, daysBetween, toKey, md } from '../dates.js'
import { postponeCheck } from '../rules.js'
import { SCOPES, sortTasks, sumMinutes, fmtMinutes } from '../catalog.js'
import { ask, toast } from '../ui.js'
import TaskItem from '../components/TaskItem.vue'

const emit = defineEmits(['go'])

const todayTasks = useLive(() => db.tasks.where('planDate').equals(today.value).toArray(), [today], [])

// 计划日期已过、还没做完的任务不会自动挪走，留在这里提醒。今天补完的也留着，方便撤销
// 例行任务过了当天就算了，不往后补
const overdue = useLive(
  async () => {
    const rows = await db.tasks.where('planDate').below(today.value).toArray()
    return sortTasks(rows.filter((t) => !t.routineId && (!t.doneAt || toKey(new Date(t.doneAt)) === today.value)))
  },
  [today],
  [],
)

const postponedToday = useLive(() => countPostponedOn(today.value), [today], 0)

const sections = computed(() => {
  const routines = sortTasks(todayTasks.value.filter((t) => t.routineId))
  const scoped = SCOPES.map((s) => ({
    ...s,
    tasks: sortTasks(todayTasks.value.filter((t) => !t.routineId && t.scope === s.id)),
  }))
  return [{ id: 'routine', label: '每天都做', tasks: routines }, ...scoped].filter((s) => s.tasks.length)
})

const total = computed(() => todayTasks.value.length)
const doneCount = computed(() => todayTasks.value.filter((t) => t.doneAt).length)
const allDone = computed(() => total.value > 0 && doneCount.value === total.value && !overdue.value.some((t) => !t.doneAt))

// 今天的任务（不含之前没完成的）还剩多少分钟
const leftMinutes = computed(() => sumMinutes(todayTasks.value.filter((t) => !t.doneAt)))

const leftPostpones = computed(() => Math.max(0, settings.value.maxPostponePerDay - postponedToday.value))

const needBackup = computed(() => {
  const t = settings.value.lastBackupAt
  if (!total.value && !overdue.value.length) return false
  return !t || Date.now() - new Date(t).getTime() > 7 * 86400000
})

const check = (t) => postponeCheck(t, { today: today.value, postponedToday: postponedToday.value, settings: settings.value })

async function doPostpone(task) {
  const c = check(task)
  if (!c.ok) return toast(c.reason)
  if (!(await ask(`把「${task.title}」挪到明天？\n今天还能挪 ${leftPostpones.value} 件。`, { okText: '挪到明天' }))) return
  try {
    await postpone(task.id)
    toast('已挪到明天')
  } catch (e) {
    toast(e.message)
  }
}

const stars = useStars()
const todayStars = computed(() => stars.value.byDay.get(today.value) ?? { total: 0, full: 0, streak: 0, run: 0 })

// 打勾后星星变多了才夸一句；刚打开页面、换天时的变化不算
let justToggled = false
watch(todayStars, (now, before) => {
  if (!justToggled || now.total === before.total) return
  justToggled = false
  const n = now.total - before.total
  if (n < 0) return
  if (now.streak && !before.streak) toast(`连续 ${now.run} 天全部完成！+${n} ⭐`)
  else if (now.full && !before.full) toast(`今天全部完成！+${n} ⭐`)
  else toast(`+${n} ⭐`)
})

async function doToggle(t) {
  justToggled = true
  try {
    await toggleDone(t.id)
  } catch (e) {
    justToggled = false
    toast(e.message)
  }
}

async function doPutBack(task) {
  if (!(await ask(`把「${task.title}」放回 ${md(task.advancedFrom)} 再做？`, { okText: '放回去' }))) return
  try {
    await putBack(task.id)
    toast(`已放回 ${md(task.advancedFrom)}`)
  } catch (e) {
    toast(e.message)
  }
}
</script>

<template>
  <div>
    <h2>今天 <small>{{ longDate(today) }}</small></h2>

    <div v-if="needBackup" class="banner" @click="emit('go', 'settings')">
      超过一周没备份了，点这里去导出备份 →
    </div>

    <div v-if="total" class="card progress">
      <div class="nums">
        <span><b>{{ doneCount }}</b> / {{ total }} 件完成</span>
        <span v-if="leftMinutes" class="left">还剩约 {{ fmtMinutes(leftMinutes) }}</span>
      </div>
      <div class="bar"><div :style="{ width: (doneCount / total) * 100 + '%' }" /></div>
      <div v-if="allDone" class="cheer">🎉 今天的计划全部完成！</div>
      <div v-else class="tip">今天还能挪 {{ leftPostpones }} 件到明天</div>
      <div class="stars" @click="emit('go', 'stats')">
        <span>⭐ 今天 <b>+{{ todayStars.total }}</b></span>
        <span>一共 <b>{{ stars.balance }}</b> 颗</span>
        <span v-if="stars.streak.current">🔥 连续 <b>{{ stars.streak.current }}</b> 天</span>
      </div>
    </div>

    <div v-if="overdue.length" class="section">
      <h3 class="warn">之前没完成的</h3>
      <TaskItem
        v-for="t in overdue"
        :key="t.id"
        :task="t"
        :late="daysBetween(t.planDate, today)"
        @toggle="doToggle(t)"
      />
    </div>

    <div v-for="s in sections" :key="s.id" class="section">
      <h3>{{ s.label }}</h3>
      <TaskItem
        v-for="t in s.tasks"
        :key="t.id"
        :task="t"
        :postponable="t.routineId || t.advancedFrom ? null : check(t)"
        :returnable="!!t.advancedFrom"
        @toggle="doToggle(t)"
        @postpone="doPostpone(t)"
        @return="doPutBack(t)"
      />
    </div>

    <div v-if="!total && !overdue.length" class="empty">
      <p>今天没有计划的任务</p>
      <button class="btn" style="margin-top: 20px" @click="emit('go', 'add')">去布置作业</button>
    </div>
  </div>
</template>

<style scoped>
h2 small {
  font-size: 18px;
  font-weight: 600;
  color: var(--muted);
  margin-left: 8px;
}
.banner {
  background: #fff3bf;
  border-radius: 14px;
  padding: 12px 16px;
  margin-bottom: 16px;
  font-weight: 600;
  cursor: pointer;
}
.progress .nums {
  font-size: 18px;
  margin-bottom: 10px;
}
.progress .nums {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
}
.progress .left {
  font-size: 16px;
  font-weight: 600;
  color: var(--muted);
}
.progress .nums b {
  font-size: 32px;
}
.bar {
  height: 14px;
  background: #f1ece2;
  border-radius: 999px;
  overflow: hidden;
}
.bar div {
  height: 100%;
  background: var(--ok);
  transition: width 0.3s;
}
.cheer {
  margin-top: 12px;
  font-size: 20px;
  font-weight: 700;
}
.tip {
  margin-top: 10px;
  color: var(--muted);
  font-size: 15px;
}
.stars {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 2px dashed #f1ece2;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
}
.stars b {
  font-size: 20px;
  color: #f08c00;
}
.warn {
  color: #e03131;
}
</style>
