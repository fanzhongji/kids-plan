<script setup>
import { ref } from 'vue'
import TodayView from './views/TodayView.vue'
import AddView from './views/AddView.vue'
import PlanView from './views/PlanView.vue'
import RoutineView from './views/RoutineView.vue'
import StatsView from './views/StatsView.vue'
import SettingsView from './views/SettingsView.vue'
import AppDialog from './components/AppDialog.vue'

const tabs = [
  { id: 'today', label: '今天', ico: '☀️', view: TodayView },
  { id: 'add', label: '布置作业', ico: '✏️', view: AddView },
  { id: 'routine', label: '每天例行', ico: '🔁', view: RoutineView },
  { id: 'plan', label: '计划', ico: '🗓️', view: PlanView },
  { id: 'stats', label: '统计', ico: '📊', view: StatsView },
  { id: 'settings', label: '设置', ico: '⚙️', view: SettingsView },
]
const tab = ref('today')
const current = () => tabs.find((t) => t.id === tab.value).view
</script>

<template>
  <div class="shell">
    <main>
      <!-- 布置作业页保留草稿，切走再回来还在 -->
      <KeepAlive include="AddView">
        <component :is="current()" @go="tab = $event" @saved="tab = 'plan'" />
      </KeepAlive>
    </main>
    <nav class="tabs">
      <button v-for="t in tabs" :key="t.id" :class="{ on: tab === t.id }" @click="tab = t.id">
        <span class="ico">{{ t.ico }}</span>{{ t.label }}
      </button>
    </nav>
    <AppDialog />
  </div>
</template>
