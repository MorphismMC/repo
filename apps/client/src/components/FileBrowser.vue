<script lang="ts" setup>
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { CornerLeftUp, File, LayoutGrid, List, Lock, SlidersHorizontal, Trash2 } from '@lucide/vue'

import { storeToRefs } from 'pinia'

import { routeAllowed } from 'contracts'
import { api } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { usePreferencesStore } from '@/stores/preferences'
import { useToastStore } from '@/stores/toast'
import { sortEntries, visibleEntries } from '@/lib/entries'
import { formatSize } from '@/lib/format'
import AdjustmentsSheet from './AdjustmentsSheet.vue'
import ConfirmDialog from './ConfirmDialog.vue'
import IconButton from './IconButton.vue'

export type BrowserItem =
  | { type: 'directory'; name: string; private?: boolean }
  | { type: 'file'; name: string; size: number; lastModified: number }

export type BrowserState =
  | { kind: 'pending' }
  | { kind: 'loading' }
  | { kind: 'ready'; items: BrowserItem[]; truncated: boolean }
  | { kind: 'not-found'; path: string }
  | { kind: 'unauthorized'; repo: string }
  | { kind: 'forbidden'; tokenName: string; path: string }
  | { kind: 'error' }

const props = defineProps<{
  /** Full Maven path ('' at the repository list). */
  path: string
  state: BrowserState
  privateRepo: boolean
}>()

const emit = defineEmits<{ retry: []; signin: []; deleted: [] }>()

const { t } = useI18n()
const { me, credentials } = storeToRefs(useAuthStore())
const { compact, newestFirst, showHash } = storeToRefs(usePreferencesStore())
const { toast } = useToastStore()
const sheetOpen = ref(false)

const segments = computed(() => (props.path ? props.path.split('/') : []))
const segmentTo = (index: number) => `/${segments.value.slice(0, index + 1).join('/')}`
const parentTo = computed(() => `/${segments.value.slice(0, -1).join('/')}`)
const hrefFor = (item: BrowserItem) => `/${[props.path, item.name].filter(Boolean).join('/')}`

const visible = computed(() =>
  props.state.kind === 'ready'
    ? visibleEntries(sortEntries(props.state.items, newestFirst.value), showHash.value)
    : [],
)
const emptyNote = computed(() => {
  const depth = segments.value.length
  return t(
    depth === 0 ? 'browser.emptyRepos' : depth === 1 ? 'browser.emptyRepo' : 'browser.onlyHashes',
  )
})

/** Directories are SPA routes; files are plain links to the Maven URL. */
const linkProps = (item: BrowserItem) =>
  item.type === 'directory'
    ? { to: hrefFor(item) }
    : { href: hrefFor(item), onClick: (e: MouseEvent) => onFileClick(e, item) }

// Row deletion mirrors DELETE /api/browse: the server checks the prefix form
// `${path}/${name}/`, so files and directories share the same grant test.
// Root rows (repositories) never get the affordance — repos are deleted from
// the repositories admin panel.
function canDelete(item: BrowserItem): boolean {
  const token = me.value
  if (!token || !props.path) return false
  return routeAllowed(`${props.path}/${item.name}/`, token.routes, 'delete')
}

const deleteLabel = (item: BrowserItem) =>
  t(item.type === 'directory' ? 'browser.deleteDir' : 'browser.deleteFile', { name: item.name })

const confirmDelete = ref<BrowserItem | null>(null)
const deleting = ref(false)

async function deleteItem(item: BrowserItem): Promise<void> {
  confirmDelete.value = null
  deleting.value = true
  try {
    await api.browse.remove(`${props.path}/${item.name}`)
    toast(t('browser.deleted', { name: item.name }))
    emit('deleted')
  } catch {
    toast(t('browser.deleteFailed', { name: item.name }), 'error')
  } finally {
    deleting.value = false
  }
}

/** Private-repo files need the Basic header — fetch and save instead of navigating. */
async function onFileClick(event: MouseEvent, item: BrowserItem): Promise<void> {
  if (!props.privateRepo || !credentials.value) return
  event.preventDefault()
  try {
    const url = URL.createObjectURL(await api.artifact.blob(hrefFor(item).slice(1)))
    const a = document.createElement('a')
    a.href = url
    a.download = item.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  } catch {
    toast(t('browser.downloadFailed', { name: item.name }), 'error')
  }
}
</script>

<template>
  <section class="file-browser min-w-0" :aria-label="t('browser.ariaLabel')">
    <div class="browser-head mb-5">
      <div class="head-row flex items-start justify-between gap-4">
        <h1 class="index-title m-0 wrap-anywhere text-heading leading-title font-bold">
          {{ t('browser.indexOf') }}
          <RouterLink to="/" class="seg text-ink font-bold hover:underline">/</RouterLink
          ><wbr /><template v-for="(seg, i) in segments" :key="i"
            ><template v-if="i > 0">/<wbr /></template
            ><span v-if="i === segments.length - 1" class="seg-tail whitespace-nowrap"
              ><RouterLink :to="segmentTo(i)" class="seg text-ink font-bold hover:underline">{{
                seg
              }}</RouterLink
              ><RouterLink
                :to="parentTo"
                class="parent-icon ml-2 inline-flex items-center align-[-2px] text-muted hover:text-ink"
                :aria-label="t('browser.parentDir')"
                :title="t('browser.parentDir')"
                ><CornerLeftUp :size="15" :stroke-width="2" aria-hidden="true" /></RouterLink></span
            ><RouterLink v-else :to="segmentTo(i)" class="seg text-ink font-bold hover:underline">{{
              seg
            }}</RouterLink></template
          >
        </h1>
        <div class="head-actions flex flex-none gap-2">
          <IconButton
            :icon="compact ? LayoutGrid : List"
            :label="compact ? t('browser.viewCard') : t('browser.viewCompact')"
            @click="compact = !compact"
          />
          <IconButton
            :icon="SlidersHorizontal"
            :label="t('browser.adjustments')"
            @click="sheetOpen = true"
          />
        </div>
      </div>
    </div>

    <div class="listing min-h-55">
      <!-- pending: under 150ms, render nothing to avoid a flash -->
      <div v-if="state.kind === 'pending'" class="state-space min-h-55" />

      <ul
        v-else-if="state.kind === 'loading'"
        class="entries card m-0 flex list-none flex-col gap-1.5 p-0"
        aria-busy="true"
      >
        <li v-for="i in 5" :key="i" class="skel h-11 rounded-pill bg-surface opacity-55" />
      </ul>

      <template v-else-if="state.kind === 'ready'">
        <p
          v-if="visible.length === 0"
          class="empty-note rounded-box bg-surface px-6 py-5 text-note text-ink-soft"
        >
          {{ emptyNote }}
        </p>
        <ul v-else-if="!compact" class="entries card m-0 flex list-none flex-col gap-1.5 p-0">
          <li v-for="item in visible" :key="item.name">
            <div
              class="row flex min-h-11 items-center rounded-pill bg-surface text-ink transition-shadow duration-150 ease-out hover:shadow-card"
            >
              <component
                :is="item.type === 'directory' ? RouterLink : 'a'"
                v-bind="linkProps(item)"
                class="row-link flex min-h-11 min-w-0 flex-1 items-center gap-2.5 px-6 text-ink"
              >
                <span class="row-icon inline-flex w-4.5 flex-none items-center justify-center"
                  ><span
                    v-if="item.type === 'directory'"
                    class="dot h-1.5 w-1.5 rounded-pill bg-dot"
                    aria-hidden="true" /><File
                    v-else
                    :size="14"
                    :stroke-width="2"
                    class="file-glyph text-file-icon"
                    aria-hidden="true"
                /></span>
                <span class="row-name truncate text-row font-semibold">{{ item.name }}</span>
                <Lock
                  v-if="item.type === 'directory' && item.private"
                  :size="13"
                  :stroke-width="2"
                  class="row-lock flex-none text-muted"
                  :aria-label="t('browser.privateRepo')"
                />
                <span
                  v-if="item.type === 'file'"
                  class="row-size file-size ml-auto flex-none text-label text-muted"
                  >{{ formatSize(item.size) }}</span
                >
              </component>
              <button
                v-if="canDelete(item)"
                type="button"
                class="row-del mr-2 inline-flex size-7 flex-none items-center justify-center rounded-pill text-muted transition hover:text-danger disabled:cursor-default disabled:opacity-45"
                :aria-label="deleteLabel(item)"
                :title="deleteLabel(item)"
                :disabled="deleting"
                @click="confirmDelete = item"
              >
                <Trash2 :size="14" :stroke-width="2" aria-hidden="true" />
              </button>
            </div>
          </li>
        </ul>
        <div v-else class="compact-box rounded-box bg-surface px-5 py-3.5">
          <ul class="compact-list m-0 list-disc pl-5.5">
            <li v-for="item in visible" :key="item.name" class="list-item leading-7.5">
              <component
                :is="item.type === 'directory' ? RouterLink : 'a'"
                v-bind="linkProps(item)"
                class="-ml-2 inline-flex h-7.5 items-center gap-1.5 rounded-inline px-2 text-row font-normal text-ink hover:bg-accent-soft"
                >{{ item.name
                }}<Lock
                  v-if="item.type === 'directory' && item.private"
                  :size="12"
                  :stroke-width="2"
                  class="row-lock flex-none text-muted"
                  :aria-label="t('browser.privateRepo')"
              /></component>
            </li>
          </ul>
        </div>
        <p
          v-if="visible.length && state.truncated"
          class="truncated mt-3.5 mx-1 text-label text-muted"
        >
          {{ t('browser.truncated') }}
        </p>
      </template>

      <div v-else class="state-note rounded-box bg-surface px-6 py-5 text-note text-ink-soft">
        <template v-if="state.kind === 'not-found'">
          <p class="mt-0 mb-3.5">{{ t('browser.notFound', { path: state.path }) }}</p>
          <RouterLink :to="parentTo" class="pill-button border border-solid border-hairline">{{
            t('browser.goUp', { label: parentTo })
          }}</RouterLink>
        </template>
        <template v-else-if="state.kind === 'unauthorized'">
          <p class="mt-0 mb-3.5">{{ t('browser.unauthorized', { repo: state.repo }) }}</p>
          <button
            type="button"
            class="pill-button border border-solid border-hairline"
            @click="emit('signin')"
          >
            {{ t('header.signIn') }}
          </button>
        </template>
        <template v-else-if="state.kind === 'forbidden'">
          <p class="mt-0 mb-3.5">
            {{ t('browser.forbidden', { name: state.tokenName, path: state.path }) }}
          </p>
          <button
            type="button"
            class="pill-button border border-solid border-hairline"
            @click="emit('signin')"
          >
            {{ t('browser.switchToken') }}
          </button>
        </template>
        <template v-else>
          <p class="mt-0 mb-3.5">{{ t('browser.loadError') }}</p>
          <button
            type="button"
            class="pill-button border border-solid border-hairline"
            @click="emit('retry')"
          >
            {{ t('common.retry') }}
          </button>
        </template>
      </div>
    </div>

    <AdjustmentsSheet v-model:open="sheetOpen" />
    <ConfirmDialog
      :open="confirmDelete !== null"
      :message="
        confirmDelete
          ? t(
              confirmDelete.type === 'directory'
                ? 'browser.confirmDeleteDir'
                : 'browser.confirmDeleteFile',
              { name: confirmDelete.name },
            )
          : ''
      "
      :confirm-label="t('browser.deleteConfirm')"
      danger
      @confirm="confirmDelete && deleteItem(confirmDelete)"
      @close="confirmDelete = null"
    />
  </section>
</template>
