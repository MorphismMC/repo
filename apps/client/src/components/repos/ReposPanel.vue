<script lang="ts" setup>
import { computed, ref } from 'vue'
import { Database, Globe, Lock, Plus, Trash2 } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { api } from '@/api'
import type { Repository, RepoStats } from '@/api/types'
import { useAction, usePanelData } from '@/composables/panel'
import { formatDate, formatSize } from '@/lib/format'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import ActionMenu, { type MenuAction } from '@/components/ActionMenu.vue'
import AdminPanel from '@/components/AdminPanel.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import RepoFormDialog from './RepoFormDialog.vue'

const { t, locale } = useI18n()
const auth = useAuthStore()
const { toast } = useToastStore()
const { pending, run } = useAction()

const stats = ref<Record<string, RepoStats>>({})

/** Stats fill in lazily per row — each call is a cached R2 listing scan. */
async function fetchRepos(): Promise<Repository[]> {
  const list = await api.repositories.list()
  stats.value = {}
  for (const { name } of list) {
    api.repositories
      .stats(name)
      .then((s) => (stats.value = { ...stats.value, [name]: s }))
      .catch(() => {})
  }
  return list
}

const { data: repos, loading, error, load } = usePanelData(fetchRepos, [], 'repos.loadError')

const isAdmin = computed(() => auth.can('repo:admin'))
const formOpen = ref(false)
const confirmDelete = ref<Repository | null>(null)

const VISIBILITY_ICONS = { public: Globe, private: Lock }
const flipped = (r: Repository) => (r.visibility === 'public' ? 'private' : 'public')

function onCreated(): void {
  formOpen.value = false
  toast(t('repos.created'))
  void load()
}

const toggleVisibility = (repo: Repository) =>
  run(async () => {
    const visibility = flipped(repo)
    await api.repositories.setVisibility(repo.name, visibility)
    toast(t(visibility === 'private' ? 'repos.nowPrivate' : 'repos.nowPublic', { name: repo.name }))
    void load()
  })

const remove = (repo: Repository) =>
  run(async () => {
    confirmDelete.value = null
    const { artifacts } = await api.repositories.remove(repo.name)
    toast(
      artifacts > 0
        ? t('repos.deletedWithArtifacts', { name: repo.name, n: artifacts })
        : t('repos.deleted', { name: repo.name }),
    )
    void load()
  })

function actionsFor(repo: Repository): MenuAction[] {
  return [
    {
      label: t(repo.visibility === 'public' ? 'repos.makePrivate' : 'repos.makePublic'),
      icon: VISIBILITY_ICONS[flipped(repo)],
      select: () => void toggleVisibility(repo),
    },
    {
      label: t('repos.delete'),
      icon: Trash2,
      danger: true,
      select: () => (confirmDelete.value = repo),
    },
  ]
}
</script>

<template>
  <AdminPanel
    class="repos-panel"
    :title="t('repos.title')"
    :count="t('repos.count', repos.length)"
    :loading="loading"
    :error="error"
    :empty="repos.length === 0"
    :loading-label="t('repos.loading')"
    :empty-icon="Database"
    :empty-title="t('repos.emptyTitle')"
    @retry="load"
  >
    <template v-if="isAdmin" #actions>
      <button type="button" class="create-btn btn-create flex-none" @click="formOpen = true">
        <Plus :size="15" :stroke-width="2" aria-hidden="true" /> {{ t('repos.create') }}
      </button>
    </template>

    <template #empty>
      <button
        v-if="isAdmin"
        type="button"
        class="create-btn btn-create mt-4"
        @click="formOpen = true"
      >
        <Plus :size="15" :stroke-width="2" aria-hidden="true" /> {{ t('repos.create') }}
      </button>
    </template>

    <ul class="repo-list m-0 list-none p-0">
      <li
        v-for="repo in repos"
        :key="repo.name"
        class="repo-row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-solid border-hairline py-3 last:border-b-0"
      >
        <div class="repo-id min-w-0">
          <div class="row-title flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <RouterLink
              :to="`/${repo.name}`"
              class="repo-name min-w-0 break-words text-row font-semibold text-ink no-underline hover:underline"
              >{{ repo.name }}</RouterLink
            >
            <span
              class="vis-chip inline-flex flex-none items-center gap-1 rounded-pill border border-solid border-hairline px-2 py-px text-helper font-semibold text-ink-soft"
            >
              <component
                :is="VISIBILITY_ICONS[repo.visibility]"
                :size="11"
                :stroke-width="2"
                aria-hidden="true"
              />
              {{ t(`repos.${repo.visibility}`) }}
            </span>
          </div>
          <p class="repo-meta m-0 mt-0.5 text-helper text-muted">
            <span class="whitespace-nowrap">{{
              t('repos.createdAt', { date: formatDate(repo.createdAt, locale) })
            }}</span>
            <template v-if="stats[repo.name]"
              ><span class="meta-sep" aria-hidden="true"> · </span
              ><span class="whitespace-nowrap">{{
                t('repos.stats', {
                  objects: stats[repo.name]!.objects,
                  size: formatSize(stats[repo.name]!.bytes),
                })
              }}</span></template
            >
          </p>
        </div>
        <div v-if="isAdmin" class="row-actions">
          <ActionMenu
            :label="t('common.actionsMenu', { name: repo.name })"
            :actions="actionsFor(repo)"
            :disabled="pending"
          />
        </div>
      </li>
    </ul>
  </AdminPanel>

  <RepoFormDialog :open="formOpen" @close="formOpen = false" @done="onCreated" />
  <ConfirmDialog
    :open="confirmDelete !== null"
    :message="t('repos.confirmDelete', { name: confirmDelete?.name ?? '' })"
    :confirm-label="t('repos.delete')"
    :confirm-text="confirmDelete?.name"
    danger
    @confirm="confirmDelete && remove(confirmDelete)"
    @close="confirmDelete = null"
  />
</template>
