<script setup>
import { ref, computed, watch } from 'vue'
import { db } from '../db.js'
import { today, settings, useLive, addAssignment } from '../store.js'
import { addDays, range, md, weekday, relName, daysBetween } from '../dates.js'
import { SCOPES, BASE_SUBJECTS, TEMPLATES, MINUTE_CHOICES, subjectColor, fmtMinutes, guessMinutes } from '../catalog.js'
import { ask, toast } from '../ui.js'
import { assignNext, unassignLast, nextNumberedTitles } from '../distribute.js'
import { routineOn } from '../routines.js'

defineOptions({ name: 'AddView' })
const emit = defineEmits(['saved'])

// 某天任务超过这么多件、或预估时间超过这么多分钟，就标橙色，提醒分散安排
const DAY_SOFT_LIMIT = 6
const DAY_SOFT_MINUTES = 120

const scope = ref('school')
const subject = ref('')
const customSubject = ref('')
const addingSubject = ref(false)
const dueDate = ref('')
const items = ref([]) // [{ key, title, minutes, days: [] }]，minutes 为 0 表示没填
const customTitle = ref('')
const bulkCount = ref(5)
// byDay：每天点 +/− 定做几件，作业按顺序往里放；byItem：每件作业分别点哪几天做
const planMode = ref('byDay')
let seq = 0

const subjects = computed(() => [...BASE_SUBJECTS, ...settings.value.customSubjects])
const dueChoices = computed(() => range(addDays(today.value, 1), addDays(today.value, 14)))
const planDays = computed(() => (dueDate.value ? range(today.value, dueDate.value) : []))

const chips = computed(() => {
  const s = subject.value
  const list = [...(settings.value.recentTitles[s] ?? []), ...(TEMPLATES[s] ?? [])]
  return [...new Set(list)]
})

// 每天已有几件任务、预估多少分钟，选日期时能看到哪天已经很满
const existing = useLive(
  () => db.tasks.where('planDate').aboveOrEqual(today.value).toArray(),
  [today],
  [],
)
const routines = useLive(() => db.routines.toArray(), [], [])
const load = computed(() => {
  const out = {}
  const add = (d, minutes) => {
    const x = (out[d] ??= { n: 0, min: 0 })
    x.n += 1
    x.min += minutes || 0
  }
  for (const t of existing.value) add(t.planDate, t.minutes)
  for (const it of items.value) for (const d of it.days) add(d, it.minutes)
  // 今天的例行任务已经在 existing 里了，以后的还没生成，按设置算上
  for (const d of planDays.value) {
    if (d > today.value) for (const r of routines.value) if (routineOn(r, d)) add(d, r.minutes)
  }
  return out
})
const loadN = (d) => load.value[d]?.n ?? 0
const loadMin = (d) => load.value[d]?.min ?? 0
const isBusy = (d) => loadN(d) > DAY_SOFT_LIMIT || loadMin(d) > DAY_SOFT_MINUTES
const loadText = (d) => `${loadN(d)} 件${loadMin(d) ? ` · ${fmtMinutes(loadMin(d))}` : ''}`

const minuteLabel = (m) => (m ? fmtMinutes(m) : '多久？')
function setAllMinutes(e) {
  const m = Number(e.target.value)
  if (m) for (const it of items.value) it.minutes = m
  e.target.value = ''
}

// 截止日期改早了，超出范围的已选日期要去掉
watch(dueDate, (d) => {
  for (const it of items.value) it.days = it.days.filter((x) => x <= d)
})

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

function addItem(title) {
  title = title.trim()
  if (!title) return
  items.value.push({ key: ++seq, title, minutes: guessMinutes(title), days: [] })
}
function addCustomItem() {
  addItem(customTitle.value)
  customTitle.value = ''
}
const removeItem = (i) => items.value.splice(i, 1)

function addBulk() {
  for (const t of nextNumberedTitles(items.value, bulkCount.value)) addItem(t)
}
const stepBulk = (n) => (bulkCount.value = Math.min(20, Math.max(1, bulkCount.value + n)))

const unassigned = computed(() => items.value.filter((it) => !it.days.length))
const onDay = (d) => items.value.filter((it) => it.days.includes(d))
function plusDay(d) {
  if (!assignNext(items.value, d)) toast('作业都分好了')
}
const minusDay = (d) => unassignLast(items.value, d)

function toggleDay(it, d) {
  const i = it.days.indexOf(d)
  if (i === -1) it.days.push(d)
  else it.days.splice(i, 1)
  it.days.sort()
}

const finalSubject = computed(() => subject.value.trim())
const missing = computed(() => {
  if (!finalSubject.value) return '先选学科'
  if (!dueDate.value) return '选一下哪天交'
  if (!items.value.length) return '加上要做的作业'
  const empty = items.value.find((it) => !it.days.length)
  if (empty) {
    return planMode.value === 'byDay' ? `还有 ${unassigned.value.length} 件没分到哪天` : `「${empty.title}」还没选哪天做`
  }
  return ''
})
const totalTasks = computed(() => items.value.reduce((n, it) => n + it.days.length, 0))
const totalMinutes = computed(() => items.value.reduce((n, it) => n + it.days.length * (it.minutes || 0), 0))
const totalText = computed(
  () => `一共 ${totalTasks.value} 件任务${totalMinutes.value ? `，约 ${fmtMinutes(totalMinutes.value)}` : ''}`,
)

async function save() {
  if (missing.value) return toast(missing.value)
  const withMin = (it) => (it.minutes ? `${it.title}（${fmtMinutes(it.minutes)}）` : it.title)
  const dayMin = (d) => {
    const m = onDay(d).reduce((n, it) => n + (it.minutes || 0), 0)
    return m ? `，约 ${fmtMinutes(m)}` : ''
  }
  const lines =
    planMode.value === 'byDay'
      ? planDays.value
          .filter((d) => onDay(d).length)
          .map((d) => `· ${md(d)}${weekday(d)}：${onDay(d).map(withMin).join('、')}${dayMin(d)}`)
      : items.value.map((it) => `· ${withMin(it)}：${it.days.map((d) => `${md(d)}${weekday(d)}`).join('、')}`)
  const ok = await ask(`${finalSubject.value}作业，${md(dueDate.value)} 交\n${lines.join('\n')}`, { okText: '就这么安排' })
  if (!ok) return
  await addAssignment({
    scope: scope.value,
    subject: finalSubject.value,
    dueDate: dueDate.value,
    items: items.value.map(({ title, minutes, days }) => ({ title, minutes, days: [...days] })),
  })
  toast(`安排好了 ${totalTasks.value} 件任务`)
  items.value = []
  dueDate.value = ''
  emit('saved')
}
</script>

<template>
  <div>
    <h2>布置作业</h2>

    <div class="card">
      <h3>1. 哪里的作业</h3>
      <div class="chips">
        <button v-for="s in SCOPES" :key="s.id" class="chip big" :class="{ on: scope === s.id }" @click="scope = s.id">
          {{ s.label }}
        </button>
      </div>

      <h3>2. 什么学科</h3>
      <div class="chips">
        <button
          v-for="s in subjects"
          :key="s"
          class="chip big"
          :class="{ on: subject === s }"
          :style="subject === s ? { background: subjectColor(s), borderColor: subjectColor(s), color: '#fff' } : {}"
          @click="pickSubject(s)"
        >
          {{ s }}
        </button>
        <button v-if="!addingSubject" class="chip big dashed" @click="addingSubject = true">+ 其他</button>
      </div>
      <div v-if="addingSubject" class="inline">
        <input v-model="customSubject" placeholder="学科名，比如：科学、钢琴" @keyup.enter="confirmCustomSubject" />
        <button class="btn" @click="confirmCustomSubject">好</button>
      </div>

      <h3>3. 哪天交</h3>
      <div class="chips">
        <button
          v-for="d in dueChoices"
          :key="d"
          class="day"
          :class="{ on: dueDate === d }"
          @click="dueDate = d"
        >
          <b>{{ md(d) }}</b><span>{{ relName(d, today) }}</span>
        </button>
      </div>
    </div>

    <div v-if="finalSubject && dueDate" class="card">
      <h3>4. 有哪些作业</h3>
      <p class="hint">点一下加上</p>
      <div class="chips">
        <button v-for="c in chips" :key="c" class="chip" @click="addItem(c)">+ {{ c }}</button>
      </div>
      <div class="inline">
        <input v-model="customTitle" placeholder="自己写，比如：背单词 Unit3" @keyup.enter="addCustomItem" />
        <button class="btn" :disabled="!customTitle.trim()" @click="addCustomItem">加上</button>
      </div>
      <div class="bulk">
        <span>一次加好几个</span>
        <div class="stepper">
          <button aria-label="少一个" :disabled="bulkCount <= 1" @click="stepBulk(-1)">−</button>
          <b>{{ bulkCount }}</b>
          <button aria-label="多一个" :disabled="bulkCount >= 20" @click="stepBulk(1)">+</button>
        </div>
        <button class="btn small" @click="addBulk">加上 {{ bulkCount }} 个</button>
      </div>

      <div v-if="items.length" class="added">
        <div class="added-head">
          <p class="hint">已经加了 {{ items.length }} 件，名字可以点进去改。时间是估的，不准就改一下</p>
          <select v-if="items.length > 1" class="min-select all" aria-label="全部设成" @change="setAllMinutes">
            <option value="">全部设成…</option>
            <option v-for="m in MINUTE_CHOICES.filter(Boolean)" :key="m" :value="m">{{ fmtMinutes(m) }}</option>
          </select>
        </div>
        <div v-for="(it, i) in items" :key="it.key" class="item-head">
          <input v-model="it.title" class="item-title" />
          <select v-model.number="it.minutes" class="min-select" :class="{ unset: !it.minutes }" aria-label="预估时间">
            <option v-for="m in MINUTE_CHOICES" :key="m" :value="m">{{ minuteLabel(m) }}</option>
          </select>
          <button class="del" aria-label="删除" @click="removeItem(i)">✕</button>
        </div>
      </div>
    </div>

    <div v-if="items.length" class="card">
      <h3>5. 哪天做</h3>
      <div class="modes">
        <button :class="{ on: planMode === 'byDay' }" @click="planMode = 'byDay'">每天做几件</button>
        <button :class="{ on: planMode === 'byItem' }" @click="planMode = 'byItem'">每件分别选日子</button>
      </div>
      <p class="hint">还有 {{ daysBetween(today, dueDate) + 1 }} 天，别都堆到最后一天</p>

      <template v-if="planMode === 'byDay'">
        <p class="pool" :class="{ done: !unassigned.length }">
          <template v-if="unassigned.length">
            还没分 {{ unassigned.length }} 件：{{ unassigned.map((it) => it.title).join('、') }}
          </template>
          <template v-else>全部分好了 ✓</template>
        </p>
        <div v-for="d in planDays" :key="d" class="dayrow" :class="{ busy: isBusy(d) }">
          <div class="dr-date">
            <b>{{ relName(d, today) }}</b><span>{{ md(d) }}{{ relName(d, today) === weekday(d) ? '' : ` ${weekday(d)}` }}</span>
          </div>
          <div class="stepper">
            <button aria-label="少一件" :disabled="!onDay(d).length" @click="minusDay(d)">−</button>
            <b>{{ onDay(d).length }}</b>
            <button aria-label="多一件" :disabled="!unassigned.length" @click="plusDay(d)">+</button>
          </div>
          <div class="dr-names">
            <span v-for="it in onDay(d)" :key="it.key">{{ it.title }}</span>
          </div>
          <em class="dr-load">这天一共 {{ loadText(d) }}</em>
        </div>
      </template>

      <template v-else>
      <p class="hint">同一件作业可以分到好几天做，每天都按填的时间算。日期下面是那天一共几件、多久</p>
      <div v-for="it in items" :key="it.key" class="item">
        <div class="item-name">
          {{ it.title }}<small v-if="it.minutes">每次 {{ fmtMinutes(it.minutes) }}</small>
        </div>
        <div class="chips">
          <button
            v-for="d in planDays"
            :key="d"
            class="day"
            :class="{ on: it.days.includes(d), busy: isBusy(d) }"
            @click="toggleDay(it, d)"
          >
            <b>{{ relName(d, today) }}</b><span>{{ md(d) }}</span>
            <em>{{ loadN(d) }} 件</em>
            <em v-if="loadMin(d)">{{ fmtMinutes(loadMin(d)) }}</em>
          </button>
        </div>
      </div>
      </template>
    </div>

    <div class="footer">
      <span class="hint">{{ missing || totalText }}</span>
      <button class="btn" :disabled="!!missing" @click="save">安排好了</button>
    </div>
  </div>
</template>

<style scoped>
h3 {
  margin: 18px 0 10px;
}
h3:first-child {
  margin-top: 0;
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
.chip.big {
  font-size: 19px;
  font-weight: 700;
  padding: 10px 22px;
}
.chip.on {
  background: var(--primary);
  border-color: var(--primary);
}
.chip.dashed {
  border-style: dashed;
  color: var(--muted);
}
.inline {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}
.inline .btn {
  flex: none;
}
.hint {
  font-size: 14px;
  color: var(--muted);
  margin-bottom: 10px;
}
.day {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 64px;
  padding: 8px 6px;
  background: #fff;
  border: 2px solid var(--border);
  border-radius: 12px;
  cursor: pointer;
  color: var(--fg);
}
.day b {
  font-size: 16px;
}
.day span {
  font-size: 13px;
  color: var(--muted);
}
.day em {
  font-style: normal;
  font-size: 12px;
  color: var(--muted);
  margin-top: 2px;
}
.day.busy em {
  color: #e8590c;
  font-weight: 700;
}
.day.on {
  background: var(--primary);
  border-color: var(--primary);
}
.day.on span,
.day.on em {
  color: var(--fg);
}
.item {
  padding: 12px 0;
  border-top: 1px solid var(--border);
}
.item:first-of-type {
  border-top: none;
}
.item-head {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
}
.item-title {
  font-weight: 700;
  padding: 8px 12px;
}
.item-name {
  font-size: 17px;
  font-weight: 700;
  margin-bottom: 10px;
}
.item-name small {
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
  margin-left: 8px;
}
.added-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}
.added-head .hint {
  margin: 0;
}
.min-select {
  flex: none;
  width: 128px;
  font-size: 16px;
  padding: 8px 10px;
  font-weight: 600;
}
.min-select.unset {
  color: var(--muted);
  border-style: dashed;
}
.min-select.all {
  width: auto;
  font-size: 14px;
  padding: 6px 10px;
}
.bulk {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 12px;
  font-size: 16px;
}
.stepper {
  display: flex;
  align-items: center;
  gap: 4px;
}
.stepper button {
  width: 40px;
  height: 40px;
  font-size: 22px;
  font-weight: 700;
  background: var(--bg);
  border: 2px solid var(--border);
  border-radius: 10px;
  cursor: pointer;
  color: var(--fg);
  touch-action: manipulation;
}
.stepper button:disabled {
  opacity: 0.35;
}
.stepper b {
  min-width: 32px;
  text-align: center;
  font-size: 20px;
}
.added {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
}
.added .item-head {
  margin-bottom: 8px;
}
.modes {
  display: flex;
  background: var(--bg);
  border-radius: 12px;
  padding: 4px;
  margin-bottom: 12px;
}
.modes button {
  flex: 1;
  padding: 10px;
  font-size: 16px;
  font-weight: 700;
  background: transparent;
  border: none;
  border-radius: 10px;
  color: var(--muted);
  cursor: pointer;
}
.modes button.on {
  background: #fff;
  color: var(--fg);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
}
.pool {
  padding: 10px 14px;
  border-radius: 12px;
  background: #fff4e6;
  color: #d9480f;
  font-weight: 600;
  margin-bottom: 8px;
}
.pool.done {
  background: #e6fcf5;
  color: #087f5b;
}
.dayrow {
  display: grid;
  grid-template-columns: 96px auto 1fr;
  grid-template-areas: 'date step names' 'date step load';
  align-items: center;
  column-gap: 14px;
  padding: 10px 0;
  border-top: 1px solid var(--border);
}
.dr-date {
  grid-area: date;
  display: flex;
  flex-direction: column;
}
.dr-date b {
  font-size: 17px;
}
.dr-date span {
  font-size: 13px;
  color: var(--muted);
}
.dayrow .stepper {
  grid-area: step;
}
.dr-names {
  grid-area: names;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.dr-names span {
  font-size: 13px;
  background: var(--bg);
  border-radius: 999px;
  padding: 2px 10px;
}
.dr-load {
  grid-area: load;
  font-style: normal;
  font-size: 12px;
  color: var(--muted);
}
.dayrow.busy .dr-load {
  color: #e8590c;
  font-weight: 700;
}
.del {
  font-size: 18px;
  color: var(--muted);
  padding: 8px;
  background: none;
  border: none;
  cursor: pointer;
}
.footer {
  position: sticky;
  bottom: calc(84px + env(safe-area-inset-bottom));
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: #fff;
  border-radius: 18px;
  padding: 12px 12px 12px 18px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08);
}
.footer .hint {
  margin: 0;
  font-size: 15px;
}
</style>
