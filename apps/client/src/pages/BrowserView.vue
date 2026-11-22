<script lang="ts" setup>
import { computed, ref, watch, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { storeToRefs } from 'pinia'

import { ApiError, api } from '@/api'
import type { BrowseResult, Repository } from '@/api/types'
import { resolveDetails, type DetailsInfo } from '@/lib/details'
import { useAuthStore } from '@/stores/auth'
import { useNavigationStore } from '@/stores/navigation'
import { useSiteStore } from '@/stores/site'
import DetailsCard from '@/components/DetailsCard.vue'
import FileBrowser, { type BrowserState } from '@/components/FileBrowser.vue'
import AuditPanel from '@/components/audit/AuditPanel.vue'
import ReposPanel from '@/components/repos/ReposPanel.vue'
import SettingsPanel from '@/components/settings/SettingsPanel.vue'
import TokensPanel from '@/components/tokens/TokensPanel.vue'

const route = useRoute()
const router = useRouter()
const { site } = storeToRefs(useSiteStore())
const auth = useAuthStore()
const { me, credentials, ready, signInOpen } = storeToRefs(auth)
const navigation = useNavigationStore()

const segments = computed(() => {
  const param = route.params.pathMatch
  return (Array.isArray(param) ? param : [param ?? '']).filter(Boolean)
})
const path = computed(() => segments.value.join('/'))

// --- admin panels (?tab=…, root only) ----------------------------------------

const PANELS = {
  tokens: TokensPanel,
  repos: ReposPanel,
  audit: AuditPanel,
  settings: SettingsPanel,
}
type PanelId = keyof typeof PANELS

function allowed(tab: PanelId): boolean {
  if (tab === 'repos') return auth.can('repo:admin')
  if (tab === 'settings') return auth.can('token:admin')
  return auth.can('token:admin') || auth.can('token:read')
}

/** The admin panel to show, or null for the file browser. */
const panel = computed<PanelId | null>(() => {
  const { tab } = route.query
  return path.value === '' && typeof tab === 'string' && tab in PANELS && allowed(tab as PanelId)
    ? (tab as PanelId)
    : null
})

// Strip a ?tab= that can't be shown (wrong page or missing permission) once
// the session has been restored — before that, permissions are unknown.
watchEffect(() => {
  if (ready.value && route.query.tab !== undefined && panel.value === null)
    void router.replace({ query: {} })
})

// --- browse data ---------------------------------------------------------------

type Phase = 'pending' | 'loading' | 'ready' | 'error'

const phase = ref<Phase>('pending')
const httpStatus = ref(0)
const browse = ref<BrowseResult | null>(null)
const repos = ref<Repository[]>([])
const details = ref<DetailsInfo | null>(null)

let abort: AbortController | undefined
let skeletonTimer: ReturnType<typeof setTimeout> | undefined

async function load(): Promise<void> {
  abort?.abort()
  const ac = (abort = new AbortController())
  clearTimeout(skeletonTimer)
  phase.value = 'pending'
  details.value = null
  // Skeleton only after 150ms — avoids a flash on fast responses.
  skeletonTimer = setTimeout(() => {
    if (phase.value === 'pending' && !ac.signal.aborted) phase.value = 'loading'
  }, 150)

  try {
    if (path.value === '') {
      repos.value = await api.repositories.list(ac.signal)
    } else {
      const result = await api.browse.get(path.value, ac.signal)
      browse.value = result
      navigation.lastPath = path.value
      void resolveDetails({
        repo: result.repository.name,
        path: result.path,
        entries: result.entries,
        visibility: result.repository.visibility,
        fetchText: (key) => api.artifact.text(key, ac.signal),
      }).then((info) => {
        if (!ac.signal.aborted) details.value = info
      })
    }
    if (!ac.signal.aborted) phase.value = 'ready'
  } catch (error) {
    if (ac.signal.aborted) return
    phase.value = 'error'
    httpStatus.value = error instanceof ApiError ? error.status : 0
  }
}

// The file browser shows unless a panel is selected — a requested ?tab waits
// for the session restore, since permissions are unknown until then.
const browsing = computed(() => panel.value === null && (ready.value || !route.query.tab))

// Reload on path or identity changes — keyed on the credential name so
// /api/me resolving later doesn't refetch for the same identity.
watch(
  [path, () => credentials.value?.name, browsing],
  () => {
    if (browsing.value) void load()
  },
  { immediate: true },
)

const browserState = computed<BrowserState>(() => {
  if (phase.value === 'pending' || phase.value === 'loading') return { kind: phase.value }
  if (phase.value === 'error') {
    if (httpStatus.value === 401) return { kind: 'unauthorized', repo: segments.value[0] ?? '' }
    if (httpStatus.value === 403) {
      const tokenName = me.value?.name ?? credentials.value?.name ?? ''
      return { kind: 'forbidden', tokenName, path: path.value }
    }
    if (httpStatus.value === 404) return { kind: 'not-found', path: path.value }
    return { kind: 'error' }
  }
  if (path.value === '') {
    const items = repos.value.map((r) => ({
      type: 'directory' as const,
      name: r.name,
      private: r.visibility === 'private',
    }))
    return { kind: 'ready', items, truncated: false }
  }
  return {
    kind: 'ready',
    items: browse.value?.entries ?? [],
    truncated: browse.value?.truncated ?? false,
  }
})

const privateRepo = computed(
  () => path.value !== '' && browse.value?.repository.visibility === 'private',
)

watchEffect(() => {
  document.title = path.value ? `/${path.value} – ${site.value.title}` : site.value.title
})
</script>

<template>
  <div class="page-body mx-auto max-w-page px-8 pt-8 pb-18">
    <component :is="PANELS[panel]" v-if="panel" />
    <div v-else-if="browsing" class="columns grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-10">
      <DetailsCard v-if="details && phase === 'ready' && path" :info="details" />
      <FileBrowser
        :path="path"
        :state="browserState"
        :private-repo="privateRepo"
        @retry="load"
        @signin="signInOpen = true"
        @deleted="load"
      />
    </div>
  </div>
</template>

<style scoped>
@media (min-width: 768px) {
  /* DOM order is card-then-browser so mobile shows details first;
     on desktop the browser takes the left column. */
  .columns > :deep(.details-card) {
    order: 2;
  }
  .columns > :deep(.file-browser) {
    order: 1;
  }
}
</style>
