<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { Check, Plus, X } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { CheckboxIndicator, CheckboxRoot, RadioGroupItem, RadioGroupRoot } from 'reka-ui'

import { ApiError, api } from '@/api'
import type {
  AccessRoute,
  AccessToken,
  IssuedToken,
  RoutePermission,
  TokenInput,
  TokenPermission,
} from '@/api/types'
import {
  ROUTE_PERMISSIONS,
  TOKEN_NAME_RE,
  TOKEN_PERMISSIONS,
  TOKEN_ROUTE_PATH_RE,
  TOKEN_TYPES,
} from 'contracts'
import AppDatePicker from '@/components/AppDatePicker.vue'
import FormDialog from '@/components/FormDialog.vue'
import FormField from '@/components/FormField.vue'
import IconButton from '@/components/IconButton.vue'

const props = defineProps<{
  open: boolean
  /** Token being edited; null in create mode. */
  token: AccessToken | null
  /** Prefill for "duplicate" — create mode with a token's settings copied. */
  template?: AccessToken | null
}>()
const emit = defineEmits<{ close: []; done: [token: AccessToken | IssuedToken] }>()

const { t } = useI18n()
const isEdit = computed(() => props.token !== null)
const title = computed(() => t(isEdit.value ? 'tokenForm.editTitle' : 'tokenForm.createTitle'))

const PERMISSION_HINTS: Record<TokenPermission, string> = {
  'token:admin': 'tokenForm.permHint.admin',
  'token:read': 'tokenForm.permHint.tokenRead',
  'repo:admin': 'tokenForm.permHint.repoAdmin',
}
const EXPIRY_PRESETS = [7, 30, 90, 365]

const name = ref('')
const description = ref('')
const type = ref<AccessToken['type']>('persistent')
const expiresAt = ref('')
const permissions = ref<TokenPermission[]>([])
const routes = ref<AccessRoute[]>([])
const pending = ref(false)
const serverErrors = ref<string[]>([])
const errors = ref<Record<string, string>>({})

/** `datetime-local` shape (`YYYY-MM-DDTHH:mm`) in local time. */
function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    const tok = props.token
    const src = tok ?? props.template ?? null
    name.value = tok?.name ?? ''
    description.value = src?.description ?? ''
    type.value = src?.type ?? 'persistent'
    // A duplicated token whose expiry already passed starts blank — carrying
    // a past date would only create an instantly-expired token.
    const exp = src?.expiresAt ?? null
    const keepExp = exp !== null && (tok !== null || exp * 1000 > Date.now())
    expiresAt.value = keepExp ? toLocalInput(new Date(exp * 1000)) : ''
    permissions.value = [...(src?.permissions ?? [])]
    routes.value = (src?.routes ?? []).map((r) => ({ ...r, permissions: [...r.permissions] }))
    serverErrors.value = []
    errors.value = {}
  },
  { immediate: true },
)

/** Drop a field's error as soon as the user edits it (post-submit feedback). */
function clearError(key: string): void {
  if (!(key in errors.value)) return
  const next = { ...errors.value }
  delete next[key]
  errors.value = next
}

watch(name, () => clearError('name'))
watch(expiresAt, () => clearError('expires'))

function validate(): boolean {
  const next: Record<string, string> = {}
  if (!isEdit.value && !TOKEN_NAME_RE.test(name.value.trim()))
    next.name = t('tokenForm.nameInvalid')
  if (type.value === 'temporal' && !expiresAt.value) next.expires = t('tokenForm.expiresInvalid')
  routes.value.forEach((row, i) => {
    const p = row.path.trim()
    if (p && p !== '*' && !TOKEN_ROUTE_PATH_RE.test(p))
      next[`route-${i}`] = t('tokenForm.routeInvalid')
  })
  errors.value = next
  return Object.keys(next).length === 0
}

async function submit(): Promise<void> {
  if (pending.value || !validate()) return
  pending.value = true
  serverErrors.value = []
  const body: TokenInput = {
    description: description.value.trim() || null,
    type: type.value,
    permissions: [...permissions.value],
    routes: routes.value
      .map((r) => ({ path: r.path.trim(), permissions: r.permissions }))
      .filter((r) => r.path),
    expiresAt:
      type.value === 'temporal' && expiresAt.value ? new Date(expiresAt.value).toISOString() : null,
  }
  try {
    const result = props.token
      ? await api.tokens.update(props.token.name, body)
      : await api.tokens.create({ ...body, name: name.value.trim() })
    emit('done', result)
  } catch (error) {
    if (error instanceof ApiError && error.status === 409)
      errors.value.name = t('tokenForm.nameTaken')
    else serverErrors.value = error instanceof ApiError ? error.errors : [t('common.networkError')]
  } finally {
    pending.value = false
  }
}

function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item]
}

function toggleRoutePermission(route: AccessRoute, p: RoutePermission): void {
  // Keep the canonical read/write/delete order regardless of click order.
  route.permissions = ROUTE_PERMISSIONS.filter((x) => (x === p) !== route.permissions.includes(x))
}

function addRoute(): void {
  routes.value.push({ path: '', permissions: ['read'] })
}

function removeRoute(index: number): void {
  routes.value.splice(index, 1)
  // Row indices shift on removal — stale route-* keys would point at the wrong row.
  errors.value = Object.fromEntries(
    Object.entries(errors.value).filter(([k]) => !k.startsWith('route-')),
  )
}
</script>

<template>
  <FormDialog
    :open="open"
    size="lg"
    :title="title"
    :submit-label="t(isEdit ? 'tokenForm.save' : 'tokenForm.create')"
    :pending-label="t('common.saving')"
    :pending="pending"
    :errors="serverErrors"
    @close="emit('close')"
    @submit="submit"
  >
    <FormField
      v-if="!isEdit"
      v-slot="{ describedby }"
      :label="t('tokenForm.name')"
      required
      :error="errors.name"
    >
      <input
        v-model="name"
        class="field-input"
        type="text"
        autocomplete="off"
        :placeholder="t('tokenForm.namePlaceholder')"
        :aria-invalid="!!errors.name || undefined"
        :aria-describedby="describedby"
      />
    </FormField>

    <FormField :label="t('tokenForm.description')" optional>
      <input
        v-model="description"
        class="field-input"
        type="text"
        :placeholder="t('tokenForm.descriptionPlaceholder')"
      />
    </FormField>

    <FormField as="fieldset" :label="t('tokenForm.type')">
      <!-- Segmented control — a radio group, styled as one track. -->
      <RadioGroupRoot
        v-model="type"
        orientation="horizontal"
        class="segmented inline-flex rounded-pill bg-bg p-0.75"
      >
        <RadioGroupItem
          v-for="ty in TOKEN_TYPES"
          :key="ty"
          :value="ty"
          class="segment h-8 rounded-pill px-4 text-note font-semibold text-muted transition duration-150 ease-out hover:text-ink"
        >
          {{ t(`tokenForm.${ty}`) }}
        </RadioGroupItem>
      </RadioGroupRoot>
      <p class="mt-1.5 mb-0 text-helper text-muted">{{ t(`tokenForm.typeHint.${type}`) }}</p>
    </FormField>

    <FormField
      v-if="type === 'temporal'"
      v-slot="{ describedby }"
      as="div"
      :label="t('tokenForm.expiresRequired')"
      required
      :error="errors.expires"
    >
      <AppDatePicker
        v-model="expiresAt"
        :invalid="!!errors.expires"
        :describedby="describedby"
        @edit="clearError('expires')"
      />
      <div class="preset-row mt-2 flex flex-wrap gap-1.5">
        <button
          v-for="days in EXPIRY_PRESETS"
          :key="days"
          type="button"
          class="preset-chip rounded-pill border border-solid border-hairline bg-surface-hover px-2.5 py-1 text-helper font-semibold text-ink-soft transition duration-150 ease-out hover:text-ink hover:shadow-card"
          @click="expiresAt = toLocalInput(new Date(Date.now() + days * 86_400_000))"
        >
          {{ t('tokenForm.presetDays', { n: days }) }}
        </button>
      </div>
    </FormField>

    <FormField as="fieldset" :label="t('tokenForm.permissions')">
      <div
        v-for="p in TOKEN_PERMISSIONS"
        :key="p"
        class="check-row flex items-center gap-2 py-1 text-note"
      >
        <CheckboxRoot
          :id="`perm-${p}`"
          class="checkbox"
          :model-value="permissions.includes(p)"
          @update:model-value="permissions = toggle(permissions, p)"
        >
          <CheckboxIndicator><Check :size="11" :stroke-width="3" /></CheckboxIndicator>
        </CheckboxRoot>
        <label :for="`perm-${p}`" class="perm-text flex flex-col"
          ><code>{{ p }}</code
          ><span class="perm-hint mt-0.5 block text-helper text-muted">{{
            t(PERMISSION_HINTS[p])
          }}</span></label
        >
      </div>
    </FormField>

    <FormField as="fieldset" :label="t('tokenForm.routes')" :hint="t('tokenForm.routesHint')">
      <p
        v-if="routes.length === 0"
        class="no-routes m-0 rounded-well bg-surface-hover px-3.5 py-2.5 text-helper text-muted"
      >
        {{ t('tokenForm.noRoutes') }}
      </p>
      <div
        v-for="(route, i) in routes"
        :key="i"
        class="route-row flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-solid border-hairline py-2 first:pt-0"
      >
        <input
          v-model="route.path"
          class="route-path h-8.5 min-w-0 grow basis-44 rounded-field border border-solid border-hairline bg-surface px-2.5 font-mono text-label text-ink"
          type="text"
          :placeholder="t('tokenForm.routePlaceholder')"
          :aria-label="t('tokenForm.routePathLabel')"
          :aria-invalid="!!errors[`route-${i}`] || undefined"
          :aria-describedby="errors[`route-${i}`] ? `route-${i}-error` : undefined"
          @input="clearError(`route-${i}`)"
        />
        <div class="route-controls ml-auto flex items-center gap-3">
          <div
            v-for="p in ROUTE_PERMISSIONS"
            :key="p"
            class="perm-check inline-flex min-h-8 items-center gap-1.5 text-helper text-ink-soft whitespace-nowrap"
          >
            <CheckboxRoot
              :id="`route-${i}-${p}`"
              class="checkbox"
              :model-value="route.permissions.includes(p)"
              @update:model-value="toggleRoutePermission(route, p)"
            >
              <CheckboxIndicator><Check :size="11" :stroke-width="3" /></CheckboxIndicator>
            </CheckboxRoot>
            <label :for="`route-${i}-${p}`"
              ><code>{{ p }}</code></label
            >
          </div>
          <IconButton :icon="X" :label="t('tokenForm.removeRoute')" @click="removeRoute(i)" />
        </div>
        <span
          v-if="errors[`route-${i}`]"
          :id="`route-${i}-error`"
          role="alert"
          class="field-error route-error -mt-0.5 basis-full"
          >{{ errors[`route-${i}`] }}</span
        >
      </div>
      <button
        type="button"
        class="add-route mt-2.5 inline-flex min-h-6 items-center gap-1.5 text-detail font-semibold text-accent hover:underline"
        @click="addRoute"
      >
        <Plus :size="14" :stroke-width="2" aria-hidden="true" /> {{ t('tokenForm.addRoute') }}
      </button>
    </FormField>
  </FormDialog>
</template>
