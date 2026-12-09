import { reactive } from 'vue'

export const dialog = reactive({ open: false, message: '', okText: '', cancelText: '', resolve: null })

/** 弹出确认框，返回 Promise<boolean> */
export function ask(message, { okText = '确定', cancelText = '取消' } = {}) {
  dialog.resolve?.(false)
  return new Promise((resolve) => Object.assign(dialog, { open: true, message, okText, cancelText, resolve }))
}

export const tell = (message, okText = '知道了') => ask(message, { okText, cancelText: '' })

export function closeDialog(result) {
  dialog.open = false
  dialog.resolve?.(result)
  dialog.resolve = null
}

export const toastState = reactive({ text: '', id: 0 })

export function toast(text) {
  const id = ++toastState.id
  toastState.text = text
  setTimeout(() => {
    if (toastState.id === id) toastState.text = ''
  }, 2200)
}
