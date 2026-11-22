import { beforeEach, describe, expect, it } from 'vitest'
import { runSnapshotRetention } from '@/app/retention'
import { updateSettings } from '@/app/settings'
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

const ADMIN = basic('admin', 'root')
const CI = basic('ci', 'pw')
const jsonHeaders = { 'Content-Type': 'application/json' }

beforeEach(async () => {
  await resetStorage()
  await seedStandard()
})

interface AuditBody {
  id: number
  ts: number
  actor: string
  action: string
  target: string
  detail: Record<string, unknown> | null
}

const auditFeed = async (auth = ADMIN): Promise<AuditBody[]> =>
  (await (
    await call(req('api/audit', { headers: { Authorization: auth } }), createExecutionContext())
  ).json()) as AuditBody[]

describe('token:read permission', () => {
  it('lists tokens but cannot mutate', async () => {
    await seedToken({ name: 'aud', secret: 'pw3', permissions: ['token:read'] })
    const list = await call(
      req('api/tokens', { headers: { Authorization: basic('aud', 'pw3') } }),
      createExecutionContext(),
    )
    expect(list.status).toBe(200)
    expect(((await list.json()) as unknown[]).length).toBeGreaterThan(0)

    const one = await call(
      req('api/tokens/ci', { headers: { Authorization: basic('aud', 'pw3') } }),
      createExecutionContext(),
    )
    expect(one.status).toBe(200)

    const create = await call(
      req('api/tokens', {
        method: 'POST',
        headers: { ...jsonHeaders, Authorization: basic('aud', 'pw3') },
        body: JSON.stringify({ name: 'nope' }),
      }),
      createExecutionContext(),
    )
    expect(create.status).toBe(403)

    const del = await call(
      req('api/tokens/ci', {
        method: 'DELETE',
        headers: { Authorization: basic('aud', 'pw3') },
      }),
      createExecutionContext(),
    )
    expect(del.status).toBe(403)
  })
})

describe('gET /api/repositories/{name}/stats', () => {
  it('counts objects and bytes, gated by repo:admin', async () => {
    await seedR2('releases/x/one.jar', '12345')
    await seedR2('releases/x/two.pom', '123')
    await seedR2('internal/y/three.jar', 'should not count')

    const res = await call(
      req('api/repositories/releases/stats', { headers: { Authorization: ADMIN } }),
      createExecutionContext(),
    )
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toStrictEqual({ objects: 2, bytes: 8 })

    const anon = await call(req('api/repositories/releases/stats'), createExecutionContext())
    expect(anon.status).toBe(401)
    const ci = await call(
      req('api/repositories/releases/stats', { headers: { Authorization: CI } }),
      createExecutionContext(),
    )
    expect(ci.status).toBe(403)
    const missing = await call(
      req('api/repositories/nope/stats', { headers: { Authorization: ADMIN } }),
      createExecutionContext(),
    )
    expect(missing.status).toBe(404)
  })
})

describe('audit log', () => {
  it('records token and repo mutations without secrets', async () => {
    const ctx = createExecutionContext()
    const create = await call(
      req('api/tokens', {
        method: 'POST',
        headers: { ...jsonHeaders, Authorization: ADMIN },
        body: JSON.stringify({ name: 'audit-target', permissions: [] }),
      }),
      ctx,
    )
    expect(create.status).toBe(201)

    const feed = await auditFeed()
    const evt = feed.find((e) => e.action === 'token.create' && e.target === 'audit-target')
    expect(evt).toBeDefined()
    expect(evt!.actor).toBe('admin')
    // No secret material anywhere in the row.
    expect(JSON.stringify(evt)).not.toContain('secret')
  })

  it('records artifact put/delete through the maven pipeline', async () => {
    const ctx = createExecutionContext()
    const up = await call(
      req('releases/com/acme/a/1/a-1.jar', {
        method: 'PUT',
        headers: { 'Content-Length': '3', Authorization: CI },
        body: 'jar',
      }),
      ctx,
    )
    expect(up.status).toBe(201)
    await drainPending()

    const feed = await auditFeed()
    const evt = feed.find((e) => e.action === 'artifact.put')
    expect(evt?.target).toBe('releases/com/acme/a/1/a-1.jar')
    expect(evt?.actor).toBe('ci')
  })

  it('is gated by token:read|token:admin', async () => {
    await seedToken({ name: 'aud2', secret: 'pw4', permissions: ['token:read'] })
    const read = await call(
      req('api/audit', { headers: { Authorization: basic('aud2', 'pw4') } }),
      createExecutionContext(),
    )
    expect(read.status).toBe(200)
    const ci = await call(
      req('api/audit', { headers: { Authorization: CI } }),
      createExecutionContext(),
    )
    expect(ci.status).toBe(403)
    const anon = await call(req('api/audit'), createExecutionContext())
    expect(anon.status).toBe(401)
  })
})

describe('snapshot retention', () => {
  const dir = 'snapshots/com/acme/app/1.0.0-SNAPSHOT'
  const jar = (stamp: string, build: number) => `${dir}/app-1.0.0-${stamp}-${build}.jar`
  const sha = (stamp: string, build: number) => `${jar(stamp, build)}.sha1`

  it('keeps the newest N builds and rebuilds metadata', async () => {
    await seedR2(jar('20231201.120000', 1), 'old')
    await seedR2(sha('20231201.120000', 1), 'sha')
    await seedR2(jar('20231202.120000', 2), 'new')
    await seedR2(sha('20231202.120000', 2), 'sha')
    // Non-timestamped files and other repos are untouched.
    await seedR2(`${dir}/maven-metadata.xml`, '<metadata/>')
    await seedR2(`${dir}/app-1.0.0-SNAPSHOT.jar`, 'alias')
    await seedR2('releases/com/acme/app/1.0.0-SNAPSHOT/app-1.0.0-20231101.000000-9.jar', 'other')

    const keepEnv = { ...env, SNAPSHOT_KEEP: '1' } as Env
    const { deleted } = await runSnapshotRetention(keepEnv)
    expect(deleted).toBe(2)

    const remaining = (await env.ARTIFACTS.list({ prefix: `${dir}/` })).objects.map((o) => o.key)
    expect(remaining).toContain(jar('20231202.120000', 2))
    expect(remaining).toContain(sha('20231202.120000', 2))
    expect(remaining).toContain(`${dir}/maven-metadata.xml`)
    expect(remaining).toContain(`${dir}/app-1.0.0-SNAPSHOT.jar`)
    expect(remaining).not.toContain(jar('20231201.120000', 1))

    const other = await env.ARTIFACTS.head(
      'releases/com/acme/app/1.0.0-SNAPSHOT/app-1.0.0-20231101.000000-9.jar',
    )
    expect(other).not.toBeNull()
  })

  it('reads keep-N from settings, overriding the env seed', async () => {
    await seedR2(jar('20231201.120000', 1), 'old')
    await seedR2(jar('20231202.120000', 2), 'new')
    // The test env seeds SNAPSHOT_KEEP=0 — the stored setting wins over it.
    await updateSettings(env, { snapshotKeep: 1 })
    const { deleted } = await runSnapshotRetention(env)
    expect(deleted).toBe(1)
  })

  it('is a no-op when disabled or under the threshold', async () => {
    await seedR2(jar('20231201.120000', 1), 'a')
    const disabled = { ...env, SNAPSHOT_KEEP: '0' } as Env
    await expect(runSnapshotRetention(disabled)).resolves.toStrictEqual({ deleted: 0 })
    const keepAll = { ...env, SNAPSHOT_KEEP: '5' } as Env
    await expect(runSnapshotRetention(keepAll)).resolves.toStrictEqual({ deleted: 0 })
    await expect(env.ARTIFACTS.head(jar('20231201.120000', 1))).resolves.not.toBeNull()
  })
})
