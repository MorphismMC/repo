import { ref } from 'vue'

import { defineStore } from 'pinia'

interface Toast {
  id: number
  message: string
  kind: 'info' | 'success' | 'error'
}

export const useToastStore = defineStore('toast', () => {
  const toasts = ref<Toast[]>([])
  let seq = 0

  function toast(message: string, kind: Toast['kind'] = 'info') {
    const id = ++seq
    toasts.value = [...toasts.value, { id, message, kind }].slice(-3)
  }

  function remove(id: number): void {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }

  return { toasts, toast, remove }
})
