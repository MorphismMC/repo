import { eq, getTableColumns, sql } from 'drizzle-orm'
import { routeAllowed, type AccessRoute, type AccessToken } from 'contracts'
import { cacheGetJson, cachePutJson } from '@/infra/cache'
import { hashHex } from '@/domain/checksum'
import { getDb } from '@/infra/db'
import { DUMMY_HASH, hashSecret, verifySecret } from '@/infra/password'
import { accessTokens } from '@/infra/schema'
import { track } from '@/infra/tasks'

/** Every column except the secret hash — the only shape that leaves this module. */
const { secretHash: _secretHash, ...PUBLIC_COLUMNS } = getTableColumns(accessTokens)

const isExpired = (token: AccessToken, now = Date.now()) =>
  token.expiresAt !== null && token.expiresAt * 1000 <= now

/**
 * How much of an R2 prefix a token's read routes cover: `full` when a route
 * grants the whole prefix, `partial` when read routes only reach beneath it
 * (deeper listings must be filtered), `none` when nothing is readable.
 */
export type ReadScope = 'full' | 'partial' | 'none'

export function readScope(prefix: string, routes: AccessRoute[]): ReadScope {
  const p = prefix.endsWith('/') ? prefix : `${prefix}/`
  if (routeAllowed(p, routes, 'read')) return 'full'
  const nested = routes.some((r) => {
    if (!r.permissions.includes('read')) return false
    const norm = r.path.endsWith('/') ? r.path : `${r.path}/`
    return norm.startsWith(p)
  })
  return nested ? 'partial' : 'none'
}

const AUTH_CACHE_BASE = 'https://auth-cache.internal/u/'
/** last_used_at writes are throttled — one D1 write per token per window. */
const TOUCH_INTERVAL_MS = 5 * 60_000

/**
 * Verify `name:secret` credentials and load the token, backed by a short-lived
 * Cache API entry keyed on a hash of the credentials. A cache hit skips both
 * the D1 round-trip and the PBKDF2 work; revocation lags by at most the TTL.
 */
export async function authorize(
  env: Env,
  name: string,
  secret: string,
): Promise<AccessToken | null> {
  const cacheKey = AUTH_CACHE_BASE + (await hashHex('sha256', `${name}:${secret}`))
  const cached = await cacheGetJson<AccessToken>(cacheKey)
  if (cached) return isExpired(cached) ? null : cached

  const row = await getDb(env.DB)
    .select()
    .from(accessTokens)
    .where(eq(accessTokens.name, name))
    .get()
  // Unknown names still pay for a PBKDF2 verify — no name-existence timing oracle.
  if (!(await verifySecret(row?.secretHash ?? DUMMY_HASH, secret)) || !row) return null

  // The cached object must never carry the secret hash.
  const { secretHash: _hash, ...token } = row
  if (isExpired(token)) return null

  // Throttled last-used touch — off the response path so auth stays fast.
  const now = Math.floor(Date.now() / 1000)
  if (token.lastUsedAt === null || (now - token.lastUsedAt) * 1000 > TOUCH_INTERVAL_MS) {
    track(
      getDb(env.DB)
        .update(accessTokens)
        .set({ lastUsedAt: now })
        .where(eq(accessTokens.name, name))
        .run()
        .catch(() => {}),
    )
    token.lastUsedAt = now
  }

  cachePutJson(cacheKey, token, Number(env.AUTH_CACHE_TTL_SECONDS ?? '60'))
  return token
}

// ---- Management API ----

type TokenRow = typeof accessTokens.$inferInsert
export type TokenCreate = Required<Pick<TokenRow, 'name'>> &
  Pick<TokenRow, 'description' | 'type' | 'permissions' | 'routes' | 'expiresAt'> & {
    /** Plaintext secret — hashed here, never stored. */
    secret: string
  }
export type TokenPatch = Partial<Omit<TokenCreate, 'name'>>

export function listTokens(env: Env): Promise<AccessToken[]> {
  return getDb(env.DB).select(PUBLIC_COLUMNS).from(accessTokens).orderBy(accessTokens.name).all()
}

export async function getTokenByName(env: Env, name: string): Promise<AccessToken | null> {
  const row = await getDb(env.DB)
    .select(PUBLIC_COLUMNS)
    .from(accessTokens)
    .where(eq(accessTokens.name, name))
    .get()
  return row ?? null
}

/** Null when the name is taken. */
export async function createToken(env: Env, input: TokenCreate): Promise<AccessToken | null> {
  const { secret, ...rest } = input
  const row = await getDb(env.DB)
    .insert(accessTokens)
    .values({ ...rest, secretHash: await hashSecret(secret) })
    .onConflictDoNothing()
    .returning(PUBLIC_COLUMNS)
    .get()
  return row ?? null
}

/** Undefined fields keep their stored value. Null when the token does not exist. */
export async function updateToken(
  env: Env,
  name: string,
  patch: TokenPatch,
): Promise<AccessToken | null> {
  const { secret, ...rest } = patch
  const row = await getDb(env.DB)
    .update(accessTokens)
    .set({
      ...rest,
      ...(secret === undefined ? {} : { secretHash: await hashSecret(secret) }),
      updatedAt: sql`unixepoch()`,
    })
    .where(eq(accessTokens.name, name))
    .returning(PUBLIC_COLUMNS)
    .get()
  return row ?? null
}

export async function deleteToken(env: Env, name: string): Promise<boolean> {
  const res = await getDb(env.DB).delete(accessTokens).where(eq(accessTokens.name, name)).run()
  return res.meta.changes > 0
}

/** Revoke every already-expired temporal token — returns the removed count. */
export async function purgeExpiredTokens(env: Env): Promise<number> {
  const res = await getDb(env.DB)
    .delete(accessTokens)
    .where(sql`${accessTokens.expiresAt} is not null and ${accessTokens.expiresAt} <= unixepoch()`)
    .run()
  return res.meta.changes
}
