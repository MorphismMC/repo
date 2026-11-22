import { computed, ref, watch, type Ref } from 'vue'

import { defineStore } from 'pinia'

import { SNIPPET_TOOLS, type SnippetTool } from '@/lib/snippets'
import { readStorage, writeStorage } from '@/lib/storage'

const THEME_MODES = ['system', 'light', 'dark'] as const
export type ThemeMode = (typeof THEME_MODES)[number]

/** A string preference restricted to `allowed`, persisted on change. */
function persisted<T extends string>(key: string, allowed: readonly T[], fallback: T): Ref<T> {
  const stored = readStorage(key)
  const value = ref((allowed as readonly string[]).includes(stored ?? '') ? stored : fallback)
  watch(value, (v) => {
    writeStorage(key, v)
  })
  return value as Ref<T>
}

/** A boolean preference stored as '1' (key removed when off). */
function persistedFlag(key: string): Ref<boolean> {
  const value = ref(readStorage(key) === '1')
  watch(value, (v) => {
    writeStorage(key, v ? '1' : null)
  })
  return value
}

export const usePreferencesStore = defineStore('preferences', () => {
  // 'system' means "follow the OS" — the pre-paint script in index.html treats
  // any non-light/dark stored value the same way, so no inline-script change.
  const mode = persisted<ThemeMode>('haven:theme', THEME_MODES, 'system')
  const systemDark = ref(
    typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches,
  )
  if (typeof matchMedia === 'function') {
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
      systemDark.value = e.matches
    })
  }
  const theme = computed<'light' | 'dark'>(() => {
    if (mode.value !== 'system') return mode.value
    return systemDark.value ? 'dark' : 'light'
  })
  const compact = persistedFlag('haven:browser-compact')
  const newestFirst = persistedFlag('haven:browser-newest-first')
  const showHash = persistedFlag('haven:browser-show-hash')
  const snippetTool = persisted<SnippetTool>(
    'haven:snippet-tool',
    SNIPPET_TOOLS.map((tool) => tool.id),
    'maven',
  )

  watch(theme, (t) => (document.documentElement.dataset.theme = t), { immediate: true })

  return { theme, mode, compact, newestFirst, showHash, snippetTool }
})
