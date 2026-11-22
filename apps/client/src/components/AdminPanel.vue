<script lang="ts" setup>
import type { Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { VisuallyHidden } from 'reka-ui'

/**
 * Card shell shared by the Tokens / Repositories / Audit panels: heading with
 * a count line and an actions slot, then exactly one of error (with retry),
 * loading skeleton, empty state, or the default slot.
 */
defineProps<{
  title: string
  count: string
  loading: boolean
  error: string
  empty: boolean
  loadingLabel: string
  emptyIcon: Component
  emptyTitle: string
}>()
const emit = defineEmits<{ retry: [] }>()
const { t } = useI18n()
</script>

<template>
  <section class="min-w-0" :aria-label="title">
    <div class="panel-card rounded-card bg-surface px-6 py-5.5 shadow-card">
      <!-- Desktop: title, secondary tools (filters, bulk actions), then the
           primary action share one line. Narrow screens stack them: title,
           primary action, then tools. -->
      <div
        class="panel-head mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]"
      >
        <div class="min-w-0">
          <h2 class="panel-title m-0 text-title font-semibold">{{ title }}</h2>
          <p class="panel-count mt-0.75 text-label text-muted">{{ count }}</p>
        </div>
        <div
          v-if="$slots.tools"
          class="head-tools col-span-2 row-start-3 flex flex-wrap items-center gap-2 sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:justify-end"
        >
          <slot name="tools" />
        </div>
        <div
          v-if="$slots.actions"
          class="head-actions col-span-2 row-start-2 flex sm:col-span-1 sm:col-start-3 sm:row-start-1"
        >
          <slot name="actions" />
        </div>
      </div>

      <div v-if="error" class="state-note rounded-box bg-surface-hover px-6 py-5 text-note">
        <p class="m-0 mb-3 text-ink-soft" role="alert">{{ error }}</p>
        <button type="button" class="btn-ghost h-9 px-4" @click="emit('retry')">
          {{ t('common.retry') }}
        </button>
      </div>

      <div v-else-if="loading" aria-busy="true">
        <VisuallyHidden role="status">{{ loadingLabel }}</VisuallyHidden>
        <div
          v-for="i in 4"
          :key="i"
          class="skel-row border-b border-solid border-hairline py-3.5 last:border-b-0"
        >
          <div class="skel mb-1.5 block h-4 w-32 rounded-pill bg-surface-hover" />
          <div class="skel block h-3 w-52 rounded-pill bg-surface-hover" />
        </div>
      </div>

      <div
        v-else-if="empty"
        class="empty-state flex flex-col items-center rounded-box bg-surface-hover px-6 py-10 text-center"
      >
        <component
          :is="emptyIcon"
          :size="22"
          :stroke-width="1.75"
          class="empty-icon mb-3 text-muted"
          aria-hidden="true"
        />
        <p class="empty-title m-0 text-row font-semibold text-ink">{{ emptyTitle }}</p>
        <slot name="empty" />
      </div>

      <slot v-else />
    </div>
  </section>
</template>
