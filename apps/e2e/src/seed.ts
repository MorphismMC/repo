import { pbkdf2Sync, randomBytes } from 'node:crypto'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

if (existsSync('.env')) process.loadEnvFile()

export const PORT = process.env.CI ? 4173 : 5173
export const BASE = `http://localhost:${PORT}`
export const SITE_TITLE = process.env.SITE_TITLE || 'haven'

export const ADMIN = { name: 'e2e-admin', secret: 'e2e-admin-secret-0123456789' }
/** Read-only on releases/ — exercises scoped routes. */
export const CI = { name: 'e2e-ci', secret: 'e2e-ci-secret-0123456789' }

export const ARTIFACT_DIR = '/releases/com/example/app/1.0'
export const ARTIFACT_JAR = `${ARTIFACT_DIR}/app-1.0.jar`
export const ARTIFACT_POM = `${ARTIFACT_DIR}/app-1.0.pom`
export const PRIVATE_JAR = '/internal/com/example/secret/0.1/secret-0.1.jar'

const basic = (t: { name: string; secret: string }) =>
  `Basic ${Buffer.from(`${t.name}:${t.secret}`).toString('base64')}`

/**
 * Let webfonts finish swapping and dialogs/rows finish their entrance
 * transitions before asserting or clicking — Playwright's stability check
 * fails on bounding-box jitter otherwise (Firefox headed runs hit this).
 */
export async function settle(page: {
  evaluate: (fn: () => Promise<unknown>) => Promise<unknown>
  waitForTimeout: (ms: number) => Promise<void>
}): Promise<void> {
  await page.evaluate(() => document.fonts.ready.then(() => {}))
  await page.waitForTimeout(300)
}

const D1_DIR = '.cloudflare/state/v3/d1/miniflare-D1DatabaseObject'

/** Same stored format as scripts/add-token.mjs. */
function hashSecret(secret: string): string {
  const iterations = 100_000
  const salt = randomBytes(16)
  const hash = pbkdf2Sync(secret, salt, iterations, 32, 'sha256')
  return `pbkdf2-sha256$${iterations}$${salt.toString('base64')}$${hash.toString('base64')}`
}

/**
 * Writes the two e2e tokens straight into the local dev D1 (miniflare keeps it
 * as plain SQLite). Seeds every candidate file that holds the schema — stale
 * database files can sit next to the live one and seeding them is harmless.
 * Returns the number of databases seeded.
 */
export function seedTokens(): number {
  if (!existsSync(D1_DIR)) return 0
  let seeded = 0
  const insert = `INSERT OR REPLACE INTO access_tokens
    (name, description, type, secret_hash, permissions, routes, expires_at)
    VALUES (@name, NULL, 'persistent', @hash, @perms, @routes, NULL)`
  for (const file of readdirSync(D1_DIR).filter((f) => f.endsWith('.sqlite'))) {
    const db = new DatabaseSync(join(D1_DIR, file))
    try {
      db.exec('PRAGMA busy_timeout = 5000')
      const tables = new Set(
        (
          db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as {
            name: string
          }[]
        ).map((t) => t.name),
      )
      if (!tables.has('access_tokens') || !tables.has('repositories')) continue
      const stmt = db.prepare(insert)
      stmt.run({
        name: ADMIN.name,
        hash: hashSecret(ADMIN.secret),
        perms: JSON.stringify(['token:admin', 'token:read', 'repo:admin']),
        routes: JSON.stringify([{ path: '*', permissions: ['read', 'write', 'delete'] }]),
      })
      stmt.run({
        name: CI.name,
        hash: hashSecret(CI.secret),
        perms: '[]',
        routes: JSON.stringify([{ path: 'releases/', permissions: ['read'] }]),
      })
      seeded++
    } finally {
      db.close()
    }
  }
  return seeded
}

/** Repositories via the management API and artifacts via real Maven PUTs. */
export async function seedRemote(): Promise<void> {
  const auth = basic(ADMIN)
  for (const [name, visibility] of [
    ['releases', 'public'],
    ['snapshots', 'public'],
    ['internal', 'private'],
  ] as const) {
    const res = await fetch(`${BASE}/api/repositories`, {
      method: 'POST',
      headers: { authorization: auth, 'content-type': 'application/json' },
      body: JSON.stringify({ name, visibility }),
    })
    if (!res.ok && res.status !== 409) {
      throw new Error(`seed repo ${name}: ${res.status} ${await res.text()}`)
    }
  }
  const pom = `<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>com.example</groupId>
  <artifactId>app</artifactId>
  <version>1.0</version>
</project>`
  const uploads: [string, string][] = [
    [ARTIFACT_JAR, 'e2e-jar-bytes'],
    [ARTIFACT_POM, pom],
    [PRIVATE_JAR, 'e2e-secret-jar'],
  ]
  for (const [path, body] of uploads) {
    const res = await fetch(`${BASE}${path}`, {
      method: 'PUT',
      headers: { authorization: auth, 'content-length': String(body.length) },
      body,
    })
    if (!res.ok) throw new Error(`PUT ${path}: ${res.status} ${await res.text()}`)
  }
}
