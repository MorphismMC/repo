import { ref } from 'vue'

import { defineStore } from 'pinia'

export const useNavigationStore = defineStore('navigation', () => {
  /** Last successfully browsed Maven path ('' = repository list). Memory only. */
  const lastPath = ref('')
  return { lastPath }
})
