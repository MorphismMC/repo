import { applyD1Migrations, env } from 'cloudflare:test'
import { beforeAll } from 'vitest'

// Storage is isolated per test FILE — apply the real migrations once per file.
beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
})
