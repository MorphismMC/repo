import { beforeEach, describe, expect, it } from 'vitest'
import { routeAllowed, type AccessRoute } from 'contracts'
import { authorize, readScope } from '@/app/tokens'
import { hashSecret, verifySecret } from '@/infra/password'
import { parseBasicAuth } from '@/middleware/auth'
import { env, resetStorage, seedToken, drainPending } from './helpers'

const basic = (s: string) => `Basic ${btoa(s)}`

const CI_ROUTES: AccessRoute[] = [
  { path: 'internal/', permissions: ['read'] },
  { path: 'internal/com/acme/', permissions: ['write', 'delete'] },
]

beforeEach(resetStorage)

describe('parseBasicAuth', () => {
  it('parses name:secret and keeps colons in the secret', () => {
    expect(parseBasicAuth(basic('ci:s3cret'))).toStrictEqual({ name: 'ci', secret: 's3cret' })
    expect(parseBasicAuth(basic('ci:p:a:s:s'))).toStrictEqual({ name: 'ci', secret: 'p:a:s:s' })
  })

  it('rejects malformed headers', () => {
    expect(parseBasicAuth(null)).toBeNull()
    expect(parseBasicAuth('Bearer abc')).toBeNull()
    expect(parseBasicAuth('Basic !!!notb64!!!')).toBeNull()
    expect(parseBasicAuth(basic('nocolon'))).toBeNull()
    expect(parseBasicAuth(basic(':nopass'))).toBeNull()
  })
})

describe('secret hashing', () => {
  it('roundtrips and honours stored iteration count', async () => {
    const stored = await hashSecret('s3cret', 1000)
    expect(stored.startsWith('pbkdf2-sha256$1000$')).toBeTruthy()
    await expect(verifySecret(stored, 's3cret')).resolves.toBeTruthy()
    await expect(verifySecret(stored, 'wrong')).resolves.toBeFalsy()
  })

  it('verifies hashes in the scripts/add-token.mjs format', async () => {
    // pbkdf2-sha256('s3cret', salt=0x30313233343536373839616263646566, 1000 iters)
    const stored =
      'pbkdf2-sha256$1000$MDEyMzQ1Njc4OWFiY2RlZg==$Pz0s4HPO+TyHnyTxIR8Lx+fEZojc3Lc26DQkf4ZOWCk='
    await expect(verifySecret(stored, 's3cret')).resolves.toBeTruthy()
    await expect(verifySecret(stored, 'wrong')).resolves.toBeFalsy()
  })

  it('rejects malformed stored hashes', async () => {
    await expect(verifySecret('garbage', 'x')).resolves.toBeFalsy()
    await expect(verifySecret('pbkdf2-sha256$abc$$$', 'x')).resolves.toBeFalsy()
  })
})

describe('routeAllowed', () => {
  it('grants when any matching route lists the permission', () => {
    expect(routeAllowed('internal/com/acme/a.jar', CI_ROUTES, 'read')).toBeTruthy()
    expect(routeAllowed('internal/com/acme/a.jar', CI_ROUTES, 'write')).toBeTruthy()
    expect(routeAllowed('internal/com/acme/a.jar', CI_ROUTES, 'delete')).toBeTruthy()
    // internal/other has read via internal/ but no write/delete route
    expect(routeAllowed('internal/other/a.jar', CI_ROUTES, 'read')).toBeTruthy()
    expect(routeAllowed('internal/other/a.jar', CI_ROUTES, 'write')).toBeFalsy()
    expect(routeAllowed('internal/other/a.jar', CI_ROUTES, 'delete')).toBeFalsy()
  })

  it('treats * as a full grant and adds boundary slashes', () => {
    expect(routeAllowed('anything', [{ path: '*', permissions: ['read'] }], 'read')).toBeTruthy()
    // 'internal' (no trailing slash) must not match 'internal2/'
    const routes: AccessRoute[] = [{ path: 'internal', permissions: ['write'] }]
    expect(routeAllowed('internal/x.jar', routes, 'write')).toBeTruthy()
    expect(routeAllowed('internal2/x.jar', routes, 'write')).toBeFalsy()
  })
})

describe('readScope', () => {
  const ACME_READ: AccessRoute[] = [{ path: 'internal/com/acme/', permissions: ['read'] }]

  it('is full at or beneath a granted prefix, partial above it, none elsewhere', () => {
    expect(readScope('internal/com/acme/', ACME_READ)).toBe('full')
    expect(readScope('internal/com/acme/deep/', ACME_READ)).toBe('full')
    expect(readScope('internal/com/', ACME_READ)).toBe('partial')
    expect(readScope('internal/', ACME_READ)).toBe('partial')
    expect(readScope('internal/com/other/', ACME_READ)).toBe('none')
    expect(readScope('releases/', ACME_READ)).toBe('none')
  })

  it('treats repo-wide and wildcard read routes as full', () => {
    const routes: AccessRoute[] = [
      { path: 'internal/', permissions: ['read'] },
      { path: '*', permissions: ['read'] },
    ]
    expect(readScope('internal/com/', routes)).toBe('full')
    expect(readScope('anything/deep/', routes)).toBe('full')
    expect(readScope('internal/', [{ path: 'internal', permissions: ['read'] }])).toBe('full')
  })

  it('ignores routes without the read permission', () => {
    const routes: AccessRoute[] = [{ path: 'internal/', permissions: ['write'] }]
    expect(readScope('internal/', routes)).toBe('none')
    expect(readScope('internal/', [{ path: 'internal/com/', permissions: ['delete'] }])).toBe(
      'none',
    )
  })
})

describe('authorize', () => {
  beforeEach(async () => {
    await seedToken({
      name: 'ci',
      secret: 'pw',
      permissions: ['token:admin'],
      routes: CI_ROUTES,
    })
  })

  it('returns the token for valid credentials', async () => {
    const token = await authorize(env, 'ci', 'pw')
    expect(token?.name).toBe('ci')
    expect(token?.permissions).toStrictEqual(['token:admin'])
    expect(token?.routes).toStrictEqual(CI_ROUTES)
  })

  it('rejects wrong secret and unknown name', async () => {
    await expect(authorize(env, 'ci', 'no')).resolves.toBeNull()
    await expect(authorize(env, 'ghost', 'pw')).resolves.toBeNull()
  })

  it('rejects expired temporal tokens and accepts live ones', async () => {
    await seedToken({
      name: 'old',
      secret: 'pw',
      type: 'temporal',
      expiresAt: 1, // long past
    })
    await seedToken({
      name: 'live',
      secret: 'pw',
      type: 'temporal',
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
    })
    await expect(authorize(env, 'old', 'pw')).resolves.toBeNull()
    expect((await authorize(env, 'live', 'pw'))?.name).toBe('live')
  })

  it('serves subsequent lookups from the credential cache', async () => {
    await authorize(env, 'ci', 'pw')
    await drainPending() // let the cache put land
    // Token deleted — the cache still answers within its TTL (documented
    // revocation lag), proving the D1 round-trip was skipped.
    await env.DB.exec("DELETE FROM access_tokens WHERE name = 'ci'")
    const token = await authorize(env, 'ci', 'pw')
    expect(token?.name).toBe('ci')
    // A different secret never hits that cache entry.
    await expect(authorize(env, 'ci', 'no')).resolves.toBeNull()
  })
})
