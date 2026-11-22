# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two audiences share one deployment:

- **Public consumers**: external JVM developers who land on a public repository to find an
  artifact's coordinates, copy a Maven/Gradle/SBT snippet into their build, or open a POM.
  They arrive from a README link or a pasted repository URL, and usually stay only a few
  seconds.
- **The owning team and its CI**: maintainers who publish to public and private repositories,
  look through private repositories after signing in, and manage access tokens.

## Product Purpose

haven is a self-hosted Maven V2 repository that runs entirely on Cloudflare Workers, with
artifacts in R2 and repositories and tokens in D1. The browser UI lets people look through
repositories the way a build tool sees them, copy the build configuration they need, and
(when signed in with sufficient permissions) manage access tokens. The UI works when a visitor
can go from a URL to a correct, copyable dependency or repository snippet without reading docs.

## Positioning

No JVM server to run. haven is a serverless Worker that streams uploads straight into R2,
serves reads through the edge cache, and regenerates `maven-metadata.xml` itself. Access is
a set of path-prefix-scoped tokens (`read` / `write` / `delete` per route prefix, plus
`token:read|write|admin` for the management API) rather than user accounts.

## Operating Context

- Clients are Maven, Gradle (Kotlin and Groovy DSL), and SBT. They authenticate with HTTP
  Basic `token name : token secret`, and only after a 401 challenge.
- The browser UI lives under hash routes: `/#/{repo}/{group as path}/{artifact}/{version}`.
  Bare paths are always Maven — opening a file path serves the file.
- Repositories are `public` (anyone can read, token needed to write) or `private` (token
  needed to read).
- A sign-in is a token name plus its secret. Nothing else identifies a user.

## Capabilities and Constraints

- Browse repositories and directories, toggle the display of checksum files
  (`.md5/.sha1/.sha256/.sha512`), sort by name or by newest first, and switch between a
  roomy list and a compact list.
- Repository-level snippets (repository declaration) and artifact-version-level snippets
  (dependency declaration) for Maven, Gradle Kotlin, Gradle Groovy, and SBT.
- Token management (list, create, edit routes/permissions/expiry, rotate the secret, revoke)
  through the existing `/api/tokens` API, gated by `token:read|write|admin`. A secret is shown
  once, at creation or rotation, and never again.
- Invariants that the UI must respect: 401s always carry `WWW-Authenticate`. Secret hashes
  never leave the server. Revocation takes effect after the auth cache TTL (up to 60s).
- Upload ceiling `MAX_UPLOAD_BYTES` (default 100 MiB). Uploads happen from build tools, not
  from the browser UI.
- Undecided: the site title, logo, and homepage link are per-deployment settings. No values
  have been supplied yet.

## Brand Commitments

- Product name: **haven**.
- The browser UI follows the Reposilite 3 interface the user provided as a reference, for both
  structure and look. In a visual-direction round the user chose the category standard played
  straight over an original world: grey ground, white pill rows, a white details card with
  purple-highlighted code, Open Sans, light and dark themes. Reposilite 3 sets the craft bar.
  haven differs only where correctness requires it (paste-correct snippets, honest auth states).

## Evidence on Hand

- No logo, site title, or homepage URL exists yet. Do not invent an organisation name or
  logo. Use "haven" plus configurable deployment values.
- `seed.example.sql` defines example repositories `releases`, `snapshots` (public), and
  `internal` (private). Demo artifacts used in screenshots are synthetic.

## Product Principles

1. The URL is the interface. Every view embeds its real Maven path in the hash route, and the
   UI surfaces the working repository URL in copyable form (repo form preview, snippets).
2. Copy-correct over pretty. Snippets must work when pasted (correct DSL syntax, `%` for Java
   artifacts in SBT, and a credentials block for private repositories).
3. Never leak more than the API does. The UI shows what the current identity may read and
   never hints at hidden repositories or secret material.
4. Fast in, fast out. A public consumer gets their snippet within one screen.
