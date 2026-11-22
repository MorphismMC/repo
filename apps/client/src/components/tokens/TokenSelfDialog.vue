<script lang="ts" setup>
import { computed, ref } from 'vue'
import { RefreshCw } from '@lucide/vue'
import { useI18n } from 'vue-i18n'

import { storeToRefs } from 'pinia'

import { api } from '@/api'
import type { IssuedToken } from '@/api/types'
import { useAction } from '@/composables/panel'
import { formatDate, relTime } from '@/lib/format'
import { useAuthStore } from '@/stores/auth'
import AppDialog from '@/components/AppDialog.vue'
import SecretRevealDialog from './SecretRevealDialog.vue'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const { t, locale } = useI18n()
const auth = useAuthStore()
const { me } = storeToRefs(auth)
const { pending: rotating, run } = useAction()
const reveal = ref<IssuedToken | null>(null)

const expiryLabel = computed(() => {
  const exp = me.value?.expiresAt
  if (!exp) return t('tokens.never')
  const rel = relTime(exp, locale.value)
  return exp * 1000 <= Date.now() ? t('myToken.expiredAt', { rel }) : rel
})

const rotate = () =>
  run(async () => {
    const result = await api.rotateSelf()
    auth.adoptRotation(result)
    reveal.value = result
  })
</script>

<template>
  <AppDialog :open="open" :aria-label="t('myToken.title')" @close="emit('close')">
    <div v-if="me" class="self-dialog p-6">
      <h2 class="m-0 mb-4 text-title font-semibold">{{ t('myToken.title') }}</h2>
      <dl class="self-grid m-0">
        <div class="self-row flex items-baseline justify-between gap-4 py-2">
          <dt class="flex-none text-note text-muted">{{ t('myToken.name') }}</dt>
          <dd class="m-0 break-words text-right text-note font-semibold text-ink">{{ me.name }}</dd>
        </div>
        <div class="self-row flex items-baseline justify-between gap-4 py-2">
          <dt class="flex-none text-note text-muted">{{ t('myToken.type') }}</dt>
          <dd class="m-0 text-right text-note text-ink">{{ t(`tokenForm.${me.type}`) }}</dd>
        </div>
        <div class="self-row flex items-baseline justify-between gap-4 py-2">
          <dt class="flex-none text-note text-muted">{{ t('myToken.created') }}</dt>
          <dd class="m-0 text-right text-note text-ink tabular-nums">
            {{ formatDate(me.createdAt, locale) }}
          </dd>
        </div>
        <div class="self-row flex items-baseline justify-between gap-4 py-2">
          <dt class="flex-none text-note text-muted">{{ t('myToken.lastUsed') }}</dt>
          <dd class="m-0 text-right text-note text-ink tabular-nums">
            {{ me.lastUsedAt !== null ? relTime(me.lastUsedAt, locale) : t('tokens.neverUsed') }}
          </dd>
        </div>
        <div class="self-row flex items-baseline justify-between gap-4 py-2">
          <dt class="flex-none text-note text-muted">{{ t('myToken.expires') }}</dt>
          <dd class="m-0 text-right text-note text-ink tabular-nums">{{ expiryLabel }}</dd>
        </div>
        <div
          v-if="me.permissions.length"
          class="self-row flex items-baseline justify-between gap-4 py-2"
        >
          <dt class="flex-none text-note text-muted">{{ t('myToken.permissions') }}</dt>
          <dd class="m-0 text-right font-mono text-helper break-words text-ink-soft">
            {{ me.permissions.join(', ') }}
          </dd>
        </div>
        <div class="self-row flex items-baseline justify-between gap-4 py-2">
          <dt class="flex-none text-note text-muted">{{ t('myToken.routes') }}</dt>
          <dd class="m-0 text-right font-mono text-helper break-words text-ink-soft">
            <template v-if="me.routes.length">
              <span v-for="(route, i) in me.routes" :key="i" class="route-item whitespace-nowrap"
                >{{ route.path }}: {{ route.permissions.join(', ')
                }}<template v-if="i < me.routes.length - 1"><br /></template
              ></span>
            </template>
            <template v-else>{{ t('myToken.noRoutes') }}</template>
          </dd>
        </div>
      </dl>
      <div class="actions mt-5 flex items-center justify-between gap-3">
        <button
          type="button"
          class="rotate-btn btn-outline px-4"
          :disabled="rotating"
          @click="rotate"
        >
          <RefreshCw :size="14" :stroke-width="2" class="text-muted" aria-hidden="true" />
          {{ t('myToken.rotate') }}
        </button>
        <button type="button" class="btn-primary h-9 px-5" @click="emit('close')">
          {{ t('reveal.done') }}
        </button>
      </div>
    </div>
  </AppDialog>
  <SecretRevealDialog :token="reveal" @close="reveal = null" />
</template>
