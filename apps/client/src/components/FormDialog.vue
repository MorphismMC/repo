<script lang="ts" setup>
import { useI18n } from 'vue-i18n'

import AppDialog from './AppDialog.vue'

/** Dialog-hosted form: title, server-error list, body slot, sticky cancel/submit footer. */
defineProps<{
  open: boolean
  title: string
  submitLabel: string
  pendingLabel: string
  pending: boolean
  errors: string[]
  size?: 'sm' | 'lg'
}>()
const emit = defineEmits<{ close: []; submit: [] }>()
const { t } = useI18n()
</script>

<template>
  <AppDialog :open="open" :size="size" :aria-label="title" @close="emit('close')">
    <form
      class="form max-h-[calc(100dvh-96px)] overflow-y-auto p-6"
      novalidate
      @submit.prevent="emit('submit')"
    >
      <h2 class="form-title m-0 mb-4 text-title font-semibold">{{ title }}</h2>

      <ul
        v-if="errors.length"
        class="server-errors m-0 mb-3.5 list-disc rounded-well bg-surface-hover py-2.5 pr-3.5 pl-7.5 text-detail text-danger"
        role="alert"
      >
        <li v-for="(err, i) in errors" :key="i">{{ err }}</li>
      </ul>

      <slot />

      <div
        class="form-actions sticky -bottom-6 -mx-6 mt-2 -mb-6 flex justify-end gap-2.5 border-t border-solid border-hairline bg-surface px-6 pt-3.5 pb-6"
      >
        <button type="button" class="btn-ghost h-9.5 px-4.5" @click="emit('close')">
          {{ t('common.cancel') }}
        </button>
        <button type="submit" class="btn-primary h-9.5 px-4.5" :disabled="pending">
          {{ pending ? pendingLabel : submitLabel }}
        </button>
      </div>
    </form>
  </AppDialog>
</template>
