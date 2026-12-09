import { createApp } from 'vue'
import App from './App.vue'
import './style.css'

// 申请持久化存储，降低系统清理本地数据的可能
navigator.storage?.persist?.().catch(() => {})

createApp(App).mount('#app')
