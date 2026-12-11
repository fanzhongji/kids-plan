<script setup>
import { ref, computed } from 'vue'
import { db } from '../db.js'
import { settings, setSetting, useLive, ensureRoutineTasks } from '../store.js'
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
    await ensureRoutineTasks()
    toast('恢复好了')
  } catch (err) {
    tell(err.message)
  }
}

const BUILD_TIME = __BUILD_TIME__

const PER_TASK = [0, 1, 2]
const PER_DAY = [0, 1, 2, 3]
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
.version {
  text-align: center;
  color: var(--muted);
  font-size: 13px;
}
</style>
