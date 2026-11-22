<script lang="ts" setup>
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { ToastDescription, ToastProvider, ToastRoot, ToastViewport } from 'reka-ui'

import { useToastStore } from '@/stores/toast'

const { t } = useI18n()
const store = useToastStore()
const { toasts } = storeToRefs(store)

function onOpenChange(id: number, open: boolean): void {
  if (!open) store.remove(id)
}
</script>

<template>
  <ToastProvider :duration="3000" swipe-direction="down" :label="t('toast.regionLabel')">
    <ToastRoot
      v-for="toast in toasts"
      :key="toast.id"
      :open="true"
      class="toast px-4.5 py-2.25 rounded-pill text-note font-semibold shadow-card"
      :class="toast.kind === 'error' ? 'bg-danger text-surface' : 'bg-ink text-bg'"
      @update:open="onOpenChange(toast.id, $event)"
    >
      <ToastDescription>{{ toast.message }}</ToastDescription>
    </ToastRoot>
    <ToastViewport
      class="toast-region fixed bottom-6 left-1/2 z-90 flex -translate-x-1/2 flex-col items-center gap-2 pointer-events-none"
    />
  </ToastProvider>
</template>
