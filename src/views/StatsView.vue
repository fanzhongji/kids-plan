<script setup>
import { ref, computed } from 'vue'
import { today, settings, useStars, redeem } from '../store.js'
import { addDays, range, md, weekday, toKey } from '../dates.js'
import { subjectColor, fmtMinutes } from '../catalog.js'
import { fullDay, summarize } from '../stats.js'
import { ask, toast } from '../ui.js'

const emit = defineEmits(['go'])

const RANGES = [
  { n: 7, label: '近 7 天' },
  { n: 30, label: '近 30 天' },
]
const span = ref(7)

const stars = useStars()
const tasks = computed(() => stars.value.tasks)
const days = computed(() => stars.value.days)
const streak = computed(() => stars.value.streak)
const todayStars = computed(() => stars.value.byDay.get(today.value)?.total ?? 0)
const recent = computed(() => [...settings.value.redemptions].reverse().slice(0, 3))
const when = (iso) => md(toKey(new Date(iso)))

async function doRedeem(r) {
  if (!(await ask(`用 ${r.cost} 颗星星换「${r.title}」？\n换完还剩 ${stars.value.balance - r.cost} 颗。`, { okText: '兑换' }))) return
  try {
    await redeem(r.id)
    toast(`换好了：${r.title}`)
  } catch (e) {
    toast(e.message)
  }
}

// 汇总只算已经过去的日子，今天还在做，只在柱子里显示
const from = computed(() => addDays(today.value, -span.value))
const sum = computed(() => summarize(tasks.value, days.value, from.value, addDays(today.value, -1)))
const pct = (x) => `${Math.round(x * 100)}%`

const bars = computed(() => {
  const list = range(from.value, today.value).map((d) => days.value.get(d) ?? { day: d, total: 0, onTime: 0, late: 0, missed: 0, pending: 0 })
  const max = Math.max(1, ...list.map((s) => s.total))
  return list.map((s, i) => ({
    ...s,
    full: fullDay(s),
    isToday: s.day === today.value,
    h: (k) => `${(s[k] / max) * 100}%`,
    label: span.value === 7 ? weekday(s.day).slice(1) : i % 5 === 0 || s.day === today.value ? md(s.day) : '',
  }))
})

const starBars = computed(() => {
  const list = bars.value.map((b) => ({ ...b, stars: stars.value.byDay.get(b.day)?.total ?? 0 }))
  const max = Math.max(1, ...list.map((b) => b.stars))
  return list.map((b) => ({ ...b, sh: `${(b.stars / max) * 100}%` }))
})
const starsInSpan = computed(() => starBars.value.reduce((n, b) => n + b.stars, 0))
</script>

<template>
  <div>
    <div class="header">
      <h2>统计</h2>
      <div class="toggle">
        <button v-for="r in RANGES" :key="r.n" :class="{ on: span === r.n }" @click="span = r.n">{{ r.label }}</button>
      </div>
    </div>

    <div class="card">
      <div class="wallet">
        <div class="star-big">⭐ <b>{{ stars.balance }}</b> <span>颗可以用</span></div>
        <div class="sub">今天 +{{ todayStars }} · 一共得了 {{ stars.earned }} · 换掉了 {{ stars.spent }}</div>
      </div>
      <p class="rule">每完成一件 1 颗（补做也算）；当天全部完成再 1 颗；连续全部完成 3/7/14/30 天再给 1/3/5/10 颗，30 天以后每多 7 天再给 3 颗</p>
      <div v-for="r in settings.rewards" :key="r.id" class="reward">
        <span class="t">{{ r.title }}</span>
        <span class="cost">{{ r.cost }} ⭐</span>
        <button class="btn small" :disabled="stars.balance < r.cost" @click="doRedeem(r)">兑换</button>
      </div>
      <p v-if="!settings.rewards.length" class="hint-link" @click="emit('go', 'settings')">还没有奖励，爸爸妈妈可以在设置里加 →</p>
      <div v-if="recent.length" class="recent">
        最近换的：<span v-for="r in recent" :key="r.id">{{ when(r.at) }} {{ r.title }}（{{ r.cost }} ⭐）</span>
      </div>
    </div>

    <div class="card streak">
      <div class="fire">🔥</div>
      <div>
        <div class="big">连续全部完成 <b>{{ streak.current }}</b> 天</div>
        <div class="sub">最长一次连续 {{ streak.best }} 天 · 没任务的日子跳过 · 还欠着以前的作业，那天不算全部完成</div>
      </div>
    </div>

    <div v-if="sum.planned" class="card">
      <h3>{{ span }} 天里</h3>
      <div class="nums">
        <div><b>{{ pct(sum.rate) }}</b><span>按时完成</span></div>
        <div><b>{{ sum.fullDays }}<small>/{{ sum.activeDays }}</small></b><span>全部完成的天</span></div>
        <div><b>{{ sum.onTime }}<small>/{{ sum.planned }}</small></b><span>按时完成的件数</span></div>
        <div><b class="green">{{ sum.early }}</b><span>提前做的</span></div>
        <div><b class="orange">{{ sum.late }}</b><span>过后补做的</span></div>
        <div><b class="red">{{ sum.missed }}</b><span>没做的</span></div>
        <div><b>{{ sum.moved }}</b><span>挪到明天</span></div>
        <div v-if="sum.minutes"><b class="time">{{ fmtMinutes(sum.minutes) }}</b><span>按时做完的预估时间</span></div>
      </div>
    </div>

    <div class="card">
      <h3>每天</h3>
      <div class="chart" :class="{ dense: span > 7 }">
        <div v-for="b in bars" :key="b.day" class="col" :class="{ today: b.isToday }">
          <div class="mark">{{ b.full ? '✓' : '' }}</div>
          <div class="stack">
            <div class="seg pending" :style="{ height: b.h('pending') }" />
            <div class="seg missed" :style="{ height: b.h('missed') }" />
            <div class="seg late" :style="{ height: b.h('late') }" />
            <div class="seg ontime" :style="{ height: b.h('onTime') }" />
          </div>
          <div class="lbl">{{ b.label }}</div>
        </div>
      </div>
      <div class="legend">
        <span><i class="ontime" />按时</span>
        <span><i class="late" />补做</span>
        <span><i class="missed" />没做</span>
        <span><i class="pending" />今天还没做</span>
        <span>✓ 全部完成</span>
      </div>
    </div>

    <div class="card">
      <h3>每天得的星星 <small>共 {{ starsInSpan }} 颗</small></h3>
      <div class="chart short" :class="{ dense: span > 7 }">
        <div v-for="b in starBars" :key="b.day" class="col" :class="{ today: b.isToday }">
          <div class="mark star-n">{{ b.stars && span === 7 ? b.stars : '' }}</div>
          <div class="stack">
            <div class="seg gold" :style="{ height: b.sh }" />
          </div>
          <div class="lbl">{{ b.label }}</div>
        </div>
      </div>
    </div>

    <div v-if="sum.subjects.length" class="card">
      <h3>各学科按时完成</h3>
      <div v-for="s in sum.subjects" :key="s.subject" class="subj">
        <span class="subject-tag" :style="{ background: subjectColor(s.subject) }">{{ s.subject }}</span>
        <div class="track"><div :style="{ width: pct(s.onTime / s.total), background: subjectColor(s.subject) }" /></div>
        <span class="frac">{{ s.onTime }}/{{ s.total }}</span>
      </div>
    </div>

    <div v-if="sum.slipped.length" class="card">
      <h3>常没按时做完的</h3>
      <div v-for="s in sum.slipped" :key="s.subject + s.title" class="slip">
        <span class="subject-tag" :style="{ background: subjectColor(s.subject) }">{{ s.subject }}</span>
        <span class="t">{{ s.title }}</span>
        <b>{{ s.n }} 次</b>
      </div>
    </div>

    <p v-if="!sum.planned" class="empty">最近 {{ span }} 天还没有记录</p>
  </div>
</template>

<style scoped>
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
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
.star-big {
  font-size: 22px;
  font-weight: 700;
}
.star-big b {
  font-size: 40px;
  color: #f08c00;
}
.star-big span {
  font-size: 16px;
  color: var(--muted);
}
.rule {
  font-size: 13px;
  color: var(--muted);
  line-height: 1.5;
  margin: 8px 0 12px;
}
.reward {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 0;
  border-top: 2px solid #f8f4ec;
}
.reward .t {
  flex: 1;
  font-size: 18px;
  font-weight: 600;
}
.reward .cost {
  font-weight: 700;
  color: #f08c00;
}
.hint-link {
  color: var(--muted);
  font-size: 15px;
  cursor: pointer;
}
.recent {
  margin-top: 10px;
  font-size: 13px;
  color: var(--muted);
}
.recent span + span::before {
  content: '、';
}
h3 small {
  font-size: 14px;
  color: var(--muted);
  margin-left: 6px;
}
.chart.short {
  height: 110px;
}
.gold {
  background: #ffd43b;
}
.star-n {
  color: #f08c00;
}
.streak {
  display: flex;
  align-items: center;
  gap: 16px;
}
.fire {
  font-size: 44px;
}
.big {
  font-size: 20px;
  font-weight: 700;
}
.big b {
  font-size: 32px;
  color: #e8590c;
}
.sub {
  color: var(--muted);
  font-size: 14px;
  margin-top: 2px;
}
.nums {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px 8px;
}
.nums div {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}
.nums b {
  font-size: 26px;
}
.nums b small {
  font-size: 15px;
  color: var(--muted);
}
.nums b.time {
  font-size: 17px;
  line-height: 31px;
}
.nums span {
  font-size: 13px;
  color: var(--muted);
}
.green {
  color: #2f9e44;
}
.orange {
  color: #e8590c;
}
.red {
  color: #e03131;
}
.chart {
  display: flex;
  gap: 6px;
  height: 160px;
  align-items: stretch;
}
.chart.dense {
  gap: 2px;
}
.col {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 0;
}
.mark {
  height: 18px;
  font-size: 14px;
  font-weight: 800;
  color: var(--ok);
}
.stack {
  flex: 1;
  width: 100%;
  max-width: 36px;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  background: #faf7f0;
  border-radius: 6px;
  overflow: hidden;
}
.today .stack {
  outline: 2px solid var(--primary);
}
.seg {
  width: 100%;
}
.ontime {
  background: var(--ok);
}
.late {
  background: #ffa94d;
}
.missed {
  background: #ff8787;
}
.pending {
  background: #dee2e6;
}
.lbl {
  height: 20px;
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
  margin-top: 4px;
}
.today .lbl {
  color: var(--fg);
  font-weight: 700;
}
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  margin-top: 10px;
  font-size: 13px;
  color: var(--muted);
}
.legend i {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 3px;
  margin-right: 4px;
}
.subj {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}
.track {
  flex: 1;
  height: 12px;
  background: #f1ece2;
  border-radius: 999px;
  overflow: hidden;
}
.track div {
  height: 100%;
}
.frac {
  font-weight: 700;
  min-width: 52px;
  text-align: right;
}
.slip {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
}
.slip .t {
  flex: 1;
  font-weight: 600;
}
.slip b {
  color: #e8590c;
}
</style>
