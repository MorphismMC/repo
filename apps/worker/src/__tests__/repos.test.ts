import { beforeEach, describe, expect, it } from 'vitest'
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
const jsonHeaders = { 'Content-Type': 'application/json' }

beforeEach(async () => {
  await resetStorage()
  await seedStandard()
})

interface RepoBody {
  name: string
  visibility: 'public' | 'private'
  createdAt: number
}

describe('gET /api/repositories', () => {
  it('lists all repos with createdAt for a repo:admin', async () => {
    const res = await call(
      req('api/repositories', { headers: { Authorization: ADMIN } }),
      createExecutionContext(),
    )
    expect(res.status).toBe(200)
    const repos = (await res.json()) as RepoBody[]
    expect(repos.map((r) => r.name)).toStrictEqual(['internal', 'releases', 'snapshots'])
    expect(repos.every((r) => typeof r.createdAt === 'number')).toBeTruthy()
  })

  it('hides private repos from anonymous callers but shows them to repo:admin', async () => {
    await seedToken({ name: 'mgr', secret: 'pw', permissions: ['repo:admin'] })
    const anon = (await (
      await call(req('api/repositories'), createExecutionContext())
    ).json()) as RepoBody[]
    expect(anon.map((r) => r.name)).toStrictEqual(['releases', 'snapshots'])
    const mgr = (await (
      await call(
        req('api/repositories', { headers: { Authorization: basic('mgr', 'pw') } }),
        createExecutionContext(),
      )
    ).json()) as RepoBody[]
    expect(mgr.map((r) => r.name)).toStrictEqual(['internal', 'releases', 'snapshots'])
  })
})

describe('pOST /api/repositories', () => {
  it('creates a repository', async () => {
    const res = await call(
      req('api/repositories', {
        method: 'POST',
        headers: { ...jsonHeaders, Authorization: ADMIN },
        body: JSON.stringify({ name: 'staging', visibility: 'private' }),
      }),
      createExecutionContext(),
    )
    expect(res.status).toBe(201)
    const repo = (await res.json()) as RepoBody
    expect(repo).toMatchObject({ name: 'staging', visibility: 'private' })
    expect(repo.createdAt).toBeGreaterThan(0)
  })

  it('rejects duplicate names with 409', async () => {
    const res = await call(
      req('api/repositories', {
        method: 'POST',
        headers: { ...jsonHeaders, Authorization: ADMIN },
        body: JSON.stringify({ name: 'releases', visibility: 'public' }),
      }),
      createExecutionContext(),
    )
    expect(res.status).toBe(409)
  })

  it.each(['BadName', 'a/b', 'name with space', '-lead', 'trail-', ''])(
    'rejects invalid name %j',
    async (name) => {
      const res = await call(
        req('api/repositories', {
          method: 'POST',
          headers: { ...jsonHeaders, Authorization: ADMIN },
          body: JSON.stringify({ name, visibility: 'public' }),
        }),
        createExecutionContext(),
      )
      expect(res.status).toBe(400)
    },
  )

  it('requires repo:admin — 401 anonymous, 403 token without the permission', async () => {
    const anon = await call(
      req('api/repositories', {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ name: 'x', visibility: 'public' }),
      }),
      createExecutionContext(),
    )
    expect(anon.status).toBe(401)
    expect(anon.headers.get('WWW-Authenticate')).toBeTruthy()

    const ci = await call(
      req('api/repositories', {
        method: 'POST',
        headers: { ...jsonHeaders, Authorization: basic('ci', 'pw') },
        body: JSON.stringify({ name: 'x', visibility: 'public' }),
      }),
      createExecutionContext(),
    )
    expect(ci.status).toBe(403)
  })
})

describe('pUT /api/repositories/{name}', () => {
  it('flips visibility and the new rule applies to reads', async () => {
    const ctx = createExecutionContext()
    const res = await call(
      req('api/repositories/releases', {
        method: 'PUT',
        headers: { ...jsonHeaders, Authorization: ADMIN },
        body: JSON.stringify({ visibility: 'private' }),
      }),
      ctx,
    )
    expect(res.status).toBe(200)
    expect(((await res.json()) as RepoBody).visibility).toBe('private')
    // The repo-info evict is waitUntil'd — drain it before the next request.
    await drainPending()

    // Anonymous read of the now-private repo is challenged.
    const dl = await call(req('releases/x.jar'), createExecutionContext())
    expect(dl.status).toBe(401)
  })

  it('404s on missing repos', async () => {
    const res = await call(
      req('api/repositories/nope', {
        method: 'PUT',
        headers: { ...jsonHeaders, Authorization: ADMIN },
        body: JSON.stringify({ visibility: 'private' }),
      }),
      createExecutionContext(),
    )
    expect(res.status).toBe(404)
  })
})

describe('dELETE /api/repositories/{name}', () => {
  it('removes the repo and purges every R2 artifact under its prefix', async () => {
    await seedR2('internal/com/acme/a/1/a-1.jar', 'jar')
    await seedR2('internal/com/acme/a/1/a-1.pom', 'pom')
    await seedR2('releases/com/acme/b/1/b-1.jar', 'other-repo')

    const ctx = createExecutionContext()
    const res = await call(
      req('api/repositories/internal', { method: 'DELETE', headers: { Authorization: ADMIN } }),
      ctx,
    )
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toStrictEqual({ name: 'internal', artifacts: 2 })
    await drainPending()

    const remaining = await env.ARTIFACTS.list()
    expect(remaining.objects.map((o) => o.key)).toStrictEqual(['releases/com/acme/b/1/b-1.jar'])

    // The Maven pipeline now resolves the repo as missing.
    const dl = await call(req('internal/com/acme/a/1/a-1.jar'), createExecutionContext())
    expect(dl.status).toBe(404)
  })

  it('404s on missing repos', async () => {
    const res = await call(
      req('api/repositories/nope', { method: 'DELETE', headers: { Authorization: ADMIN } }),
      createExecutionContext(),
    )
    expect(res.status).toBe(404)
  })
})
