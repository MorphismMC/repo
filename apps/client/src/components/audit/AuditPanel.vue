<script lang="ts" setup>
import { computed, ref } from 'vue'
import { ScrollText } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { RadioGroupItem, RadioGroupRoot } from 'reka-ui'

import { api } from '@/api'
import type { AuditEvent } from '@/api/types'
import { usePanelData } from '@/composables/panel'
import { formatDateTime } from '@/lib/format'
import AdminPanel from '@/components/AdminPanel.vue'

const PAGE = 50

const { t, locale } = useI18n()
const hasMore = ref(false)
const loadingMore = ref(false)

async function fetchPage(before?: number): Promise<AuditEvent[]> {
  const page = await api.audit(PAGE, before)
  hasMore.value = page.length === PAGE
  return page
}

const {
  data: events,
  loading,
  error,
  load,
} = usePanelData(() => fetchPage(), [], 'audit.loadError')

async function loadMore(): Promise<void> {
  const last = events.value.at(-1)
  if (!last) return
  loadingMore.value = true
  try {
    events.value = [...events.value, ...(await fetchPage(last.id))]
  } catch {
    // keep the page we have
  } finally {
    loadingMore.value = false
  }
}

/** Event families by action prefix (`token.create` → token). */
const KINDS = ['all', 'token', 'repo', 'artifact'] as const
const kind = ref<(typeof KINDS)[number]>('all')
const visible = computed(() =>
  kind.value === 'all'
    ? events.value
    : events.value.filter((e) => e.action.startsWith(`${kind.value}.`)),
)

const detailText = (e: AuditEvent) =>
  Object.entries(e.detail ?? {})
    .map(([k, v]) => `${k}=${String(v)}`)
    .join(' · ')
</script>

<template>
  <AdminPanel
    class="audit-panel"
    :title="t('audit.title')"
    :count="t('audit.count', visible.length)"
    :loading="loading"
    :error="error"
    :empty="events.length === 0"
    :loading-label="t('audit.loading')"
    :empty-icon="ScrollText"
    :empty-title="t('audit.emptyTitle')"
    @retry="load"
  >
    <template #tools>
      <RadioGroupRoot
        v-model="kind"
        orientation="horizontal"
        class="segmented flex w-full rounded-pill bg-bg p-0.75 sm:inline-flex sm:w-auto"
        :aria-label="t('audit.filterLabel')"
      >
        <RadioGroupItem
          v-for="k in KINDS"
          :key="k"
          :value="k"
          class="segment h-7.5 rounded-pill px-3.5 text-label max-sm:flex-1 max-sm:px-2 font-semibold text-muted transition duration-150 ease-out hover:text-ink"
        >
          {{ t(`audit.kind.${k}`) }}
        </RadioGroupItem>
      </RadioGroupRoot>
    </template>

    <p
      v-if="visible.length === 0"
      class="m-0 rounded-box bg-surface-hover px-6 py-5 text-note text-ink-soft"
    >
      {{ t('audit.noMatches') }}
    </p>
    <!-- sm+: one column grid shared by every row (subgrid), so actors and
         actions line up down the log. -->
    <ul
      class="audit-list m-0 list-none p-0 sm:grid sm:grid-cols-[max-content_max-content_max-content_minmax(0,1fr)]"
    >
      <li
        v-for="e in visible"
        :key="e.id"
        class="audit-row grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1 border-b border-solid border-hairline py-2.5 last:border-b-0 sm:col-span-4 sm:grid-cols-subgrid"
      >
        <time
          class="audit-ts col-span-2 whitespace-nowrap text-helper text-muted tabular-nums sm:col-span-1"
          :datetime="new Date(e.ts * 1000).toISOString()"
          >{{ formatDateTime(e.ts, locale) }}</time
        >
        <span class="audit-actor min-w-0 max-w-40 truncate text-note font-semibold text-ink">{{
          e.actor
        }}</span>
        <span
          class="audit-action justify-self-start rounded-pill border border-solid border-hairline px-2 py-px font-mono text-helper font-medium text-ink-soft"
          >{{ e.action }}</span
        >
        <span
          class="audit-target col-span-2 min-w-0 wrap-anywhere font-mono text-helper text-muted sm:col-span-1"
          >{{ e.target }}<template v-if="detailText(e)"> · {{ detailText(e) }}</template></span
        >
      </li>
    </ul>
    <div v-if="hasMore" class="mt-4 flex justify-center">
      <button
        type="button"
        class="btn-ghost h-9 px-4 disabled:opacity-45"
        :disabled="loadingMore"
        @click="loadMore"
      >
        {{ loadingMore ? t('audit.loadingMore') : t('audit.loadMore') }}
      </button>
    </div>
  </AdminPanel>
</template>
