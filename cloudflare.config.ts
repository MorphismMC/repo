import { bindings, defineConfig, triggers } from 'cf/config'

// The worker project type-imports this file under `types: []` (the generated
// .cloudflare/types does `typeof import(...)` for Env inference), so node
// globals can't be imported — reach them through globalThis instead.
const proc = (
  globalThis as {
    process?: {
      env: Record<string, string | undefined>
      loadEnvFile?: (path: string) => void
    }
  }
).process

// D1_DATABASE_ID and other instance-local overrides live in .env (gitignored).
try {
  proc?.loadEnvFile?.('.env')
} catch {
  // .env is optional — missing file is fine.
}

export default defineConfig((ctx) => {
  // Deploys resolve the database by name — cf provisions it on first deploy,
  // so no id is committed (a pinned UUID fails any account that doesn't own
  // that exact database). Local dev still needs a concrete database_id as
  // its miniflare persistence key, shared with `cf d1 --local` — take it
  // from D1_DATABASE_ID and fail loudly rather than silently writing to a
  // name-keyed file that `pnpm db --local` cannot reach.
  const d1Id = proc?.env.D1_DATABASE_ID
  if (ctx.mode === 'development' && !d1Id)
    throw new Error(
      'D1_DATABASE_ID is not set — local dev persists D1 under this id, and ' +
        'falling back to the database name would split it from `cf d1 --local`. ' +
        'Set it in .env (see .env.example).',
    )

  return {
    worker: {
      name: 'haven',
      entrypoint: './apps/worker/src/index.ts',
      compatibilityDate: '2026-11-08',
      // Preview URLs mint a shareable <version>-haven.<subdomain>.workers.dev
      // link per deploy — private repositories should keep them off.
      previewUrls: false,
      // Static assets come from the Vite client build output. They match first
      // ("/" → index.html); every other request runs the Worker, which is always
      // Maven — the SPA lives entirely under hash routes ("/#/releases/...").
      assets: {
        notFoundHandling: 'none',
      },
      // Daily SNAPSHOT keep-N sweep. Always registered — keep-N is a runtime
      // setting now, and the handler exits when it resolves to <= 0.
      triggers: [triggers.scheduled({ schedule: '0 4 * * *' })],
      env: {
        ASSETS: bindings.assets(),
        ARTIFACTS: bindings.r2({ name: 'haven-maven-artifacts' }),
        DB: bindings.d1({
          name: 'haven-maven',
          ...(d1Id ? { id: d1Id } : {}),
        }),
        // Text vars seed the D1 settings — a stored setting wins, then the env
        // seed, then the code default (app/settings.getEffectiveSettings).
        // AUTH_CACHE_TTL_SECONDS stays binding-only: it sits on the auth hot
        // path, not in the admin panel.
        // Explicit <string> keeps InferEnv's Env type as `string` — a literal
        // would narrow the binding type and break test-time env overrides.
        MAX_UPLOAD_BYTES: bindings.text<string>('104857600'),
        AUTH_CACHE_TTL_SECONDS: bindings.text<string>('60'),
        SNAPSHOT_KEEP: bindings.text<string>('0'),
        SITE_TITLE: bindings.text<string>('Haven'),
        SITE_DESCRIPTION: bindings.text<string>(''),
        SITE_HOMEPAGE: bindings.text<string>(''),
        SITE_LOGO_URL: bindings.text<string>(''),
      },
      observability: {
        enabled: true,
      },
    },
  }
})
