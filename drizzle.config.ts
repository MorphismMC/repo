import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'sqlite',
  schema: './apps/worker/src/infra/schema.ts',
  out: './migrations',
})
