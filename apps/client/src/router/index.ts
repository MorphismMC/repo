import { createRouter, createWebHashHistory } from 'vue-router'

import BrowserView from '@/pages/BrowserView.vue'

// Hash routing keeps bare paths exclusively Maven — the server never needs to
// distinguish a page load from an artifact request.
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [{ path: '/:pathMatch(.*)*', name: 'browse', component: BrowserView }],
  scrollBehavior(_to, _from, savedPosition) {
    return savedPosition ?? { top: 0 }
  },
})
