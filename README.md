<p align="center">
  <img src="docs/logo.svg" alt="haven" width="390">
</p>

<h3 align="center">A self-hosted Maven V2 repository on Cloudflare Workers</h3>

<p align="center">
  Artifacts stream into R2, repositories and access tokens live in D1,<br>
  and a Vue 3 SPA lets people browse, copy build snippets, and manage tokens.
</p>

<p align="center">
  <a href="https://developers.cloudflare.com/workers/"><img src="https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white" alt="Cloudflare Workers"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MPL--2.0-blue" alt="MPL-2.0 license"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A526-5FA04E?logo=node.js&logoColor=white" alt="Node ≥ 26">
  <img src="https://img.shields.io/badge/pnpm-12-F69220?logo=pnpm&logoColor=white" alt="pnpm 12">
</p>

<p align="center">
  <a href="docs/MAVEN-REPO.md">Operator guide</a> ·
  <a href="docs/DATABASE_SCHEMA.md">Data model</a> ·
  <a href="docs/MAVEN-REPO.md#maven-client-config">Maven client config</a>
</p>

## Features

- **Maven V2 wire protocol** — `GET`/`PUT`/`DELETE` on
  `/{repo}/{group}/{artifact}/{version}/{file}`; works with Maven, Gradle,
  and SBT out of the box
- **Streaming uploads** — artifacts pipe through the Worker straight into R2,
  never buffered; optional server-side checksum sidecar generation
- **Server-side metadata** — `maven-metadata.xml` is rebuilt on every upload
  and delete, at both the artifact and SNAPSHOT level
- **Path-scoped tokens** — Basic-auth tokens with `read`/`write`/`delete`
  grants per key prefix (e.g. `internal/`), plus `token:admin`/`repo:admin`
  for the management API
- **Edge-cached reads** — immutable artifacts cached for a year; metadata and
  SNAPSHOTs revalidate within 60s
- **Browser UI** — browse repositories the way a build tool sees them, copy
  paste-correct snippets, manage tokens, repos, and settings; light/dark
  themes, English + 中文
- **SNAPSHOT retention** — daily cron keeps the newest N timestamped builds
  per SNAPSHOT version (configurable, off by default)
- **Audit trail** — management writes recorded in D1; secrets never logged

## Quick start

Requires Node 26+, pnpm, and an authenticated `cf` CLI (`pnpm exec cf login`).

```sh
pnpm install

# First deploy provisions the R2 bucket and the `haven-maven` D1 database,
# then runs migrations around the `cf deploy --prebuilt` upload.
pnpm deploy

# Seed example repos (releases/snapshots public, internal private), then mint
# an admin token — the random secret is printed to stderr; apply it via file,
# never inline — the hash's `$` separators would hit the shell.
pnpm db query DB --sql "$(cat seed.example.sql)"
pnpm token:add admin --perm=token:admin --perm=repo:admin --route='*:read,write,delete' > admin.sql
pnpm db query DB --sql "$(cat admin.sql)"
```

`cf` prints the provisioned database id on first deploy — put it into
`bindings.d1({ id })` in `cloudflare.config.ts` so future deploys pin it.
Then point a build tool at `https://<your-worker>/{repo}` — see
[Maven client config](docs/MAVEN-REPO.md#maven-client-config). For local dev,
`pnpm dev` runs the worker and SPA together; local D1/R2 state lives in
`.cloudflare/state/`.

## Layout

| Path                  | Package     | Contents                                                       |
| --------------------- | ----------- | -------------------------------------------------------------- |
| `apps/client/`        | `client`    | Vue 3 SPA (vue-router, pinia, reka-ui, UnoCSS) — static assets |
| `apps/worker/`        | `worker`    | Hono Worker — Maven V2 artifact repository backed by R2 + D1   |
| `packages/contracts/` | `contracts` | Wire shapes shared by the worker and the SPA                   |
| `apps/e2e/`           | `e2e`       | Playwright end-to-end tests                                    |

Each package's source lives in its own `src/`; e2e specs in `apps/e2e/src/`.

## Commands

| Command                             | Purpose                                                                |
| ----------------------------------- | ---------------------------------------------------------------------- |
| `pnpm dev`                          | Worker + SPA together via `@cloudflare/vite-plugin`                    |
| `pnpm build`                        | type-check + production build                                          |
| `pnpm deploy`                       | `vite build`, then `deploy:ci` (`cf deploy --prebuilt` + migrations)   |
| `pnpm test:unit`                    | Vitest — client/jsdom + worker/workerd projects                        |
| `pnpm test:e2e`                     | Playwright — first run needs `npx playwright install` and `pnpm build` |
| `pnpm lint` / `pnpm lint:fix`       | oxlint + oxfmt check / autofix                                         |
| `pnpm type-check`                   | vue-tsc project build                                                  |
| `pnpm db <args> DB`                 | `cf d1` wrapper — resolves `DB` to the database UUID                   |
| `pnpm db:generate`                  | drizzle-kit migration generation                                       |
| `pnpm db:migrate:local` / `:remote` | apply D1 migrations                                                    |
| `pnpm token:add`                    | print an `INSERT` for a new access token                               |

## Deploy

`pnpm deploy` runs `vite build` then `deploy:ci` (remote migrations around
`cf deploy --prebuilt`), uploading the Build Output that the Cloudflare Vite
plugin writes to `.cloudflare/output/` — `--prebuilt` is required because
`cf`'s own detect-and-build path refuses to run at a pnpm workspace root. The
Worker is configured by `cloudflare.config.ts` (Cloudflare Vite plugin v2 +
`cf` CLI — Wrangler files are ignored). For Workers Builds CI use build
command `pnpm build` and deploy command `pnpm deploy:ci`.

Static assets (including `/` → `index.html`) are served by the `ASSETS`
binding before the Worker runs; every other bare path is Maven. The SPA lives
entirely under hash routes (`/#/releases/com/acme/…`), so the browser URL
always mirrors the Maven path.

## Worker binding types

Bindings declared in `cloudflare.config.ts` are type-inferred into the global
`Env` interface (generated to `.cloudflare/types/` during dev and builds — no
separate typegen step). Pass `Env` as a generic when instantiating Hono:

```ts
const app = new Hono<{ Bindings: Env }>()
```

## Recommended IDE setup

[VS Code](https://code.visualstudio.com/) + [Vue (Official)](https://marketplace.visualstudio.com/items?itemName=Vue.volar).

## License

[MPL-2.0](LICENSE)
