<script lang="ts" setup>
import { TooltipProvider } from 'reka-ui'
import { useI18n } from 'vue-i18n'

import AppHeader from './components/AppHeader.vue'
import PageTabs from './components/PageTabs.vue'
import SiteHero from './components/SiteHero.vue'
import ToastRegion from './components/ToastRegion.vue'

const { t } = useI18n()
</script>

<template>
  <TooltipProvider :delay-duration="400" ignore-non-keyboard-focus>
    <a class="skip-link" href="#main">{{ t('app.skipLink') }}</a>
    <AppHeader />
    <SiteHero />
    <PageTabs />
    <main id="main">
      <router-view />
    </main>
    <ToastRegion />
  </TooltipProvider>
</template>
