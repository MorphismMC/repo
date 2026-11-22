<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { RadioGroupIndicator, RadioGroupItem, RadioGroupRoot } from 'reka-ui'
import { useI18n } from 'vue-i18n'

import { ApiError, api } from '@/api'
import type { RepoVisibility } from '@/api/types'
import { REPO_NAME_RE, REPO_VISIBILITIES } from 'contracts'
import FormDialog from '@/components/FormDialog.vue'
import FormField from '@/components/FormField.vue'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: []; done: [] }>()

const { t } = useI18n()

const name = ref('')
const visibility = ref<RepoVisibility>('public')
/** The Maven URL the repository will answer at — shown once the name is valid. */
const previewUrl = computed(() => {
  const n = name.value.trim()
  return REPO_NAME_RE.test(n) ? `${window.location.origin}/${n}/` : ''
})
const pending = ref(false)
const serverErrors = ref<string[]>([])
const nameError = ref('')

watch(
  () => props.open,
  (open) => {
    if (!open) return
    name.value = ''
    visibility.value = 'public'
    serverErrors.value = []
    nameError.value = ''
  },
  { immediate: true },
)

async function submit(): Promise<void> {
  nameError.value = ''
  serverErrors.value = []
  const repoName = name.value.trim()
  if (!REPO_NAME_RE.test(repoName)) {
    nameError.value = t('repoForm.nameInvalid')
    return
  }
  pending.value = true
  try {
    await api.repositories.create({ name: repoName, visibility: visibility.value })
    emit('done')
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) nameError.value = t('repoForm.nameTaken')
    else serverErrors.value = error instanceof ApiError ? error.errors : [t('common.networkError')]
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <FormDialog
    :open="open"
    :title="t('repoForm.createTitle')"
    :submit-label="t('repoForm.create')"
    :pending-label="t('common.saving')"
    :pending="pending"
    :errors="serverErrors"
    @close="emit('close')"
    @submit="submit"
  >
    <FormField v-slot="{ describedby }" :label="t('repoForm.name')" required :error="nameError">
      <input
        v-model="name"
        class="field-input font-mono"
        type="text"
        autocomplete="off"
        :placeholder="t('repoForm.namePlaceholder')"
        :aria-invalid="!!nameError || undefined"
        :aria-describedby="describedby"
      />
      <p
        v-if="previewUrl"
        class="url-preview mt-1.5 mb-0 truncate font-mono text-helper text-muted"
      >
        {{ t('repoForm.urlPreview', { url: previewUrl }) }}
      </p>
    </FormField>

    <FormField as="fieldset" :label="t('repoForm.visibility')">
      <RadioGroupRoot v-model="visibility">
        <div
          v-for="v in REPO_VISIBILITIES"
          :key="v"
          class="radio-row flex items-start gap-2 py-1.5 text-note"
        >
          <RadioGroupItem :id="`vis-${v}`" :value="v" class="radio mt-0.75">
            <RadioGroupIndicator class="radio-dot" />
          </RadioGroupItem>
          <label :for="`vis-${v}`" class="flex flex-col"
            ><span>{{ t(`repoForm.${v}`) }}</span
            ><span class="mt-0.5 text-helper text-muted">{{ t(`repoForm.${v}Hint`) }}</span></label
          >
        </div>
      </RadioGroupRoot>
    </FormField>
  </FormDialog>
</template>
