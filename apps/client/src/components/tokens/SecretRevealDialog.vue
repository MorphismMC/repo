<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { Check, Clipboard } from '@lucide/vue'
import { useI18n } from 'vue-i18n'

import { storeToRefs } from 'pinia'

import type { IssuedToken } from '@/api/types'
import { camelCase, slug, xmlEscape } from '@/lib/snippets'
import { useSiteStore } from '@/stores/site'
import { useToastStore } from '@/stores/toast'
import AppDialog from '@/components/AppDialog.vue'
import IconButton from '@/components/IconButton.vue'

/** One-time secret display for a freshly issued token; open while `token` is set. */
const props = defineProps<{ token: IssuedToken | null }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const { toast } = useToastStore()
const { site } = storeToRefs(useSiteStore())
const copied = ref('')

// Keep the last token around while the dialog animates closed.
const shown = ref<IssuedToken | null>(props.token)
watch(
  () => props.token,
  (token) => {
    if (!token) return
    shown.value = token
    copied.value = ''
  },
)
const name = computed(() => shown.value?.name ?? '')
const secret = computed(() => shown.value?.secret ?? '')

/** First concrete route path, else the site slug alone — matches ids() conventions. */
const repoId = computed(() => {
  const path = shown.value?.routes[0]?.path
  const repo = path && path !== '*' ? path.replace(/\/+$/, '') : null
  return repo ? `${slug(site.value.title)}-${repo}` : slug(site.value.title)
})

const settingsXml = computed(() =>
  [
    '<server>',
    `  <id>${xmlEscape(repoId.value)}</id>`,
    `  <username>${xmlEscape(name.value)}</username>`,
    `  <password>${xmlEscape(secret.value)}</password>`,
    '</server>',
  ].join('\n'),
)

const gradleProps = computed(() => {
  const n = camelCase(repoId.value)
  return `${n}Username=${name.value}\n${n}Password=${secret.value}`
})

const copyChips = computed(() => [
  { key: 'xml', label: 'settings.xml', text: settingsXml.value },
  { key: 'gradle', label: 'gradle.properties', text: gradleProps.value },
])

async function copy(text: string, key: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
    copied.value = key
    toast(t('common.copied'))
  } catch {
    toast(t('common.copyFallback'), 'info')
  }
}
</script>

<template>
  <AppDialog :open="token !== null" :aria-label="t('reveal.title')" @close="emit('close')">
    <div class="reveal p-6">
      <h2 class="reveal-title m-0 mb-1.5 text-title font-semibold">{{ t('reveal.title') }}</h2>
      <p class="reveal-sub m-0 mb-4 text-detail text-muted">
        <i18n-t keypath="reveal.sub">
          <template #name>
            <strong>{{ name }}</strong>
          </template>
        </i18n-t>
      </p>
      <div class="secret-row flex gap-2">
        <input
          class="secret-field h-10 min-w-0 flex-1 rounded-well border border-solid border-hairline bg-code-bg px-3 font-mono text-label text-ink"
          type="text"
          readonly
          :value="secret"
          :aria-label="t('reveal.secretLabel')"
        />
        <IconButton
          :icon="copied === 'raw' ? Check : Clipboard"
          :label="copied === 'raw' ? t('reveal.copied') : t('reveal.copy')"
          @click="copy(secret, 'raw')"
        />
      </div>
      <div class="copy-as mt-2.5 flex items-center gap-2">
        <span class="text-helper font-semibold text-muted">{{ t('reveal.copyAs') }}</span>
        <button
          v-for="chip in copyChips"
          :key="chip.key"
          type="button"
          class="copy-chip inline-flex items-center gap-1.5 rounded-pill border border-solid border-hairline bg-surface px-2.5 py-1 font-mono text-helper text-ink-soft transition duration-150 ease-out hover:text-ink hover:shadow-card"
          @click="copy(chip.text, chip.key)"
        >
          <Check v-if="copied === chip.key" :size="11" :stroke-width="3" aria-hidden="true" />
          {{ chip.label }}
        </button>
      </div>
      <div class="actions mt-4.5 flex justify-end">
        <button type="button" class="btn-primary h-9.5 px-5.5" @click="emit('close')">
          {{ t('reveal.done') }}
        </button>
      </div>
    </div>
  </AppDialog>
</template>
