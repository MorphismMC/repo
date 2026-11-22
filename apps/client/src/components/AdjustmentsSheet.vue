<script lang="ts" setup>
import { X } from '@lucide/vue'
import { useI18n } from 'vue-i18n'

import { storeToRefs } from 'pinia'

import { usePreferencesStore } from '@/stores/preferences'
import AppDialog from './AppDialog.vue'
import IconButton from './IconButton.vue'
import ToggleSwitch from './ToggleSwitch.vue'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const { t } = useI18n()
const { newestFirst, showHash } = storeToRefs(usePreferencesStore())
</script>

<template>
  <AppDialog
    :open="open"
    sheet
    close-on-backdrop
    :aria-label="t('sheet.title')"
    @close="emit('update:open', false)"
  >
    <div class="sheet px-6 pb-2">
      <div
        class="sheet-head relative flex items-center justify-center border-b border-solid border-hairline px-14 pt-5 pb-4"
      >
        <h2 class="sheet-title m-0 text-center text-heading font-bold">{{ t('sheet.title') }}</h2>
        <IconButton
          :icon="X"
          :label="t('sheet.close')"
          class="absolute top-1/2 right-0 -translate-y-1/2"
          @click="emit('update:open', false)"
        />
      </div>
      <div class="sheet-body flex flex-col pt-1">
        <div
          class="switch-row flex items-center justify-between gap-6 border-b border-solid border-hairline py-2.5 last:border-b-0"
        >
          <span class="switch-label text-note text-ink">{{ t('sheet.newestFirst') }}</span>
          <ToggleSwitch v-model="newestFirst" :label="t('sheet.newestFirst')" />
        </div>
        <div
          class="switch-row flex items-center justify-between gap-6 border-b border-solid border-hairline py-2.5 last:border-b-0"
        >
          <span class="switch-label text-note text-ink">
            {{ t('sheet.showHash') }}
            <code class="hash-pill rounded-inline bg-code-bg px-1.5 py-px text-helper text-ink-soft"
              >.md5</code
            >
            <code class="hash-pill rounded-inline bg-code-bg px-1.5 py-px text-helper text-ink-soft"
              >.sha1</code
            >
            <code class="hash-pill rounded-inline bg-code-bg px-1.5 py-px text-helper text-ink-soft"
              >.sha256</code
            >
            <code class="hash-pill rounded-inline bg-code-bg px-1.5 py-px text-helper text-ink-soft"
              >.sha512</code
            >
            <code class="hash-pill rounded-inline bg-code-bg px-1.5 py-px text-helper text-ink-soft"
              >.asc</code
            >
          </span>
          <ToggleSwitch v-model="showHash" :label="t('sheet.showHashToggle')" />
        </div>
      </div>
    </div>
  </AppDialog>
</template>
