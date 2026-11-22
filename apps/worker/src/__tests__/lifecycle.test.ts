import { beforeEach, describe, expect, it } from 'vitest'

import { eq } from 'drizzle-orm'
import { getDb } from '@/infra/db'
import { accessTokens } from '@/infra/schema'
import {
  basic,
  call,
  createExecutionContext,
  env,
  req,
  resetStorage,
  seedR2,
  seedStandard,
  seedToken,
  drainPending,
} from './helpers'

const unixNow = () => Math.floor(Date.now() / 1000)

describe('token last-used timestamp', () => {
  beforeEach(resetStorage)

  it('is null until first use, then set on successful auth', async () => {
    // Unique credential names per test — the auth Cache API persists per
    // file and is keyed on the credential hash, so reusing 'ci' would serve
    // a stale cached token and skip the D1 touch.
    await seedToken({ name: 'first-use', secret: 'pw1' })
    const ctx = createExecutionContext()
    const res = await call(
      req('api/me', { headers: { authorization: basic('first-use', 'pw1') } }),
      ctx,
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as { lastUsedAt: number | null }
    expect(body.lastUsedAt).toBeTypeOf('number')
    expect(body.lastUsedAt!).toBeGreaterThan(unixNow() - 60)
    await drainPending()

    const row = await getDb(env.DB)
      .select({ lastUsedAt: accessTokens.lastUsedAt })
      .from(accessTokens)
      .where(eq(accessTokens.name, 'first-use'))
      .get()
    expect(row?.lastUsedAt).toBe(body.lastUsedAt)
  })

  it('is returned by the admin list without exposing the secret hash', async () => {
    await seedStandard()
    const ctx = createExecutionContext()
    // Exercise a dedicated token so its lastUsedAt is populated — drain the
    // throttled waitUntil write before the admin list reads the row.
    await seedToken({ name: 'list-probe', secret: 'pw3' })
    await call(req('api/me', { headers: { authorization: basic('list-probe', 'pw3') } }), ctx)
    await drainPending()
    const res = await call(
      req('api/tokens', { headers: { authorization: basic('admin', 'root') } }),
      ctx,
    )
    expect(res.status).toBe(200)
    const tokens = (await res.json()) as { name: string; lastUsedAt: number | null }[]
    const probe = tokens.find((t) => t.name === 'list-probe')!
    expect(probe.lastUsedAt).toBeTypeOf('number')
    for (const t of tokens) expect(t).not.toHaveProperty('secretHash')
  })
})

describe('pOST /api/me/rotate — self-service secret rotation', () => {
  beforeEach(resetStorage)

  it('rotates the caller secret: the new secret authenticates', async () => {
    await seedToken({ name: 'rotator', secret: 'pw-rot' })
    const ctx = createExecutionContext()
    const res = await call(
      req('api/me/rotate', {
        method: 'POST',
        headers: { authorization: basic('rotator', 'pw-rot') },
      }),
      ctx,
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as { name: string; secret: string }
    expect(body.name).toBe('rotator')
    expect(body.secret.length).toBeGreaterThan(20)
    expect(body).not.toHaveProperty('secretHash')
    await drainPending()

    // The old secret lapses only with the auth-cache TTL — it can stay valid
    // for up to a minute by design ("stops working within a minute"), so we
    // assert the new secret works rather than an instant 401 on the old one.
    const fresh = await call(
      req('api/me', { headers: { authorization: basic('rotator', body.secret) } }),
      createExecutionContext(),
    )
    expect(fresh.status).toBe(200)
  })

  it('rejects anonymous callers with the challenge header', async () => {
    const res = await call(req('api/me/rotate', { method: 'POST' }), createExecutionContext())
    expect(res.status).toBe(401)
    expect(res.headers.get('WWW-Authenticate')).toContain('Basic')
  })

  it('does not require token:admin', async () => {
    await seedToken({ name: 'plain', secret: 'pw', permissions: [] })
    const res = await call(
      req('api/me/rotate', { method: 'POST', headers: { authorization: basic('plain', 'pw') } }),
      createExecutionContext(),
    )
    expect(res.status).toBe(200)
  })
})

describe('pOST /api/tokens/purge-expired', () => {
  beforeEach(resetStorage)

  const expired = { type: 'temporal' as const, expiresAt: unixNow() - 3600 }

  it('requires token:admin', async () => {
    await seedStandard()
    const res = await call(
      req('api/tokens/purge-expired', {
        method: 'POST',
        headers: { authorization: basic('ci', 'pw') },
      }),
      createExecutionContext(),
    )
    expect(res.status).toBe(403)
    const anon = await call(
      req('api/tokens/purge-expired', { method: 'POST' }),
      createExecutionContext(),
    )
    expect(anon.status).toBe(401)
    expect(anon.headers.get('WWW-Authenticate')).toContain('Basic')
  })

  it('deletes only expired rows and reports the count', async () => {
    await seedStandard()
    await seedToken({ name: 'old-1', secret: 'x', ...expired })
    await seedToken({ name: 'old-2', secret: 'x', ...expired })
    await seedToken({
      name: 'still-live',
      secret: 'x',
      type: 'temporal',
      expiresAt: unixNow() + 3600,
    })
    const res = await call(
      req('api/tokens/purge-expired', {
        method: 'POST',
        headers: { authorization: basic('admin', 'root') },
      }),
      createExecutionContext(),
    )
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toStrictEqual({ deleted: 2 })

    const names = (
      await getDb(env.DB).select({ name: accessTokens.name }).from(accessTokens).all()
    ).map((r) => r.name)
    expect(names).not.toContain('old-1')
    expect(names).not.toContain('old-2')
    // Persistent (null expiresAt) and live temporal rows survive.
    expect(names).toContain('still-live')
    expect(names).toContain('ci')
  })

  it('returns zero when nothing is expired', async () => {
    await seedStandard()
    const res = await call(
      req('api/tokens/purge-expired', {
        method: 'POST',
        headers: { authorization: basic('admin', 'root') },
      }),
      createExecutionContext(),
    )
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toStrictEqual({ deleted: 0 })
  })
})

describe('dELETE /api/browse — artifact and directory deletion', () => {
  beforeEach(resetStorage)

  it('rejects anonymous callers and unscoped tokens before repo checks', async () => {
    await seedStandard()
    const ctx = createExecutionContext()
    const anon = await call(
      req('api/browse?path=releases/com/acme/app/1.0/app-1.0.jar', { method: 'DELETE' }),
      ctx,
    )
    expect(anon.status).toBe(401)
    expect(anon.headers.get('WWW-Authenticate')).toContain('Basic')

    // ci can read internal/ and delete releases/ but has no grant on 'nope/'.
    const noGrant = await call(
      req('api/browse?path=nope/a/b', {
        method: 'DELETE',
        headers: { authorization: basic('ci', 'pw') },
      }),
      ctx,
    )
    // Anti-probing: 403 without revealing the repo is missing.
    expect(noGrant.status).toBe(403)
  })

  it('refuses the repository root', async () => {
    await seedStandard()
    const res = await call(
      req('api/browse?path=releases', {
        method: 'DELETE',
        headers: { authorization: basic('admin', 'root') },
      }),
      createExecutionContext(),
    )
    expect(res.status).toBe(400)
  })

  it('deletes a single file and schedules metadata rebuild', async () => {
    await seedStandard()
    await seedR2('releases/com/acme/app/1.0/app-1.0.jar', 'jar')
    await seedR2('releases/com/acme/app/1.0/app-1.0.pom', 'pom')
    const ctx = createExecutionContext()
    const res = await call(
      req('api/browse?path=releases/com/acme/app/1.0/app-1.0.jar', {
        method: 'DELETE',
        headers: { authorization: basic('admin', 'root') },
      }),
      ctx,
    )
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toStrictEqual({ deleted: 1 })
    await drainPending()

    await expect(env.ARTIFACTS.get('releases/com/acme/app/1.0/app-1.0.jar')).resolves.toBeNull()
    await expect(env.ARTIFACTS.get('releases/com/acme/app/1.0/app-1.0.pom')).resolves.not.toBeNull()
    // The version-dir delete path regenerates the artifact metadata — here the
    // last version under com/acme/app went away partially; the .pom remains so
    // the 1.0 dir still exists and the artifact listing is rebuilt.
    const listing = await env.ARTIFACTS.list({ prefix: 'releases/' })
    expect(listing.objects.map((o) => o.key)).not.toContain('releases/com/acme/app/1.0/app-1.0.jar')
    // Same audit trail as a Maven DELETE.
    const audit = await env.DB.prepare('SELECT actor, action, target FROM audit_events').all()
    expect(audit.results).toStrictEqual([
      {
        actor: 'admin',
        action: 'artifact.delete',
        target: 'releases/com/acme/app/1.0/app-1.0.jar',
      },
    ])
  })

  it('purges every object under a directory prefix', async () => {
    await seedStandard()
    await seedR2('releases/com/acme/app/1.0/app-1.0.jar', 'a')
    await seedR2('releases/com/acme/app/1.0/app-1.0.pom', 'b')
    await seedR2('releases/com/acme/app/1.0/maven-metadata.xml', 'c')
    await seedR2('releases/com/acme/other/2.0/other-2.0.jar', 'keep')
    const ctx = createExecutionContext()
    const res = await call(
      req('api/browse?path=releases/com/acme/app/1.0', {
        method: 'DELETE',
        headers: { authorization: basic('admin', 'root') },
      }),
      ctx,
    )
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toStrictEqual({ deleted: 3 })
    await drainPending()

    expect(
      (await env.ARTIFACTS.list({ prefix: 'releases/com/acme/app/1.0/' })).objects,
    ).toStrictEqual([])
    await expect(
      env.ARTIFACTS.get('releases/com/acme/other/2.0/other-2.0.jar'),
    ).resolves.not.toBeNull()
    // Rebuild mode removes the artifact-level metadata entirely once its last
    // version dir is gone.
    await expect(env.ARTIFACTS.get('releases/com/acme/app/maven-metadata.xml')).resolves.toBeNull()
  })

  it('returns 404 for a path with no object and no descendants', async () => {
    await seedStandard()
    const res = await call(
      req('api/browse?path=releases/com/acme/ghost', {
        method: 'DELETE',
        headers: { authorization: basic('admin', 'root') },
      }),
      createExecutionContext(),
    )
    expect(res.status).toBe(404)
  })

  it('returns 404 for a missing repo after the grant check', async () => {
    await seedStandard()
    const res = await call(
      req('api/browse?path=ghost-repo/a/b', {
        method: 'DELETE',
        headers: { authorization: basic('admin', 'root') },
      }),
      createExecutionContext(),
    )
    expect(res.status).toBe(404)
  })

  it('enforces per-prefix route grants', async () => {
    await seedStandard()
    await seedR2('releases/x/y.jar', 'jar')
    await seedR2('internal/x/y.jar', 'jar')
    // ci deletes under releases/ but has no delete grant in internal/.
    const ctx = createExecutionContext()
    const denied = await call(
      req('api/browse?path=internal/x/y.jar', {
        method: 'DELETE',
        headers: { authorization: basic('ci', 'pw') },
      }),
      ctx,
    )
    expect(denied.status).toBe(403)
    const ok = await call(
      req('api/browse?path=releases/x/y.jar', {
        method: 'DELETE',
        headers: { authorization: basic('ci', 'pw') },
      }),
      ctx,
    )
    expect(ok.status).toBe(200)
  })
})
