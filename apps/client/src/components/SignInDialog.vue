<script lang="ts" setup>
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { Check } from '@lucide/vue'
import { CheckboxIndicator, CheckboxRoot } from 'reka-ui'

import { ApiError } from '@/api'
import { useAuthStore } from '@/stores/auth'
import AppDialog from './AppDialog.vue'
import SecretInput from './SecretInput.vue'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const { signIn } = useAuthStore()

const name = ref('')
const secret = ref('')
const remember = ref(true)
const pending = ref(false)
const error = ref('')

watch(
  () => props.open,
  (open) => {
    if (!open) return
    name.value = ''
    secret.value = ''
    remember.value = true
    error.value = ''
  },
)

async function submit(): Promise<void> {
  if (pending.value) return
  error.value = ''
  pending.value = true
  try {
    await signIn(name.value.trim(), secret.value, remember.value)
    emit('close')
    // eslint-disable-next-line unicorn/catch-error-name -- `error` is the component's error ref
  } catch (e) {
    const badCredentials = e instanceof ApiError && e.status === 401
    error.value = t(badCredentials ? 'signin.errorCredentials' : 'common.networkError')
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <AppDialog :open="open" :aria-label="t('signin.title')" @close="emit('close')">
    <form class="dialog p-6" @submit.prevent="submit">
      <h2 class="dialog-title m-0 mb-4.5 text-title font-bold">{{ t('signin.title') }}</h2>
      <label class="field mb-3.5 block">
        <span class="field-label mb-1.5 block text-label font-semibold">{{
          t('signin.tokenName')
        }}</span>
        <input v-model="name" class="field-input" type="text" autocomplete="username" required />
      </label>
      <label class="field mb-3.5 block">
        <span class="field-label mb-1.5 block text-label font-semibold">{{
          t('signin.secret')
        }}</span>
        <SecretInput v-model="secret" autocomplete="current-password" required />
      </label>
      <div class="check-row mt-1 mb-3.5 flex items-center gap-2 text-note">
        <CheckboxRoot id="remember" v-model="remember" class="checkbox">
          <CheckboxIndicator><Check :size="11" :stroke-width="3" /></CheckboxIndicator>
        </CheckboxRoot>
        <label class="text-note" for="remember">{{ t('signin.remember') }}</label>
      </div>
      <p v-if="error" class="form-error m-0 mb-3.5 text-detail text-danger" aria-live="polite">
        {{ error }}
      </p>
      <div class="dialog-actions flex justify-end gap-2.5">
        <button type="button" class="btn-ghost h-9.5 px-4.5" @click="emit('close')">
          {{ t('common.cancel') }}
        </button>
        <button type="submit" class="btn-primary h-9.5 px-4.5" :disabled="pending">
          {{ pending ? t('signin.pending') : t('signin.submit') }}
        </button>
      </div>
    </form>
  </AppDialog>
</template>
