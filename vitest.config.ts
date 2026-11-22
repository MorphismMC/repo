import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { defineConfig, configDefaults } from 'vitest/config'

export default defineConfig({
  // `@/` resolves via each file's nearest tsconfig.json paths — the same
  // alias name maps to each package's own src/.
  resolve: { tsconfigPaths: true },
  test: {
    exclude: [...configDefaults.exclude, 'apps/e2e/**'],
    projects: [
      {
        plugins: [vue()],
        test: {
          name: 'client',
          environment: 'jsdom',
          include: ['apps/client/src/**/*.spec.ts'],
        },
      },
      {
        // The workerd pool resolves modules through its own pipeline, which
        // does not honor `resolve.tsconfigPaths` — spell the alias out.
        resolve: { alias: { '@': fileURLToPath(new URL('apps/worker/src', import.meta.url)) } },
        plugins: [
          cloudflareTest(async () => ({
            config: true,
            miniflare: {
              // Read in Node and handed to workerd as a plain binding —
              // the plugin does not auto-inject TEST_MIGRATIONS.
              bindings: { TEST_MIGRATIONS: await readD1Migrations('./migrations') },
            },
          })),
        ],
        test: {
          name: 'worker',
          include: ['apps/worker/src/**/*.test.ts'],
          setupFiles: ['./apps/worker/src/__tests__/setup.ts'],
        },
      },
    ],
  },
})
