import { ref } from 'vue'

import { defineStore } from 'pinia'

import { api } from '@/api'
import type { SiteInfo } from '@/api/types'

export const useSiteStore = defineStore('site', () => {
  const site = ref<SiteInfo>({ title: 'haven', description: null, homepage: null, logoUrl: null })

  api
    .site()
    .then((info) => (site.value = info))
    .catch(() => {
      /* keep the fallback */
    })

  return { site }
})
