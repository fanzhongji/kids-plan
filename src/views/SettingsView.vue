<script setup>
import { ref, computed } from 'vue'
import { db } from '../db.js'
import { settings, setSetting, useLive, ensureRoutineTasks, ensureStarsFrom, addReward, deleteReward } from '../store.js'
import { md, toKey } from '../dates.js'
import { ask, tell, toast } from '../ui.js'
import { buildBackup, shareBackup, parseBackup, restoreBackup } from '../backup.js'

// 提前把备份数据备好，点按钮时直接分享，iPad 的 Safari 才会弹出分享面板
const payload = useLive(
  async () =>
    buildBackup({
      tasks: await db.tasks.toArray(),
      groups: await db.groups.toArray(),
      routines: await db.routines.toArray(),
      settings: await db.settings.toArray(),
    }),
  [],
  null,
)

const lastBackup = computed(() => {
  const t = settings.value.lastBackupAt
  if (!t) return '还没备份过'
  const d = new Date(t)
  return `${d.getMonth() + 1}月${d.getDate()}日 ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
})

async function doBackup() {
  if (!payload.value) return
  try {
    if (await shareBackup(payload.value)) toast('备份好了')
  } catch (e) {
    tell(`导出失败：${e.message}`)
  }
}

const fileInput = ref()
async function onPickFile(e) {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file) return
  try {
    const data = parseBackup(await file.text())
    const when = new Date(data.exportedAt).toLocaleString('zh-CN')
    const routines = data.routines.length ? `、${data.routines.length} 条例行任务` : ''
    const ok = await ask(`用这个备份（${when}，${data.tasks.length} 件任务${routines}）替换现在的全部数据？`, {
      okText: '替换',
    })
    if (!ok) return
    await restoreBackup(data)
    await Promise.all([ensureRoutineTasks(), ensureStarsFrom()])
    toast('恢复好了')
  } catch (err) {
    tell(err.message)
  }
}

const BUILD_TIME = __BUILD_TIME__

const PER_TASK = [0, 1, 2]
const PER_DAY = [0, 1, 2, 3]

const rewardTitle = ref('')
const rewardCost = ref(10)
async function doAddReward() {
  const title = rewardTitle.value.trim()
  const cost = Math.round(Number(rewardCost.value))
  if (!title) return toast('写一下奖励是什么')
  if (!(cost > 0)) return toast('要几颗星星？写个大于 0 的数')
  rewardTitle.value = ''
  await addReward(title, cost)
  toast('加好了')
}
async function doDeleteReward(r) {
  if (!(await ask(`删掉奖励「${r.title}」？\n以前换过的记录还留着。`, { okText: '删除' }))) return
  await deleteReward(r.id)
}
const redemptions = computed(() => [...settings.value.redemptions].reverse())
const when = (iso) => {
  const d = new Date(iso)
  return `${md(toKey(d))} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
}
</script>

<template>
  <div>
    <h2>设置</h2>

    <div class="card">
      <h3>挪到明天的规则</h3>
      <p class="hint">没做完的任务可以挪到第二天，但不能超过交作业的日子</p>
      <div class="field">
        <span>每件任务最多挪几次</span>
        <div class="chips">
          <button
            v-for="n in PER_TASK"
            :key="n"
            class="chip"
            :class="{ on: settings.maxPostponePerTask === n }"
            @click="setSetting('maxPostponePerTask', n)"
          >
            {{ n === 0 ? '不能挪' : `${n} 次` }}
          </button>
        </div>
      </div>
      <div class="field">
        <span>每天最多挪几件</span>
        <div class="chips">
          <button
            v-for="n in PER_DAY"
            :key="n"
            class="chip"
            :class="{ on: settings.maxPostponePerDay === n }"
            @click="setSetting('maxPostponePerDay', n)"
          >
            {{ n === 0 ? '不能挪' : `${n} 件` }}
          </button>
        </div>
      </div>
    </div>

    <div class="card">
      <h3>星星奖励</h3>
      <p class="hint">
        写上可以用星星换的奖励。孩子在「统计」页点兑换，扣掉星星并留下记录。星星从 {{ settings.starsFrom ? md(settings.starsFrom) : '今天' }} 开始攒
      </p>
      <div v-for="r in settings.rewards" :key="r.id" class="reward">
        <span class="t">{{ r.title }}</span>
        <b>{{ r.cost }} ⭐</b>
        <button class="del" aria-label="删除" @click="doDeleteReward(r)">✕</button>
      </div>
      <div class="add-reward">
        <input v-model="rewardTitle" placeholder="奖励，比如：看动画 20 分钟" />
        <input v-model="rewardCost" class="cost" type="number" min="1" inputmode="numeric" aria-label="要几颗星星" />
        <span>⭐</span>
        <button class="btn small" @click="doAddReward">加上</button>
      </div>
      <template v-if="redemptions.length">
        <h4>兑换记录</h4>
        <div v-for="r in redemptions" :key="r.id" class="record">
          <span>{{ when(r.at) }}</span>
          <span class="t">{{ r.title }}</span>
          <b>-{{ r.cost }} ⭐</b>
        </div>
      </template>
    </div>

    <div class="card">
      <h3>备份</h3>
      <p class="hint">数据只存在这台 iPad 上。建议每周导出一次，存到"文件"或用隔空投送发给家长</p>
      <p class="last">上次备份：{{ lastBackup }}</p>
      <div class="row">
        <button class="btn" @click="doBackup">导出备份</button>
        <button class="btn ghost" @click="fileInput.click()">从备份恢复</button>
        <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="onPickFile" />
      </div>
    </div>

    <p class="version">版本 {{ BUILD_TIME }}</p>
  </div>
</template>

<style scoped>
.hint {
  color: var(--muted);
  font-size: 14px;
  margin-bottom: 14px;
  line-height: 1.5;
}
.field {
  margin-bottom: 16px;
}
.field > span {
  display: block;
  font-weight: 600;
  margin-bottom: 8px;
}
.chips {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.chip {
  padding: 8px 18px;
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
.last {
  margin-bottom: 12px;
  font-weight: 600;
}
.row {
  display: flex;
  gap: 12px;
}
.btn.ghost {
  border: 2px solid var(--border);
}
.reward,
.record {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 2px solid #f8f4ec;
}
.reward .t,
.record .t {
  flex: 1;
  font-weight: 600;
}
.reward b {
  color: #f08c00;
}
.record {
  font-size: 15px;
  color: var(--muted);
}
.record .t {
  color: var(--fg);
}
.del {
  font-size: 18px;
  color: var(--muted);
  padding: 4px 8px;
  background: none;
  border: none;
  cursor: pointer;
}
.add-reward {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
}
.add-reward input {
  padding: 10px 14px;
  font-size: 16px;
}
.add-reward .cost {
  width: 80px;
  flex: none;
}
.add-reward .btn {
  flex: none;
  white-space: nowrap;
}
h4 {
  margin: 18px 0 4px;
  font-size: 16px;
}
.version {
  text-align: center;
  color: var(--muted);
  font-size: 13px;
}
</style>
