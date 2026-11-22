<script lang="ts" setup>
import { Globe } from '@lucide/vue'

import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'

import { useSiteStore } from '@/stores/site'

const { t } = useI18n()
const { site } = storeToRefs(useSiteStore())
const initial = () => site.value.title.trim().charAt(0) || 'h'
</script>

<template>
  <section class="hero pt-5 pb-10">
    <div class="hero-inner mx-auto flex max-w-page items-center gap-6 px-8 max-sm:gap-4">
      <div
        class="logo flex flex-none size-28 items-center justify-center overflow-hidden rounded-pill border-4 border-solid border-hairline bg-surface max-sm:size-20"
        aria-hidden="true"
      >
        <img
          v-if="site.logoUrl"
          :src="site.logoUrl"
          :alt="site.title"
          class="size-full object-cover"
        />
        <span
          v-else
          class="logo-initial text-logo-glyph font-bold text-ink max-sm:text-logo-glyph-compact"
          >{{ initial() }}</span
        >
      </div>
      <div class="hero-meta flex flex-col gap-1.5">
        <p class="powered m-0 text-row font-medium">
          {{ t('hero.poweredBy') }}
        </p>
        <a
          v-if="site.homepage"
          class="homepage inline-flex w-fit items-center gap-1.5 text-note text-muted hover:underline"
          :href="site.homepage"
          rel="noopener"
        >
          <Globe :size="14" :stroke-width="2" aria-hidden="true" />
          <span>{{ site.homepage }}</span>
        </a>
        <p v-if="site.description" class="description max-w-prose text-note text-muted">
          {{ site.description }}
        </p>
      </div>
    </div>
  </section>
</template>
