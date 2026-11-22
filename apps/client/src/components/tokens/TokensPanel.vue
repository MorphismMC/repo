<script lang="ts" setup>
import { computed, ref } from 'vue'
import {
  ArrowUpDown,
  CalendarPlus,
  Check,
  ChevronDown,
  CopyPlus,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import {
  DropdownMenuContent,
  DropdownMenuItemIndicator,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from 'reka-ui'
import { storeToRefs } from 'pinia'

import { api } from '@/api'
import type { AccessToken, IssuedToken } from '@/api/types'
import { useAction, usePanelData } from '@/composables/panel'
import { formatDate, relTime } from '@/lib/format'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import ActionMenu, { type MenuAction } from '@/components/ActionMenu.vue'
import AdminPanel from '@/components/AdminPanel.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import SecretRevealDialog from './SecretRevealDialog.vue'
import TokenFormDialog from './TokenFormDialog.vue'

const SORT_PRESETS = ['name', 'created-desc', 'created-asc', 'expires'] as const
type SortPreset = (typeof SORT_PRESETS)[number]

const { t, locale } = useI18n()
const auth = useAuthStore()
const { me } = storeToRefs(auth)
const { toast } = useToastStore()
const { data: tokens, loading, error, load } = usePanelData(api.tokens.list, [], 'tokens.loadError')
const { pending, run } = useAction()

const isAdmin = computed(() => auth.can('token:admin'))
const sort = ref<SortPreset>('created-desc')
const form = ref<{ token: AccessToken | null; template: AccessToken | null } | null>(null)
const reveal = ref<IssuedToken | null>(null)
const confirmRotate = ref<AccessToken | null>(null)
const confirmRevoke = ref<AccessToken | null>(null)
const confirmPurge = ref(false)

const isExpired = (token: AccessToken) =>
  token.expiresAt !== null && token.expiresAt * 1000 <= Date.now()
const isSelf = (token: AccessToken) => me.value?.id === token.id
const expiredCount = computed(() => tokens.value.filter(isExpired).length)

const NEVER = Number.MAX_SAFE_INTEGER
const COMPARATORS: Record<SortPreset, (a: AccessToken, b: AccessToken) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  'created-desc': (a, b) => b.createdAt - a.createdAt,
  'created-asc': (a, b) => a.createdAt - b.createdAt,
  expires: (a, b) => (a.expiresAt ?? NEVER) - (b.expiresAt ?? NEVER),
}
const rows = computed(() => [...tokens.value].sort(COMPARATORS[sort.value]))

/** Routes then token permissions as one `·`-separated scope line. */
const scopeItems = (token: AccessToken) => [
  ...token.routes.map((r) => `${r.path}: ${r.permissions.join(', ')}`),
  ...token.permissions,
]

function onFormDone(result: AccessToken | IssuedToken): void {
  form.value = null
  if ('secret' in result) reveal.value = result
  toast(t('secret' in result ? 'tokens.created' : 'tokens.saved'))
  void load()
}

const rotate = (token: AccessToken) =>
  run(async () => {
    confirmRotate.value = null
    const result = await api.tokens.rotate(token.name)
    auth.adoptRotation(result)
    reveal.value = result
    void load()
  })

/** Push a temporal token's expiry 30 days out from now. */
const extend = (token: AccessToken) =>
  run(async () => {
    const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString()
    await api.tokens.update(token.name, { expiresAt })
    toast(t('tokens.extended'))
    void load()
  })

const revoke = (token: AccessToken) =>
  run(async () => {
    confirmRevoke.value = null
    await api.tokens.remove(token.name)
    toast(t('tokens.revoked'))
    if (isSelf(token)) auth.signOut()
    else void load()
  })

const purgeExpired = () =>
  run(async () => {
    confirmPurge.value = false
    const { deleted } = await api.tokens.purgeExpired()
    toast(t('tokens.purged', { count: deleted }))
    void load()
  })

function actionsFor(token: AccessToken): MenuAction[] {
  return [
    {
      label: t('tokens.edit'),
      icon: Pencil,
      select: () => (form.value = { token, template: null }),
    },
    { label: t('tokens.rotate'), icon: RefreshCw, select: () => (confirmRotate.value = token) },
    ...(token.type === 'temporal'
      ? [{ label: t('tokens.extend'), icon: CalendarPlus, select: () => void extend(token) }]
      : []),
    {
      label: t('tokens.duplicate'),
      icon: CopyPlus,
      select: () => (form.value = { token: null, template: token }),
    },
    {
      label: t('tokens.revoke'),
      icon: Trash2,
      danger: true,
      select: () => (confirmRevoke.value = token),
    },
  ]
}

function revokeMessage(token: AccessToken): string {
  const base = t('tokens.confirmRevoke', { name: token.name })
  return isSelf(token) ? `${base} ${t('tokens.selfSignOut')}` : base
}
</script>

<template>
  <AdminPanel
    class="tokens-panel"
    :title="t('tokens.title')"
    :count="t('tokens.count', tokens.length)"
    :loading="loading"
    :error="error"
    :empty="tokens.length === 0"
    :loading-label="t('tokens.loading')"
    :empty-icon="KeyRound"
    :empty-title="t('tokens.emptyTitle')"
    @retry="load"
  >
    <template #tools>
      <button
        v-if="isAdmin && expiredCount > 0"
        type="button"
        class="purge-btn btn-outline flex-none"
        :disabled="pending"
        @click="confirmPurge = true"
      >
        <Trash2 :size="14" :stroke-width="2" class="text-muted" aria-hidden="true" />
        {{ t('tokens.purgeExpired', { count: expiredCount }) }}
      </button>
      <DropdownMenuRoot v-if="tokens.length > 1">
        <DropdownMenuTrigger class="sort-trigger btn-outline" :aria-label="t('tokens.sort.label')">
          <ArrowUpDown :size="14" :stroke-width="2" class="text-muted" aria-hidden="true" />
          {{ t(`tokens.sort.${sort}`) }}
          <ChevronDown :size="13" :stroke-width="2" class="text-muted" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuPortal>
          <DropdownMenuContent align="end" :side-offset="6" class="action-menu menu-panel">
            <DropdownMenuLabel class="px-2.5 py-1.5 text-helper font-semibold text-muted">
              {{ t('tokens.sort.label') }}
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup v-model="sort">
              <DropdownMenuRadioItem
                v-for="preset in SORT_PRESETS"
                :key="preset"
                :value="preset"
                class="menu-item"
              >
                <DropdownMenuItemIndicator class="inline-flex w-4 flex-none"
                  ><Check :size="13" :stroke-width="2.5" aria-hidden="true"
                /></DropdownMenuItemIndicator>
                {{ t(`tokens.sort.${preset}`) }}
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenuPortal>
      </DropdownMenuRoot>
    </template>
    <template v-if="isAdmin" #actions>
      <button
        type="button"
        class="create-btn btn-create flex-none"
        @click="form = { token: null, template: null }"
      >
        <Plus :size="15" :stroke-width="2" aria-hidden="true" /> {{ t('tokens.create') }}
      </button>
    </template>

    <template #empty>
      <button
        v-if="isAdmin"
        type="button"
        class="create-btn btn-create mt-4"
        @click="form = { token: null, template: null }"
      >
        <Plus :size="15" :stroke-width="2" aria-hidden="true" /> {{ t('tokens.create') }}
      </button>
    </template>

    <ul class="token-list m-0 list-none p-0">
      <li
        v-for="token in rows"
        :key="token.id"
        class="token-row grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1.5 border-b border-solid border-hairline py-3 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center"
      >
        <div class="token-id min-w-0">
          <div class="row-title flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span class="token-name min-w-0 break-words text-row font-semibold text-ink">{{
              token.name
            }}</span>
            <span
              v-if="isSelf(token)"
              class="you flex-none text-helper font-semibold text-ink-soft"
              >{{ t('tokens.you') }}</span
            >
            <span
              v-if="isExpired(token)"
              class="status-expired flex-none rounded-pill border border-solid border-danger px-2 py-px text-helper font-semibold text-danger"
              >{{ t('tokens.expired') }}</span
            >
          </div>
          <p class="token-meta m-0 mt-0.5 text-helper text-muted">
            <template v-if="token.description"
              ><span class="whitespace-nowrap">{{ token.description }}</span
              ><span class="meta-sep" aria-hidden="true"> · </span></template
            ><span class="whitespace-nowrap">{{
              t('tokens.createdAt', { date: formatDate(token.createdAt, locale) })
            }}</span
            ><span class="meta-sep" aria-hidden="true"> · </span
            ><span class="whitespace-nowrap">{{
              token.lastUsedAt !== null
                ? t('tokens.lastUsed', { rel: relTime(token.lastUsedAt, locale) })
                : t('tokens.neverUsed')
            }}</span>
          </p>
          <p
            v-if="scopeItems(token).length"
            class="token-scope m-0 mt-1 font-mono text-helper break-words text-ink-soft"
          >
            <template v-for="(item, i) in scopeItems(token)" :key="i"
              ><span v-if="i > 0" class="scope-sep" aria-hidden="true"> · </span
              ><span class="scope-item whitespace-nowrap">{{ item }}</span></template
            >
          </p>
        </div>
        <div
          class="expiry col-start-1 row-start-2 flex items-baseline gap-1.5 tabular-nums sm:col-start-2 sm:row-start-1 sm:block sm:min-w-28 sm:text-right"
        >
          <span class="text-helper text-muted sm:hidden">{{ t('tokens.expires') }}</span>
          <template v-if="token.expiresAt !== null">
            <span
              class="expiry-label text-label sm:block"
              :class="isExpired(token) ? 'font-semibold text-danger' : 'text-ink'"
              :title="formatDate(token.expiresAt, locale)"
              >{{ relTime(token.expiresAt, locale) }}</span
            >
            <span class="expiry-date text-helper text-muted sm:mt-0.5 sm:block">{{
              formatDate(token.expiresAt, locale)
            }}</span>
          </template>
          <span v-else class="text-label text-muted">{{ t('tokens.never') }}</span>
        </div>
        <div
          v-if="isAdmin"
          class="row-actions col-start-2 row-span-2 row-start-1 self-start sm:col-start-3 sm:row-span-1 sm:self-center"
        >
          <ActionMenu
            :label="t('common.actionsMenu', { name: token.name })"
            :actions="actionsFor(token)"
            :disabled="pending"
          />
        </div>
      </li>
    </ul>
  </AdminPanel>

  <TokenFormDialog
    :open="form !== null"
    :token="form?.token ?? null"
    :template="form?.template"
    @close="form = null"
    @done="onFormDone"
  />
  <SecretRevealDialog :token="reveal" @close="reveal = null" />
  <ConfirmDialog
    :open="confirmRotate !== null"
    :message="t('tokens.confirmRotate', { name: confirmRotate?.name ?? '' })"
    :confirm-label="t('tokens.rotate')"
    @confirm="confirmRotate && rotate(confirmRotate)"
    @close="confirmRotate = null"
  />
  <ConfirmDialog
    :open="confirmRevoke !== null"
    :message="confirmRevoke ? revokeMessage(confirmRevoke) : ''"
    :confirm-label="t('tokens.revoke')"
    danger
    @confirm="confirmRevoke && revoke(confirmRevoke)"
    @close="confirmRevoke = null"
  />
  <ConfirmDialog
    :open="confirmPurge"
    :message="t('tokens.confirmPurge', { count: expiredCount })"
    :confirm-label="t('tokens.purgeConfirm')"
    danger
    @confirm="purgeExpired"
    @close="confirmPurge = false"
  />
</template>
