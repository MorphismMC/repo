<script lang="ts" setup>
import { computed, ref } from 'vue'
import { Check, Clipboard } from '@lucide/vue'
import { useI18n } from 'vue-i18n'

import { storeToRefs } from 'pinia'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from 'reka-ui'

import { usePreferencesStore } from '@/stores/preferences'
import { useSiteStore } from '@/stores/site'
import { useToastStore } from '@/stores/toast'
import type { DetailsInfo } from '@/lib/details'
import {
  SNIPPET_TOOLS,
  artifactSnippet,
  credentialHintParams,
  repositorySnippet,
  toText,
  type SnippetTool,
} from '@/lib/snippets'
import CodeBlock from './CodeBlock.vue'
import IconButton from './IconButton.vue'

const props = defineProps<{ info: DetailsInfo }>()

const { t } = useI18n()
const { site } = storeToRefs(useSiteStore())
const { snippetTool } = storeToRefs(usePreferencesStore())
const { toast } = useToastStore()

const copied = ref(false)
let copyTimer: ReturnType<typeof setTimeout> | undefined

const title = computed(() =>
  props.info.kind === 'artifact' ? t('details.artifactTitle') : t('details.repositoryTitle'),
)

const snippetContext = computed(() => ({
  siteTitle: site.value.title,
  repo: props.info.repo,
  origin: window.location.origin,
  hostname: window.location.hostname,
  visibility: props.info.visibility,
}))

function snippetFor(tool: SnippetTool) {
  const ctx = snippetContext.value
  if (props.info.kind === 'artifact') {
    return artifactSnippet(tool, ctx, {
      groupId: props.info.groupId,
      artifactId: props.info.artifactId,
      version: props.info.version,
    })
  }
  return repositorySnippet(tool, ctx)
}

const HINT_KEY = {
  maven: 'details.hint.maven',
  'gradle-kotlin': 'details.hint.gradle',
  'gradle-groovy': 'details.hint.gradle',
  sbt: 'details.hint.sbt',
} as const

function hintFor(tool: SnippetTool) {
  const ctx = snippetContext.value
  if (ctx.visibility !== 'private') return null
  return t(HINT_KEY[tool], credentialHintParams(ctx))
}

const snippet = computed(() => snippetFor(snippetTool.value))

async function copySnippet(): Promise<void> {
  const text = toText(snippet.value)
  try {
    await navigator.clipboard.writeText(text)
    copied.value = true
    clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copied.value = false
    }, 2000)
    toast(t('common.copied'))
  } catch {
    // Clipboard API unavailable — select the code so Ctrl+C works.
    const code = document.querySelector<HTMLElement>('.details-card .code-well code')
    if (code) {
      const range = document.createRange()
      range.selectNodeContents(code)
      const sel = window.getSelection()
      sel?.removeAllRanges()
      sel?.addRange(range)
    }
    toast(t('common.copyFallback'), 'info')
  }
}
</script>

<template>
  <aside
    class="details-card min-w-0 rounded-card bg-surface p-6 shadow-card md:sticky md:top-6 md:self-start"
    :aria-label="title"
  >
    <div class="card-head mb-3.5 flex items-center justify-between gap-3">
      <h2 class="card-title m-0 text-heading font-bold">{{ title }}</h2>
      <IconButton
        :icon="copied ? Check : Clipboard"
        :label="copied ? t('details.copied') : t('details.copy')"
        @click="copySnippet"
      />
    </div>
    <TabsRoot v-model="snippetTool" class="tabs-root">
      <TabsList
        class="tabs mb-4 flex overflow-x-auto border-b border-solid border-hairline"
        :aria-label="t('details.snippetFormat')"
      >
        <TabsTrigger
          v-for="tool in SNIPPET_TOOLS"
          :key="tool.id"
          :value="tool.id"
          class="tab -mb-px grow shrink-0 basis-auto border-b-2 border-solid border-transparent px-2.5 pt-2 pb-2.25 text-center text-detail font-semibold text-muted whitespace-nowrap transition-colors duration-150 ease-out hover:text-ink data-[state=active]:border-b-ink data-[state=active]:text-ink"
        >
          {{ tool.label }}
        </TabsTrigger>
      </TabsList>
      <TabsContent
        v-for="tool in SNIPPET_TOOLS"
        :key="tool.id"
        :value="tool.id"
        class="panel min-w-0"
      >
        <CodeBlock :tokens="snippetFor(tool.id)" />
        <p v-if="hintFor(tool.id)" class="hint mt-3 mx-0.5 text-label text-muted">
          {{ hintFor(tool.id) }}
        </p>
      </TabsContent>
    </TabsRoot>
  </aside>
</template>

<style scoped>
@media (max-width: 767px) {
  /* Four tabs can't share one row at 375px — a 2x2 grid keeps every label
     fully visible with no horizontal scrolling. */
  .tabs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    border-bottom: 0;
  }
  .tab {
    flex: none;
    padding: 9px 4px 10px;
    font-size: var(--text-size-note);
    border-bottom: 2px solid var(--border);
    margin-bottom: 0;
  }
}
</style>
