<script setup>
import { ref, computed, watch } from 'vue'
import { db } from '../db.js'
import { today, settings, useLive, addRoutine, deleteRoutine } from '../store.js'
import { BASE_SUBJECTS, MINUTE_CHOICES, subjectColor, fmtMinutes, guessMinutes } from '../catalog.js'
import { WEEK_ORDER, weekShort, DAY_PRESETS, ROUTINE_TEMPLATES, daysLabel, routineOn } from '../routines.js'
import { ask, toast } from '../ui.js'

const routines = useLive(
  async () => (await db.routines.toArray()).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  [],
  [],
)

const title = ref('')
const subject = ref('')
const customSubject = ref('')
const addingSubject = ref(false)
const DEFAULT_MINUTES = 10
const minutes = ref(DEFAULT_MINUTES)
// 时间跟着名字估，自己选过时间就不再改
const minutesPicked = ref(false)
watch(title, (t) => {
  if (!minutesPicked.value) minutes.value = guessMinutes(t, DEFAULT_MINUTES)
})
const days = ref([...DAY_PRESETS[0].days])

// 模板带的学科（比如"运动"）不在列表里时也要能显示出来
const subjects = computed(() => [...new Set([...BASE_SUBJECTS, ...settings.value.customSubjects, subject.value].filter(Boolean))])

function pickTemplate(t) {
  title.value = t.title
  subject.value = t.subject
  addingSubject.value = false
}
function pickSubject(s) {
  subject.value = s
  addingSubject.value = false
}
function confirmCustomSubject() {
  const s = customSubject.value.trim()
  if (!s) return
  pickSubject(s)
  customSubject.value = ''
}

const sameDays = (a) => a.length === days.value.length && a.every((d) => days.value.includes(d))
function toggleDay(d) {
  const i = days.value.indexOf(d)
  if (i === -1) days.value.push(d)
  else days.value.splice(i, 1)
}

const minuteLabel = (m) => (m ? fmtMinutes(m) : '多久？')

const missing = computed(() => {
  if (!title.value.trim()) return '写一下每天做什么'
  if (!subject.value.trim()) return '选一下学科'
  if (!days.value.length) return '选一下哪几天做'
  return ''
})

async function save() {
  if (missing.value) return toast(missing.value)
  const t = title.value.trim()
  const s = subject.value.trim()
  const when = daysLabel(days.value)
  const mins = minutes.value ? `，每次 ${fmtMinutes(minutes.value)}` : ''
  if (!(await ask(`${when}都要「${t}」（${s}${mins}）\n从今天开始，会自动排进每天的任务里。`, { okText: '好，就这样' }))) {
    return
  }
  await addRoutine({ subject: s, title: t, minutes: minutes.value, days: days.value })
  toast(`加好了：${when}${t}`)
  minutesPicked.value = false
  title.value = ''
}

async function doDelete(r) {
  let msg
  if (r.startDate === today.value) msg = `删除「${r.title}」？\n今天刚加的，今天那件也一起删掉。`
  else if (routineOn(r, today.value)) msg = `以后不再安排「${r.title}」？\n今天的已经排上了，还是要做完。`
  else msg = `以后不再安排「${r.title}」？`
  if (!(await ask(msg, { okText: '不再安排' }))) return
  await deleteRoutine(r)
  toast('好的，以后不再安排')
}
</script>

<template>
  <div>
    <h2>每天例行</h2>
    <div v-for="r in routines" :key="r.id" class="routine">
      <div class="r-body">
        <div class="r-title">{{ r.title }}</div>
        <div class="r-meta">
          <span class="subject-tag" :style="{ background: subjectColor(r.subject) }">{{ r.subject }}</span>
          <b>{{ daysLabel(r.days) }}</b>
          <span v-if="r.minutes">⏱ {{ fmtMinutes(r.minutes) }}</span>
        </div>
      </div>
      <button class="del" aria-label="不再安排" @click="doDelete(r)">✕</button>
    </div>
    <p v-if="!routines.length" class="empty">还没有每天都要做的事</p>

    <div class="card">
      <h3>加一个每天都做的事</h3>
      <p class="hint">比如每天读书、练字，加好以后每天自动出现在"今天"里，不能挪到明天</p>

      <h4>做什么</h4>
      <div class="chips">
        <button
          v-for="t in ROUTINE_TEMPLATES"
          :key="t.title"
          class="chip"
          :class="{ on: title === t.title }"
          @click="pickTemplate(t)"
        >
          {{ t.title }}
        </button>
      </div>
      <input v-model="title" class="title-input" placeholder="自己写，比如：读书 30 页" />

      <h4>什么学科</h4>
      <div class="chips">
        <button
          v-for="s in subjects"
          :key="s"
          class="chip"
          :class="{ on: subject === s }"
          :style="subject === s ? { background: subjectColor(s), borderColor: subjectColor(s), color: '#fff' } : {}"
          @click="pickSubject(s)"
        >
          {{ s }}
        </button>
        <button v-if="!addingSubject" class="chip dashed" @click="addingSubject = true">+ 其他</button>
      </div>
      <div v-if="addingSubject" class="inline">
        <input v-model="customSubject" placeholder="比如：运动、钢琴" @keyup.enter="confirmCustomSubject" />
        <button class="btn" @click="confirmCustomSubject">好</button>
      </div>

      <h4>每次多久</h4>
      <select
        v-model.number="minutes"
        class="min-select"
        :class="{ unset: !minutes }"
        aria-label="预估时间"
        @change="minutesPicked = true"
      >
        <option v-for="m in MINUTE_CHOICES" :key="m" :value="m">{{ minuteLabel(m) }}</option>
      </select>

      <h4>哪几天做</h4>
      <div class="chips">
        <button
          v-for="p in DAY_PRESETS"
          :key="p.label"
          class="chip"
          :class="{ on: sameDays(p.days) }"
          @click="days = [...p.days]"
        >
          {{ p.label }}
        </button>
      </div>
      <div class="week">
        <button v-for="d in WEEK_ORDER" :key="d" :class="{ on: days.includes(d) }" @click="toggleDay(d)">
          {{ weekShort(d) }}
        </button>
      </div>

      <div class="foot">
        <span class="hint">{{ missing || `${daysLabel(days)}做` }}</span>
        <button class="btn" :disabled="!!missing" @click="save">加上</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.routine {
  display: flex;
  align-items: center;
  gap: 14px;
  background: #fff;
  border-radius: 18px;
  padding: 14px 16px;
  margin-bottom: 10px;
  box-shadow: 0 2px 0 #f0e6d2;
}
.r-body {
  flex: 1;
  min-width: 0;
}
.r-title {
  font-size: 21px;
  font-weight: 600;
}
.r-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  margin-top: 4px;
  font-size: 14px;
  color: var(--muted);
}
.r-meta b {
  color: #0c8599;
}
.empty {
  padding: 20px;
}
h4 {
  font-size: 16px;
  margin: 18px 0 10px;
}
.hint {
  font-size: 14px;
  color: var(--muted);
  line-height: 1.5;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.chip {
  padding: 8px 14px;
  font-size: 16px;
  background: #fff;
  border: 2px solid var(--border);
  border-radius: 999px;
  cursor: pointer;
  color: var(--fg);
}
.chip.on {
  background: var(--primary);
  border-color: var(--primary);
  font-weight: 700;
}
.chip.dashed {
  border-style: dashed;
  color: var(--muted);
}
.title-input {
  margin-top: 10px;
  font-weight: 700;
}
.inline {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}
.inline .btn {
  flex: none;
}
.min-select {
  width: 160px;
  font-size: 16px;
  padding: 8px 10px;
  font-weight: 600;
}
.min-select.unset {
  color: var(--muted);
  border-style: dashed;
}
.week {
  display: flex;
  gap: 6px;
  margin-top: 10px;
}
.week button {
  flex: 1;
  height: 44px;
  font-size: 17px;
  font-weight: 700;
  background: #fff;
  border: 2px solid var(--border);
  border-radius: 12px;
  color: var(--muted);
  cursor: pointer;
  touch-action: manipulation;
}
.week button.on {
  background: var(--primary);
  border-color: var(--primary);
  color: var(--fg);
}
.foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 20px;
}
.del {
  font-size: 18px;
  color: var(--muted);
  padding: 8px;
  background: none;
  border: none;
  cursor: pointer;
}
</style>
