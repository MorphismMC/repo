<script lang="ts" setup>
import { computed, ref, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { VisuallyHidden } from 'reka-ui'

import { storeToRefs } from 'pinia'

import { api } from '@/api'
import type { SiteSettings } from '@/api/types'
import { useAction, usePanelData } from '@/composables/panel'
import { useSiteStore } from '@/stores/site'
import { useToastStore } from '@/stores/toast'
import FormField from '@/components/FormField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'

const { t } = useI18n()
const { toast } = useToastStore()
const { pending, run } = useAction()
const { site } = storeToRefs(useSiteStore())

const { data, loading, error, load } = usePanelData<SiteSettings | null>(
  api.settings.get,
  null,
  'settings.loadError',
)

const form = ref<SiteSettings>({
  title: '',
  description: '',
  homepage: '',
  logoUrl: '',
  allowOverwrite: true,
  generateChecksums: false,
  maxUploadBytes: null,
  snapshotKeep: null,
})
watchEffect(() => {
  if (data.value) form.value = { ...data.value }
})

const dirty = computed(
  () =>
    data.value !== null &&
    (Object.keys(form.value) as (keyof SiteSettings)[]).some(
      (k) => form.value[k] !== data.value![k],
    ),
)

// Number fields treat empty input as "unset" — the server then inherits the
// env-var seed rather than enforcing a literal value.
const inheritNum = (key: 'maxUploadBytes' | 'snapshotKeep') =>
  computed({
    get: () => form.value[key] ?? '',
    set: (v: number | string) => {
      const n = Number(v)
      form.value[key] = v === '' || !Number.isFinite(n) ? null : n
    },
  })
const maxUpload = inheritNum('maxUploadBytes')
const snapshotKeep = inheritNum('snapshotKeep')

const save = () =>
  run(async () => {
    const next = await api.settings.update(form.value)
    data.value = next
    // Header/document title re-derive server-side fallbacks (env, product name).
    site.value = await api.site()
    toast(t('settings.saved'))
  })
</script>

<template>
  <section class="min-w-0" :aria-label="t('settings.title')">
    <div class="panel-card rounded-card bg-surface px-6 py-5.5 shadow-card">
      <h2 class="panel-title m-0 text-title font-semibold">{{ t('settings.title') }}</h2>
      <p class="panel-count mt-0.75 mb-4.5 text-label text-muted">{{ t('settings.subtitle') }}</p>

      <div v-if="error" class="state-note rounded-box bg-surface-hover px-6 py-5 text-note">
        <p class="m-0 mb-3 text-ink-soft" role="alert">{{ error }}</p>
        <button type="button" class="btn-ghost h-9 px-4" @click="load">
          {{ t('common.retry') }}
        </button>
      </div>

      <div v-else-if="loading" aria-busy="true">
        <VisuallyHidden role="status">{{ t('settings.loading') }}</VisuallyHidden>
        <div
          v-for="i in 3"
          :key="i"
          class="skel-row border-b border-solid border-hairline py-3.5 last:border-b-0"
        >
          <div class="skel mb-1.5 block h-4 w-32 rounded-pill bg-surface-hover" />
          <div class="skel block h-3 w-52 rounded-pill bg-surface-hover" />
        </div>
      </div>

      <form v-else @submit.prevent="save">
        <FormField :label="t('settings.siteTitle')" :hint="t('settings.siteTitleHint')">
          <input
            v-model="form.title"
            type="text"
            class="field-input"
            :placeholder="site.title"
            maxlength="80"
          />
        </FormField>
        <FormField :label="t('settings.siteDescription')" :hint="t('settings.siteDescriptionHint')">
          <input v-model="form.description" type="text" class="field-input" maxlength="200" />
        </FormField>
        <FormField :label="t('settings.siteHomepage')" :hint="t('settings.siteHomepageHint')">
          <input
            v-model="form.homepage"
            type="text"
            class="field-input"
            maxlength="255"
            placeholder="https://…"
          />
        </FormField>
        <FormField :label="t('settings.siteLogoUrl')" :hint="t('settings.siteLogoUrlHint')">
          <input
            v-model="form.logoUrl"
            type="text"
            class="field-input"
            maxlength="255"
            placeholder="https://…"
          />
        </FormField>
        <FormField :label="t('settings.maxUploadBytes')" :hint="t('settings.maxUploadBytesHint')">
          <input v-model="maxUpload" type="number" class="field-input" min="1" step="1" />
        </FormField>
        <FormField :label="t('settings.snapshotKeep')" :hint="t('settings.snapshotKeepHint')">
          <input v-model="snapshotKeep" type="number" class="field-input" min="0" step="1" />
        </FormField>

        <div class="switch-rows flex flex-col">
          <div
            class="switch-row flex items-center justify-between gap-6 border-b border-solid border-hairline py-2.5 last:border-b-0"
          >
            <span class="switch-label text-note text-ink">
              {{ t('settings.allowOverwrite') }}
              <p class="m-0 mt-0.5 text-helper font-normal text-muted">
                {{ t('settings.overwriteHint') }}
              </p>
            </span>
            <ToggleSwitch v-model="form.allowOverwrite" :label="t('settings.allowOverwrite')" />
          </div>
          <div
            class="switch-row flex items-center justify-between gap-6 border-b border-solid border-hairline py-2.5 last:border-b-0"
          >
            <span class="switch-label text-note text-ink">
              {{ t('settings.generateChecksums') }}
              <p class="m-0 mt-0.5 text-helper font-normal text-muted">
                {{ t('settings.checksumsHint') }}
              </p>
            </span>
            <ToggleSwitch
              v-model="form.generateChecksums"
              :label="t('settings.generateChecksums')"
            />
          </div>
        </div>

        <div class="mt-5 flex justify-end">
          <button type="submit" class="btn-primary h-9 px-4" :disabled="pending || !dirty">
            {{ pending ? t('common.saving') : t('settings.save') }}
          </button>
        </div>
      </form>
    </div>
  </section>
</template>
