# maven-repo

Serverless Maven V2 repository on Cloudflare Workers + R2 + D1. Streams artifacts
through the Worker into R2 (never buffers them), serves reads through the edge
cache, and regenerates `maven-metadata.xml` server-side.

URL layout: `https://<host>/{repo}/{groupAsPath}/{artifact}/{version}/{file}` —the R2 object key is the URL path verbatim, and ACL prefixes are key prefixes
(e.g. `internal/com/acme/`).

## Design notes

- **Repos** live in the D1 `repositories` table: `public` (open read, auth'd
  write) or `private` (auth required for both). Repo lookups are cached ~60s,
  including misses.
- **Auth** is HTTP Basic over D1 `access_tokens` (`pbkdf2-sha256` secret
  hashes) —`token name:token secret`. Two permission tiers: the
  `token:admin`/`repo:admin` permissions gate the `/api/tokens` and
  `/api/repositories` management APIs respectively, and route-level
  `read|write|delete` prefixes gate Maven keys (union semantics —any matching
  route grants). Verified tokens are cached by a credential hash for
  `AUTH_CACHE_TTL_SECONDS` (60s), so revocation lags by at most that TTL.
- **401s carry `WWW-Authenticate`** —Maven/Gradle never send credentials
  preemptively.
- **Cache**: immutable artifacts get `public, max-age=31536000, immutable`;
  `maven-metadata*` and `SNAPSHOT` paths get `public, s-maxage=60, max-age=0`.
  `cache.delete` on overwrite is best-effort (per-PoP only) —the short TTL is
  the real freshness guarantee.
- **`.md5` uploads** are verified against the target's stored digest:
  skipped (stored blind) only when the target has not arrived yet.
  `.sha1`/`.sha256`/`.sha512` are always stored blind — downloaders verify
  them anyway. Exception: `maven-metadata.xml.<algo>` sidecars are
  server-owned (the metadata resync regenerates them together with the XML),
  so client PUTs of them are accepted but discarded — a client's checksums
  describe its own metadata render, which never byte-matches the server's.
- **Metadata** is regenerated at both levels: `<g>/<a>/maven-metadata.xml`
  (version union of R2 dirs + client-supplied metadata) and
  `<g>/<a>/<v>-SNAPSHOT/maven-metadata.xml` (files actually in the dir, newest
  build only). Only artifact files laid out as `<g>/<a>/<v>/<a>-<v>鈥 trigger
it; checksums and signatures never do, and metadata that names a different
artifact (e.g. group-level plugin metadata) is left exactly as uploaded —
though its checksum sidecars are still discarded with the rest of
`maven-metadata.xml.<algo>`, and none are regenerated for it.
Writes are etag-conditional (`onlyIf`) with retry.
- **Limits**: PUT requires `Content-Length`; the size cap resolves from the
  `maxUploadBytes` setting, then `MAX_UPLOAD_BYTES`, then 100 MiB (also the
  Workers free-plan request ceiling). Extension
  allow-list covers jar/pom/xml/module/aar/war/ear/zip/tar/gz/klib/asc/md5/sha*.
- **DELETE** removes the R2 object (requires a `delete` route grant), evicts
  the edge cache entry, audits it, and rebuilds affected metadata —when the
  last artifact file of a version dir goes, the version is dropped from the
  artifact metadata (a SNAPSHOT dir also loses its own `maven-metadata.xml`).

## Setup

`cloudflare.config.ts` is fully self-contained. The R2 bucket binds **by
name** (`haven-maven-artifacts`) —a fresh `cf deploy` provisions it. The D1
database also deploys **by name** (`haven-maven`): cf provisions it on first
deploy, so no id is committed —a pinned UUID breaks deploys to any account
that doesn't own that exact database. Local dev instead binds the id from
`D1_DATABASE_ID` in `.env`: the id is the miniflare persistence key shared
with `cf d1 --local` (which only accepts UUIDs), so the config fails loudly
when it's unset rather than silently keying a different file. The `SITE_*`,
`MAX_UPLOAD_BYTES` and `SNAPSHOT_KEEP` text bindings are compile-time
defaults that seed the D1 `settings` row (stored setting > env binding >
code default) —tune them per instance from the admin settings panel, no
redeploy needed. `.env` survives for `D1_DATABASE_ID` —required by
`pnpm dev` as the local binding's persistence id, and a `pnpm db` lookup
shortcut (`cf d1 list` by name also works).

```sh
pnpm install
pnpm deploy            # builds + provisions the R2 bucket, binds/provisions the D1 database by name
pnpm db:migrate:remote # applies migrations —resolves the DB id (env or `cf d1 list`)

# optional demo seed —`pnpm db` wraps `cf d1` and resolves the literal `DB`
# to the database UUID automatically
pnpm db query DB --sql=@seed.example.sql

# local dev database (resolves the same way)
pnpm db:migrate:local

# create a token —prints an INSERT (flags use --route=.../--perm=... equals
# form); write it to a file and execute it —never paste it through a shell
# command line, the `$` separators in the hash get expanded and corrupt it
pnpm token:add ci s3cret --route=internal/:read,write,delete > ci.sql
pnpm db query DB --sql=@ci.sql
```

For Workers Builds CI set the **build command** to `pnpm build` and the
**deploy command** to `pnpm deploy:ci` —the deploy step uploads the
`.cloudflare/output/` Build Output via `cf deploy --prebuilt` (provisioning
on first run) inside remote migrations. `--prebuilt` matters: `cf`'s own
detect-and-build flow refuses to run at a workspace root, so the
Vite-produced Build Output is uploaded directly. The Worker resolves the
database **by name** —cf provisions it if missing; `D1_DATABASE_ID` in
`.env` supplies the local dev binding's id and steers `pnpm db`'s lookup.

## Develop

```sh
pnpm dev                # vite dev —SPA + worker together via @cloudflare/vite-plugin
pnpm exec cf dev        # same thing through the Cloudflare CLI
pnpm test:unit          # vitest unit + integration tests (mocked bindings)
pnpm type-check         # vue-tsc --build
pnpm deploy             # vite build 鈫?deploy:ci (remote migrations + prebuilt upload)
```

Binding types are generated to `.cloudflare/types/` during `pnpm dev` and
`pnpm build` —commit `index.d.ts` after changing `cloudflare.config.ts`
(committed so `type-check` works on a fresh clone).

## Token management API

`/api/*` is mounted before the Maven catch-all, so API paths never enter
artifact routing (unmatched ones get a JSON 404). The `GET` endpoints below
accept `token:read` or `token:admin`; the writes need `token:admin`:

| Endpoint                         | Result                                                    |
| -------------------------------- | --------------------------------------------------------- |
| `GET /api/tokens`                | list (secrets never returned; includes `lastUsedAt`)      |
| `GET /api/tokens/:name`          | one token                                                 |
| `POST /api/tokens`               | create —server-issued `secret` returned once              |
| `PUT /api/tokens/:name`          | partial update; `rotateSecret: true` re-issues the secret |
| `DELETE /api/tokens/:name`       | revoke (cache eviction lags 鈮?0s)                        |
| `POST /api/tokens/purge-expired` | bulk-revoke every already-expired token —`{deleted: n}`   |

Two endpoints are open to any valid token —no `token:admin` required:

| Endpoint              | Result                                                                                         |
| --------------------- | ---------------------------------------------------------------------------------------------- |
| `GET /api/me`         | the caller's own token row (`lastUsedAt`, routes, expiry —powers the header "My token" dialog) |
| `POST /api/me/rotate` | rotate the caller's own secret —`{鈥oken, secret}` returned once                              |

`DELETE /api/browse?path=<repo>/<path>` deletes a single file (with its
`.sha1`/`.asc`/—companions) or an entire directory prefix (a Maven
"un-release"). It requires a `delete` route grant covering the prefix —the
same grant the Maven `DELETE` pipeline enforces —and refuses the repository
root (repo deletion belongs to the admin API). Returns `{deleted: n}`.

`GET /api/repositories/:name/stats` 鈫?`{objects, bytes}` —full-prefix R2
listing scan, cached five minutes server-side. `repo:admin` only.

`GET /api/audit?limit=&before=` —newest-first audit feed
(`[{id,ts,actor,action,target,detail}]`, `before` is an exclusive id
cursor). Requires `token:read` or `token:admin`; never carries secrets.

`GET /api/openapi.json` —OpenAPI 3 document for every `/api` endpoint
(`token:admin`).

## SNAPSHOT retention

A daily cron (04:00 UTC, always registered) keeps the newest N timestamped
builds per `*-SNAPSHOT`
version directory —`app-1.0.0-YYYYMMDD.HHMMSS-BUILD.*` —deletes the older
builds (checksums included), then rebuilds the directory's
`maven-metadata.xml`. Untimestamped files and other repos are untouched;
each run is audited as `snapshot.retention` by actor `scheduled`. The keep-N
resolves at run time —the `snapshotKeep` setting > `SNAPSHOT_KEEP` env >
0 (off) —so it can be tuned from the admin panel without a redeploy.

Body shape: `{name, description, type, permissions, routes, expiresAt,
rotateSecret}` —`type` is `persistent|temporal` (temporal requires
`expiresAt`, epoch seconds or ISO-8601), `routes` is
`[{path, permissions}]` e.g. `[{"path": "internal/", "permissions": ["read","write"]}]` or `{"path": "*", "permissions": ["read"]}`.

Example —create a CI token scoped to `internal/`:

```sh
curl -u admin:adminSecret -X POST https://maven.example.com/api/tokens \
  -H 'Content-Type: application/json' \
  -d '{"name":"ci","type":"persistent",
       "routes":[{"path":"internal/","permissions":["read","write","delete"]}]}'
# 鈫?201 {"name":"ci", ..., "secret":"<generated>"}
```

## Repository management API

`/api/repositories` endpoints need Basic auth of a token holding `repo:admin`
(`GET /api/repositories` stays open —it lists the repos the caller can see):

| Endpoint                         | Result                                                                |
| -------------------------------- | --------------------------------------------------------------------- |
| `GET /api/repositories`          | visible repos —all of them for `repo:admin`                           |
| `POST /api/repositories`         | create —`{name, visibility}`; names are lowercase Maven path segments |
| `PUT /api/repositories/:name`    | set `{visibility}` —no rename (Maven coordinates are immutable)       |
| `DELETE /api/repositories/:name` | delete the repo **and every artifact under its `{name}/` R2 prefix**  |

```sh
curl -u admin:adminSecret -X POST https://maven.example.com/api/repositories \
  -H 'Content-Type: application/json' -d '{"name":"staging","visibility":"private"}'
# 鈫?201 {"name":"staging","visibility":"private","createdAt":鈥
```

## Maven client config

`~/.m2/settings.xml`:

```xml
<server>
  <id>haven-internal</id>
  <username>ci</username>
  <password>s3cret</password>
</server>
```

`pom.xml` / `deploy` target:

```xml
<distributionManagement>
  <repository>
    <id>haven-internal</id>
    <url>https://maven.example.com/internal</url>
  </repository>
  <snapshotRepository>
    <id>haven-internal</id>
    <url>https://maven.example.com/snapshots</url>
  </snapshotRepository>
</distributionManagement>
```

## Cloudflare dashboard (manual)

- **Workers Builds (git integration)**: set **Build command** to `pnpm build`
  and **Deploy command** to `pnpm deploy:ci` —the build produces
  `.cloudflare/output/`, the deploy uploads it via `cf deploy --prebuilt`
  (provisioning on first run) inside remote migrations. Per-instance
  branding and limits
  are edited in the settings panel after deploy —nothing instance-specific
  is needed as a build variable.
  Configuration lives in `cloudflare.config.ts` (Wrangler config files are
  ignored).
- **R2 bucket stays private** —all access goes through this Worker.
- Rate-limit `PUT` requests per IP (e.g. 100/min) and 401s per IP.
- Do **not** enable Bot Fight Mode —Maven/Gradle/CI get challenged and fail.
  Use WAF custom rules instead.
