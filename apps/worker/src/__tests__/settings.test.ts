import { beforeEach, describe, expect, it } from 'vitest'
import { hashHex } from '@/domain/checksum'
import {
  basic,
  call,
  createExecutionContext,
  env,
  put,
  req,
  resetStorage,
  seedStandard,
  seedToken,
  drainPending,
} from './helpers'

const ADMIN = basic('admin', 'root')
const JAR = 'releases/com/acme/app/1.0/app-1.0.jar'

const putSettings = (body: unknown, auth = ADMIN) =>
  req('api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: auth },
    body: JSON.stringify(body),
  })

beforeEach(async () => {
  await resetStorage()
  await seedStandard()
})

describe('gET /api/settings', () => {
  it('returns code-level defaults for token:admin', async () => {
    const res = await call(
      req('api/settings', { headers: { Authorization: ADMIN } }),
      createExecutionContext(),
    )
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toStrictEqual({
      title: '',
      description: '',
      homepage: '',
      logoUrl: '',
      allowOverwrite: true,
      generateChecksums: false,
      maxUploadBytes: null,
      snapshotKeep: null,
    })
  })

  it('rejects anonymous and tokens without token:admin|token:read', async () => {
    const anon = await call(req('api/settings'), createExecutionContext())
    expect(anon.status).toBe(401)
    // ci has artifact routes but no token:* permission.
    const ci = await call(
      req('api/settings', { headers: { Authorization: basic('ci', 'pw') } }),
      createExecutionContext(),
    )
    expect(ci.status).toBe(403)
  })

  it('is readable by token:read', async () => {
    await seedToken({ name: 'reader', secret: 'rpw', permissions: ['token:read'] })
    const res = await call(
      req('api/settings', { headers: { Authorization: basic('reader', 'rpw') } }),
      createExecutionContext(),
    )
    expect(res.status).toBe(200)
  })
})

describe('pUT /api/settings', () => {
  it('merges a partial patch and persists it', async () => {
    const res = await call(
      putSettings({ generateChecksums: true, snapshotKeep: 3 }),
      createExecutionContext(),
    )
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toStrictEqual({
      title: '',
      description: '',
      homepage: '',
      logoUrl: '',
      allowOverwrite: true,
      generateChecksums: true,
      maxUploadBytes: null,
      snapshotKeep: 3,
    })
    const check = await call(
      req('api/settings', { headers: { Authorization: ADMIN } }),
      createExecutionContext(),
    )
    await expect(check.json()).resolves.toStrictEqual({
      title: '',
      description: '',
      homepage: '',
      logoUrl: '',
      allowOverwrite: true,
      generateChecksums: true,
      maxUploadBytes: null,
      snapshotKeep: 3,
    })
  })

  it('rejects out-of-range values', async () => {
    expect((await call(putSettings({ maxUploadBytes: -1 }), createExecutionContext())).status).toBe(
      400,
    )
    expect((await call(putSettings({ snapshotKeep: 1.5 }), createExecutionContext())).status).toBe(
      400,
    )
  })

  it('requires token:admin — token:read cannot write', async () => {
    await seedToken({ name: 'reader', secret: 'rpw', permissions: ['token:read'] })
    const res = await call(
      putSettings({ title: 'x' }, basic('reader', 'rpw')),
      createExecutionContext(),
    )
    expect(res.status).toBe(403)
  })

  it('drives the public site title', async () => {
    await call(putSettings({ title: 'HowXu Maven' }), createExecutionContext())
    const res = await call(req('api/site'), createExecutionContext())
    expect(((await res.json()) as { title: string }).title).toBe('HowXu Maven')
  })

  it('drives the public site fields over the env seeds', async () => {
    await call(
      putSettings({
        description: 'internal artifacts',
        homepage: 'https://acme.example',
        logoUrl: 'https://acme.example/logo.svg',
      }),
      createExecutionContext(),
    )
    const res = await call(req('api/site'), createExecutionContext())
    await expect(res.json()).resolves.toStrictEqual({
      title: 'haven',
      description: 'internal artifacts',
      homepage: 'https://acme.example',
      logoUrl: 'https://acme.example/logo.svg',
    })
  })

  it('caps uploads from the stored setting, then inherits the seed again', async () => {
    const headers = { Authorization: ADMIN }
    await call(putSettings({ maxUploadBytes: 4 }), createExecutionContext())
    expect((await call(put(JAR, '12345', headers), createExecutionContext())).status).toBe(413)
    await call(putSettings({ maxUploadBytes: null }), createExecutionContext())
    expect((await call(put(JAR, '12345', headers), createExecutionContext())).status).toBe(201)
  })

  it('audits the update', async () => {
    await call(putSettings({ title: 'T' }), createExecutionContext())
    const res = await call(
      req('api/audit?limit=5', { headers: { Authorization: ADMIN } }),
      createExecutionContext(),
    )
    const events = (await res.json()) as { action: string }[]
    expect(events.some((e) => e.action === 'settings.update')).toBeTruthy()
  })
})

describe('artifact overwrite protection', () => {
  it('rejects redeploy of a release artifact while off, re-allows when on', async () => {
    const headers = { Authorization: ADMIN }
    await call(putSettings({ allowOverwrite: false }), createExecutionContext())
    expect((await call(put(JAR, 'v1', headers), createExecutionContext())).status).toBe(201)
    expect((await call(put(JAR, 'v2', headers), createExecutionContext())).status).toBe(409)
    await call(putSettings({ allowOverwrite: true }), createExecutionContext())
    expect((await call(put(JAR, 'v3', headers), createExecutionContext())).status).toBe(201)
  })

  it('still allows SNAPSHOT redeploys and checksum sidecars', async () => {
    await call(putSettings({ allowOverwrite: false }), createExecutionContext())
    const headers = { Authorization: ADMIN }
    const snap = 'snapshots/com/acme/app/1.0-SNAPSHOT/app-1.0-SNAPSHOT.jar'
    expect((await call(put(snap, 'a', headers), createExecutionContext())).status).toBe(201)
    expect((await call(put(snap, 'b', headers), createExecutionContext())).status).toBe(201)
    expect(
      (
        await call(
          put(`${JAR}.sha1`, `${await hashHex('sha1', 'x')}  app-1.0.jar`, headers),
          createExecutionContext(),
        )
      ).status,
    ).toBe(201)
  })
})

describe('checksum generation', () => {
  it('writes all four companions when enabled', async () => {
    await call(putSettings({ generateChecksums: true }), createExecutionContext())
    const ctx = createExecutionContext()
    const body = 'jar-bytes'
    const res = await call(put(JAR, body, { Authorization: ADMIN }), ctx)
    expect(res.status).toBe(201)
    await drainPending()
    for (const algo of ['md5', 'sha1', 'sha256', 'sha512'] as const) {
      const obj = await env.ARTIFACTS.get(`${JAR}.${algo}`)
      await expect(obj?.text()).resolves.toBe(`${await hashHex(algo, body)}  app-1.0.jar`)
    }
  })

  it('writes no companions when disabled', async () => {
    const ctx = createExecutionContext()
    await call(put(JAR, 'jar-bytes', { Authorization: ADMIN }), ctx)
    await drainPending()
    await expect(env.ARTIFACTS.head(`${JAR}.sha256`)).resolves.toBeNull()
  })
})
