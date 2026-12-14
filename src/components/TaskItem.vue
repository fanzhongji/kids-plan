<script setup>
import { computed } from 'vue'
import { scopeLabel, subjectColor, fmtMinutes } from '../catalog.js'
import { md } from '../dates.js'

const props = defineProps({
  task: { type: Object, required: true },
  postponable: { type: Object, default: null }, // postponeCheck 的结果；null 表示不显示"挪到明天"
  late: { type: Number, default: 0 }, // 比计划晚了几天
  dateLabel: { type: String, default: '' }, // 在"按作业"视图里显示计划日期
  locked: Boolean, // 不是今天能打勾的，点了只提示原因
  advanceable: Boolean, // 显示"今天做"
  returnable: Boolean, // 提前拿来的，显示"放回"
  deletable: Boolean,
})
const emit = defineEmits(['toggle', 'postpone', 'advance', 'return', 'delete'])

const done = computed(() => !!props.task.doneAt)
const moved = computed(() => props.task.postponedFrom?.length ?? 0)
</script>

<template>
  <div class="task" :class="{ done, locked }">
    <button class="check" :aria-label="done ? '取消完成' : '完成'" @click="emit('toggle')">
      <span v-if="done">✓</span>
    </button>
    <div class="body" @click="emit('toggle')">
      <div class="title">{{ task.title }}</div>
      <div class="meta">
        <span class="subject-tag" :style="{ background: subjectColor(task.subject) }">{{ task.subject }}</span>
        <span v-if="task.scope">{{ scopeLabel(task.scope) }}</span>
        <span v-if="task.routineId" class="routine">🔁 例行</span>
        <span v-if="task.minutes" class="mins">⏱ {{ fmtMinutes(task.minutes) }}</span>
        <span v-if="dateLabel" class="when">{{ dateLabel }}</span>
        <span v-if="task.dueDate">{{ md(task.dueDate) }} 交</span>
        <span v-if="late && !done" class="late">晚了 {{ late }} 天</span>
        <span v-if="moved" class="moved">挪过 {{ moved }} 次</span>
        <span v-if="task.advancedFrom" class="early">提前 · 原定 {{ md(task.advancedFrom) }}</span>
      </div>
    </div>
    <button
      v-if="postponable && !done"
      class="btn small ghost"
      :class="{ blocked: !postponable.ok }"
      @click="emit('postpone')"
    >
      挪到明天
    </button>
    <button v-if="advanceable && !done" class="btn small ghost go" @click="emit('advance')">今天做</button>
    <button v-if="returnable && !done" class="btn small ghost" @click="emit('return')">
      放回 {{ md(task.advancedFrom) }}
    </button>
    <button v-if="deletable" class="del" aria-label="删除" @click="emit('delete')">✕</button>
  </div>
</template>

<style scoped>
.task {
  display: flex;
  align-items: center;
  gap: 14px;
  background: #fff;
  border-radius: 18px;
  padding: 14px 16px;
  margin-bottom: 10px;
  box-shadow: 0 2px 0 #f0e6d2;
}
.check {
  flex: none;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  border: 3px solid #d9cdb5;
  background: #fff;
  font-size: 26px;
  font-weight: 800;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s;
  cursor: pointer;
}
.done .check {
  background: var(--ok);
  border-color: var(--ok);
  transform: scale(1.05);
}
.locked .check {
  border-style: dashed;
  background: #faf7f0;
}
.locked.done .check {
  background: #b2f2dc;
  border-color: #b2f2dc;
}
.body {
  flex: 1;
  min-width: 0;
  cursor: pointer;
}
.title {
  font-size: 21px;
  font-weight: 600;
}
.done .title {
  text-decoration: line-through;
  color: var(--muted);
}
.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  margin-top: 4px;
  font-size: 14px;
  color: var(--muted);
}
.mins {
  color: var(--fg);
  font-weight: 600;
}
.when {
  font-weight: 700;
  color: var(--fg);
}
.late {
  color: #e03131;
  font-weight: 700;
}
.moved {
  color: #e8590c;
}
.early {
  color: #2f9e44;
  font-weight: 600;
}
.btn.small.go {
  border-color: var(--primary);
}
.routine {
  color: #0c8599;
  font-weight: 600;
}
.btn.small {
  flex: none;
  border: 2px solid var(--border);
}
.blocked {
  opacity: 0.4;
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
