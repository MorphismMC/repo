import { seedRemote, seedTokens } from './seed.js'

export default async function globalSetup(): Promise<void> {
  const seeded = seedTokens()
  if (!seeded) {
    throw new Error(
      'No local D1 with the schema found — run `pnpm dev` once so .cloudflare/state exists, then `pnpm db:migrate:local`',
    )
  }
  await seedRemote()
}
