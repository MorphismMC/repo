<script lang="ts" setup>
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'

import { storeToRefs } from 'pinia'

import { useAuthStore } from '@/stores/auth'
import { useNavigationStore } from '@/stores/navigation'

const { t } = useI18n()
const route = useRoute()
const { can } = useAuthStore()
const { lastPath } = storeToRefs(useNavigationStore())

const tabs = computed(() => {
  const canReadTokens = can('token:admin') || can('token:read')
  const all = [
    { id: undefined, to: `/${lastPath.value}`, label: t('tabs.overview'), show: true },
    { id: 'tokens', to: '/?tab=tokens', label: t('tabs.tokens'), show: canReadTokens },
    { id: 'repos', to: '/?tab=repos', label: t('tabs.repos'), show: can('repo:admin') },
    { id: 'audit', to: '/?tab=audit', label: t('tabs.audit'), show: canReadTokens },
    { id: 'settings', to: '/?tab=settings', label: t('tabs.settings'), show: can('token:admin') },
  ]
  return all.filter((tab) => tab.show)
})
const isActive = (id: string | undefined) =>
  id === undefined
    ? !['repos', 'tokens', 'audit', 'settings'].includes(String(route.query.tab))
    : route.query.tab === id
</script>

<template>
  <nav
    class="page-tabs border-b border-solid border-hairline bg-bg"
    :aria-label="t('tabs.sectionsLabel')"
  >
    <div class="tabs-inner mx-auto flex max-w-page gap-7 overflow-x-auto px-8">
      <RouterLink
        v-for="tab in tabs"
        :key="tab.to"
        :to="tab.to"
        class="tab relative px-0.5 pt-3.5 pb-3.25 text-row font-semibold text-muted whitespace-nowrap transition-colors duration-150 ease-out hover:text-ink"
        :class="{ active: isActive(tab.id) }"
        :aria-current="isActive(tab.id) ? 'page' : undefined"
        >{{ tab.label }}</RouterLink
      >
    </div>
  </nav>
</template>

<style scoped>
.tab.active {
  color: var(--text);
}
.tab.active::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 2px;
  background: var(--text);
}
</style>
