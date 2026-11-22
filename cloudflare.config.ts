import { bindings, defineConfig, triggers } from 'cf/config'

export default defineConfig({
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
      // database_id is the identity: vite-plugin v2 requires it for local
      // bindings, and it's the persistence key shared with `cf d1 --local`
      // (whose positional arg only accepts UUIDs). The name documents which
      // database the id resolves to and lets cf provision it if missing.
      DB: bindings.d1({ name: 'haven-maven', id: '8a668843-466b-4e4f-931b-43cce8f568bf' }),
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
})
