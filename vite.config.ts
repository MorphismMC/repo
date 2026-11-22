import { cloudflare } from '@cloudflare/vite-plugin'
import vue from '@vitejs/plugin-vue'
import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import vueDevTools from 'vite-plugin-vue-devtools'

export default defineConfig({
  plugins: [UnoCSS('apps/client/uno.config.ts'), vue(), vueDevTools(), cloudflare()],
  // Client-only assets live inside the client package.
  publicDir: 'apps/client/public',
  // `@/` means "this package's src/" in every workspace package — paths are
  // resolved from each file's nearest tsconfig.json, so apps/client/src files
  // map to apps/client/src and apps/worker/src files to apps/worker/src.
  resolve: { tsconfigPaths: true },
})
