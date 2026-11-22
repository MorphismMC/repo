<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AppDialog from './AppDialog.vue'

const props = defineProps<{
  open: boolean
  message: string
  confirmLabel?: string
  danger?: boolean
  /** Typed confirmation: the confirm button stays disabled until this exact text is entered. */
  confirmText?: string
}>()
const emit = defineEmits<{ confirm: []; close: [] }>()
const { t } = useI18n()

const typed = ref('')
watch(
  () => props.open,
  (open) => open && (typed.value = ''),
)
const armed = computed(() => !props.confirmText || typed.value.trim() === props.confirmText)
</script>

<template>
  <AppDialog :open="open" :aria-label="t('confirm.ariaLabel')" @close="emit('close')">
    <form class="confirm p-6" @submit.prevent="armed && emit('confirm')">
      <p class="message m-0 mb-5 text-row leading-message text-ink">{{ message }}</p>
      <label v-if="confirmText" class="mb-5 block">
        <span class="mb-1.5 block text-label font-semibold">
          <i18n-t keypath="confirm.typeToConfirm" scope="global">
            <template #text
              ><code class="rounded-inline bg-surface-hover px-1 font-mono">{{
                confirmText
              }}</code></template
            >
          </i18n-t>
        </span>
        <input
          v-model="typed"
          class="field-input font-mono"
          type="text"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
        />
      </label>
      <div class="actions flex justify-end gap-2.5">
        <button type="button" class="btn-ghost h-9.5 px-4.5" @click="emit('close')">
          {{ t('common.cancel') }}
        </button>
        <button
          type="submit"
          class="btn-primary h-9.5 px-4.5"
          :class="{ 'bg-danger': danger }"
          :disabled="!armed"
        >
          {{ confirmLabel ?? t('confirm.ok') }}
        </button>
      </div>
    </form>
  </AppDialog>
</template>
