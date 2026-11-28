# haven

A Maven repository on Cloudflare Workers: Hono worker (D1 for repos/tokens, R2 for
artifacts) plus a Vue SPA for browsers. See `docs/MAVEN-REPO.md` for operator docs.

## Commands

- `pnpm dev` — applies pending local D1 migrations (`scripts/migrate.mjs`,
  fail-soft), then vite dev (SPA + worker via @cloudflare/vite-plugin)
- `pnpm type-check` — vue-tsc project build (non-mutating)
- `pnpm lint` — oxlint + oxfmt `--check`, non-mutating. Oxlint config is
  nested: root `.oxlintrc.jsonc` is the shared baseline; `apps/*/` and
  `scripts/` carry their own `.oxlintrc.jsonc` that `extends` it with
  package-specific env/plugins (env is NOT inherited through extends —
  declare it per config)
- `pnpm lint:fix` — oxlint `--fix` + oxfmt write
- `pnpm test:unit` — `vitest run` (client/jsdom project + worker/workerd project)
- `pnpm test:watch` — watch mode
- `pnpm test:e2e` — playwright
- `pnpm build` — type-check + vite build
- `pnpm deploy` — `vite build` → `deploy:ci` (remote migrations →
  `cf deploy --prebuilt` → remote migrations again); the second pass covers
  a freshly provisioned DB, steady-state deploys migrate before new code
  lands. `--prebuilt` is required: `cf`'s detect-and-build path refuses to
  run at a workspace root, so deploys must upload the Build Output that
  `vite build` writes to `.cloudflare/output/`. CI splits the phases:
  build command `pnpm build`, deploy command `pnpm deploy:ci`
- `pnpm db:generate` / `pnpm db:migrate:local|remote` — drizzle-kit migrations
- `pnpm db <cf-d1-args> DB [flags]` — `cf d1` wrapper; resolves `DB` to the
  database UUID (`D1_DATABASE_ID` env, else `cf d1 list` by name) and expands
  `@path` args to file contents (`--sql=@file` survives any shell quoting)
  (`cf d1 migrations apply` takes the database ID — set it in the script)
- `pnpm token:add` — `scripts/add-token.mjs`
- `pnpm exec hono routes apps/worker/src/index.ts` — inspect the route table (@hono/cli)

Config lives in `cloudflare.config.ts` (cf CLI + @cloudflare/vite-plugin v2 —
Wrangler files are ignored). Binding types auto-generate to
`.cloudflare/types/index.d.ts` during `pnpm dev`/`pnpm build`; commit it after
config changes (it's git-tracked so `type-check` works pre-build). Local state
(D1/R2 persistence) lives in `.cloudflare/state/`.

## Architecture

Request pipeline (`apps/worker/src/index.ts`):

1. `logger` → `requestId` → `secureHeaders` → `authenticate` (global)
2. `app.route('/api', api)` — `route/api.ts` mounts the `tokens`, `browse`,
   `repos` and `settings` routers (`OpenAPIHono`, zod-validated, one merged
   `/api/openapi.json`) and ends in a JSON 404 for unmatched API paths.
   Routers are built with `createApi()` and answer errors via `fail(c, status)`
   (`route/openapi.ts`) so the `{errors: [...]}` shape and 401 challenge stay
   uniform.
3. `app.route('/', maven)` — `GET/PUT/DELETE /:repo/*`. The SPA uses hash
   routing (`/#/{maven-path}`), so bare paths are always Maven; `/` and the
   asset files are served by the `ASSETS` binding before the Worker runs.

The default export is `{fetch, scheduled}` — `scheduled` runs the daily
SNAPSHOT keep-N cleanup (`src/app/retention.ts`), a no-op unless the resolved
keep-N > 0. Management writes insert `audit_events` rows via
`src/app/audit.ts` — never put secrets/hashes in audit detail.

Maven pipeline (`apps/worker/src/route/`): `repoPath` → `resolveRepo` →
`routePerm` → handler. Layers: `route/` (HTTP — validation, authz, response
shaping; no bindings or `infra/`) → `app/` (repos, tokens, settings, audit,
artifacts, browse, retention services — storage orchestration) → `domain/`
(metadata, paths, checksum, maven-xml, snapshot — Maven semantics) →
`infra/` (D1 via drizzle, R2, Cache API, hashing, `tasks.ts` background
work). Deletes and uploads from
either surface go through `app/artifacts.ts` (R2 put/delete + cache eviction

- audit + metadata resync); metadata upkeep lives in `domain/metadata.ts`
  (`syncAfterUpload` / `syncAfterFileDelete` / `syncAfterDirDelete`) — it owns
  `maven-metadata.xml` and its checksum sidecars, so PUTs of
  `maven-metadata.xml.<algo>` are accepted but discarded (a client's checksums
  never match the server render). `/api` JSON shapes are defined once in
  `packages/contracts/src/api.ts` (the `contracts` workspace package) and
  used by both the app layer and the SPA.

Each workspace package aliases `@/` to its own `src/` via the `paths` in its
package-local `tsconfig.json` — the same alias name, per-package targets.
Vite and vitest resolve it via `resolve.tsconfigPaths` (nearest-tsconfig
semantics, so it works per environment); the workerd test pool needs an
explicit `resolve.alias` in `vitest.config.ts`; esbuild-based tools
(@hono/cli, drizzle-kit) pick the paths up from the nearest tsconfig the
same way. Use `@/` for cross-directory imports inside `apps/*/src`; keep
same-directory `./` imports and keep `packages/contracts` on relative
imports (a `@/` there would resolve to the _consumer's_ src).

Runtime settings live in the D1 `settings` table (`src/app/settings.ts`, every
field code-defaulted). Resolution is three-layered
(`getEffectiveSettings`): stored setting > env-var seed > code default — the
`SITE_*`/`MAX_UPLOAD_BYTES`/`SNAPSHOT_KEEP` bindings (literals in
`cloudflare.config.ts`) seed first-deploy values that the admin panel can
then override without a redeploy.
`title`/`description`/`homepage`/`logoUrl` feed `/api/site`; `maxUploadBytes`
caps PUT size; `snapshotKeep` drives `app/retention.ts` (the cron trigger is
always registered — keep-N is runtime data, unavailable at deploy time);
`allowOverwrite: false` rejects redeploys of existing non-SNAPSHOT artifact
paths with 409 (sidecars always land, check-then-put is best-effort);
`generateChecksums` tees artifact uploads through `checksumTee`
(`src/domain/checksum.ts` — a `FixedLengthStream` fork, since plain `pipeThrough`
loses the length R2 `put` requires) and writes the four checksum companions
in `waitUntil`. `AUTH_CACHE_TTL_SECONDS` stays binding-only — it sits on the
auth hot path. The Settings admin panel (`?tab=settings`) is gated on
`token:admin`; the API reads also allow `token:read`.

### Invariants — do not break these

- **Authentication never rejects.** `authenticate` always sets `identity`:
  `{kind:'anonymous'}` for absent/invalid credentials, `{kind:'token'}` otherwise.
  Authorization (`routePerm`/`tokenPerm`) decides what each kind may do.
- **Repository resolution is a stage, not a rejection.** `resolveRepo` stores
  `Repository | null`; the authorization stage returns the 404.
- **Anti-probing on writes.** `routePerm('write'|'delete')` checks identity and
  route grants BEFORE the missing-repo 404 — callers that would fail anyway must
  not learn which repos exist.
- **`WWW-Authenticate` on every 401** — Maven/Gradle only send credentials after
  the challenge. `/api` errors are JSON `{errors: [...]}` (401 keeps the header);
  Maven routes stay plain text.
- **No secret hashes in responses or the auth cache** (`authorize` strips
  `secretHash` before caching; unknown names still do a dummy PBKDF2 verify).
- **Artifacts stream to R2** — never buffer uploads.
- Metadata writes use R2 `onlyIf` etag conditions; edge-cache entries are
  private-safe (`private, no-cache`) for private repos.

## Client

`apps/client/src/` — Vue 3 SPA: `api/` (`client.ts` transport, `index.ts` the typed
`api` object — the only place that spells `/api` URLs), `stores/` Pinia global
state, `composables/panel.ts` (`usePanelData` / `useAction` for admin panels),
`lib/` pure helpers (unit-tested; `storage.ts` for never-throwing
local/sessionStorage), `components/`, `pages/`. Admin panels and forms compose
the shared shells — `AdminPanel`, `ActionMenu`, `FormDialog`, `FormField`,
`ConfirmDialog` — rather than repeating card/menu/field markup. Interactive
primitives (dialog, tabs, switch, checkbox, radio, toast, tooltip) come from
headless reka-ui — `AppDialog` wraps DialogRoot/Portal/Overlay/Content, so
review scripts select `[role="dialog"]` not `<dialog>`. Every API call goes
through `api/client.ts`, which sends `credentials: 'omit'` — otherwise the
browser's native Basic-auth dialog pops on the API's 401 challenge. Snippet
correctness (Maven/Gradle/SBT text) lives in `lib/snippets.ts` with exact-string
tests.

Styling is hybrid: scoped `<style>` blocks own complex selectors (Reka
`[data-state]`, pseudo-elements, media queries, keyframes) and UnoCSS utilities
cover plain layout/spacing/token values. Utilities must resolve to theme entries
in `apps/client/uno.config.ts` (`text-row`, `rounded-pill`, `bg-surface`,
`hover:shadow-card`,
`max-w-page`…) — every utility resolves to a `var(--*)` so both themes work with
no `dark:` variant. Theme-dependent values (colors, shadows, scrims) are
authored as vars in `styles/tokens.css` and referenced from the theme;
theme-invariant tokens (radii, text sizes, tracking) stay literals in the theme
— Wind4 publishes them as vars itself, and wrapping them in `var()` would
self-reference. Shared multi-utility patterns live as `shortcuts` in
`apps/client/uno.config.ts` (`pill-button`, `btn-primary`, `btn-ghost`,
`field-input`,
`menu-item`…) rather than duplicating class lists across
components. Scoped CSS consumes tokens via `var(--*)` directly — colors/shadows
from `styles/tokens.css`, sizes via `--text-size-*` (always defined; Wind4's
own `--text-*-fontSize` vars are tree-shaken by usage), radii via the
Wind4-published `--radius-*`. Never use arbitrary values (`text-[15px]`) for
design-controlled sizes;
there is no Tailwind preflight, so `border-*` utilities need explicit
`border-solid` and element defaults come from `styles/base.css` alone.
All user-facing UI text goes through vue-i18n (`apps/client/src/i18n/`): `en` +
`zh-CN` messages under `i18n/locales/`, `detectLocale()` reads localStorage then
walks `navigator.languages` (exact match, then primary subtag), `setLocale()`
persists + syncs `<html lang>`. The header switcher is a Reka DropdownMenu of
`SUPPORTED_LOCALES` labelled by `LOCALE_NAMES` (native names) — adding a
language is data-only: extend both + add `locales/<code>.ts`. Components use
`useI18n().t()` for visible text AND aria-label/placeholder/title; stores and
non-component code use `i18n.global.t()`. Dynamic values (paths, token names,
coordinates) are `{named}` params — never concatenated; code identifiers
(permission names, route perms as data, Maven/Gradle/SBT snippet content) stay
untranslated. zh-CN must `satisfies typeof en` — key parity is type-checked.
`scripts/review/i18n-check.mjs` smoke-tests detection/menu; review
scripts pin `locale: 'en-US'`.

`scripts/review/` holds the committed Playwright review suite (`capture`,
`verify`, `layout-check`, `i18n-check`, `zh-capture`,
`analyze`) — plain node scripts, no impeccable runtime. `capture.mjs` grabs
screenshots against `pnpm dev` on :5199 with seeded demo data and writes them
to the ignored `.impeccable/review/` dir. `pnpm token:add <name> [secret] [flags]`
— omit the secret for a random one printed to stderr (`--secret=<v>` also works);
unknown flags are rejected.

## Tests

Three layers, by what they can observe:

- **vitest workerd** (`vitest.config.ts` → `projects.worker`,
  `apps/worker/src/__tests__/`): server semantics — auth/scope filtering, upload
  validation, metadata regeneration, edge-cache behavior. Runs against real
  D1 (migrations applied in `__tests__/setup.ts`), real R2, real
  `caches.default`. Storage is isolated per test FILE —
  `helpers.ts#resetStorage` clears D1+R2 in `beforeEach`; the Cache API
  persists per file, so tests that mutate state drain background work via
  `drainPending` (`infra/tasks.ts` — background tasks use the ambient
  `cloudflare:workers` `waitUntil`, which `waitOnExecutionContext` cannot
  observe under the current vitest plugin). Give each test its own credential names: the auth
  cache is keyed on the credential hash, so reusing `ci`/`admin` across tests
  can serve a stale cached token (old routes, skipped D1 touches, old secrets
  that stay valid for up to the TTL after rotation).
- **vitest jsdom** (`projects.client`, `apps/client/src/lib/`): pure client logic
  only — `snippets`, `format`, `details`, `entries`. No component mounting:
  rendered output is verified by e2e, so UI tests here would duplicate it
  (the old `__tests__/App.spec.ts` smoke test was removed for exactly that).
- **Playwright e2e** (`apps/e2e/`): thin smoke over the real pipeline — SPA
  rendering, sign-in flow, anonymous vs. authed visibility, Maven wire
  behavior for bare paths. `pnpm test:e2e` runs against `pnpm preview` on CI;
  locally point it at `pnpm dev`.

Pick the layer by what the test needs to observe: storage/cache semantics →
workerd vitest, pure functions → jsdom vitest, rendered UI or full-request
behavior → e2e. Do not hand-roll D1/R2/cache fakes — that was the old
`__tests__/fakes.ts` approach and it drifted from real semantics.
