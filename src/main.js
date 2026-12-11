import { createApp } from 'vue'
import { registerSW } from 'virtual:pwa-register'
import App from './App.vue'
import './style.css'

// 申请持久化存储，降低系统清理本地数据的可能
navigator.storage?.persist?.().catch(() => {})

// iPad 上从主屏打开的应用很少真正重启，切回前台时查一下有没有新版本，有就装上并刷新
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {})
    })
  },
})

createApp(App).mount('#app')
