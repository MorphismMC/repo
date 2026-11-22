<script lang="ts" setup>
import { computed, ref } from 'vue'
import { Check, KeyRound, Languages, Monitor, Moon, Sun, SunMoon } from '@lucide/vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'

import { storeToRefs } from 'pinia'
import {
  DropdownMenuContent,
  DropdownMenuItemIndicator,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from 'reka-ui'

import { isSupportedLocale, LOCALE_NAMES, setLocale, SUPPORTED_LOCALES } from '@/i18n'
import { useAuthStore } from '@/stores/auth'
import { usePreferencesStore } from '@/stores/preferences'
import { useSiteStore } from '@/stores/site'
import SignInDialog from './SignInDialog.vue'
import TokenSelfDialog from './tokens/TokenSelfDialog.vue'

const { t, locale } = useI18n()
const { site } = storeToRefs(useSiteStore())
const auth = useAuthStore()
const { me, credentials, signInOpen } = storeToRefs(auth)
const selfOpen = ref(false)
const prefs = usePreferencesStore()
const { theme, mode } = storeToRefs(prefs)

const THEME_OPTIONS = [
  { id: 'system', icon: Monitor, label: 'header.themeSystem' },
  { id: 'light', icon: Sun, label: 'header.themeLight' },
  { id: 'dark', icon: Moon, label: 'header.themeDark' },
] as const

const themeIcon = computed(() => {
  if (mode.value === 'system') return SunMoon
  return theme.value === 'dark' ? Moon : Sun
})

function onThemeSelect(value: unknown): void {
  if (value === 'system' || value === 'light' || value === 'dark') mode.value = value
}

function onLocaleSelect(value: unknown): void {
  if (isSupportedLocale(value)) setLocale(value)
}
</script>

<template>
  <header class="app-header h-18 bg-bg">
    <div class="header-inner flex h-full max-w-page items-center justify-between px-8 mx-auto">
      <RouterLink to="/" class="site-title text-display font-medium tracking-masthead">{{
        site.title
      }}</RouterLink>
      <div class="header-actions flex items-center gap-2.5">
        <template v-if="credentials">
          <button
            type="button"
            class="signed-in-pill inline-flex items-center gap-1.5 rounded-pill bg-surface px-3.5 py-1.75 text-muted text-note transition-shadow duration-150 ease-out hover:shadow-card"
            :title="t('header.signedInAs', { name: me?.name ?? credentials.name })"
            :aria-label="t('header.myToken')"
            @click="selfOpen = true"
          >
            <KeyRound :size="15" :stroke-width="2" aria-hidden="true" />
            <span class="token-name text-ink font-semibold">{{
              me?.name ?? credentials.name
            }}</span>
          </button>
          <button type="button" class="pill-button" @click="auth.signOut()">
            {{ t('header.signOut') }}
          </button>
        </template>
        <button v-else type="button" class="pill-button" @click="signInOpen = true">
          {{ t('header.signIn') }}
        </button>
        <DropdownMenuRoot>
          <DropdownMenuTrigger class="icon-pill size-9" :aria-label="t('header.switchLanguage')">
            <Languages :size="18" :stroke-width="2" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuPortal>
            <DropdownMenuContent align="end" :side-offset="8" class="lang-menu menu-panel min-w-36">
              <DropdownMenuRadioGroup :model-value="locale" @update:model-value="onLocaleSelect">
                <DropdownMenuRadioItem
                  v-for="loc in SUPPORTED_LOCALES"
                  :key="loc"
                  :value="loc"
                  class="lang-item menu-item relative"
                >
                  <span class="item-check inline-flex w-4 flex-none justify-center">
                    <DropdownMenuItemIndicator>
                      <Check :size="14" :stroke-width="2.5" aria-hidden="true" />
                    </DropdownMenuItemIndicator>
                  </span>
                  {{ LOCALE_NAMES[loc] }}
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenuPortal>
        </DropdownMenuRoot>
        <DropdownMenuRoot>
          <DropdownMenuTrigger class="icon-pill size-9" :aria-label="t('header.theme')">
            <component :is="themeIcon" :size="18" :stroke-width="2" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuPortal>
            <DropdownMenuContent
              align="end"
              :side-offset="8"
              class="theme-menu menu-panel min-w-36"
            >
              <DropdownMenuRadioGroup :model-value="mode" @update:model-value="onThemeSelect">
                <DropdownMenuRadioItem
                  v-for="opt in THEME_OPTIONS"
                  :key="opt.id"
                  :value="opt.id"
                  class="theme-item menu-item relative"
                >
                  <span class="item-check inline-flex w-4 flex-none justify-center">
                    <DropdownMenuItemIndicator>
                      <Check :size="14" :stroke-width="2.5" aria-hidden="true" />
                    </DropdownMenuItemIndicator>
                  </span>
                  <component :is="opt.icon" :size="14" :stroke-width="2" aria-hidden="true" />
                  {{ t(opt.label) }}
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenuPortal>
        </DropdownMenuRoot>
      </div>
    </div>
  </header>
  <SignInDialog :open="signInOpen" @close="signInOpen = false" />
  <TokenSelfDialog v-if="credentials" :open="selfOpen" @close="selfOpen = false" />
</template>

<style scoped>
@media (max-width: 560px) {
  /* Visually hidden, not display:none — the name stays in the a11y tree. */
  .token-name {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
  }
}
</style>
