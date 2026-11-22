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
} from './helpers'

const ci = { Authorization: basic('ci', 'pw') }
const deployer = { Authorization: basic('deployer', 'pw2') }
const reader = { Authorization: basic('reader', 'pw3') }

const JAR = 'releases/com/acme/app/1.0/app-1.0.jar'
const POM = 'releases/com/acme/app/1.0/app-1.0.pom'
const INT_JAR = 'internal/com/acme/app/1.0/app-1.0.jar'
const INT_OTHER = 'internal/com/other/lib/1.0/lib-1.0.jar'
const INT_SECRET = 'internal/secret.txt'
const INT_README = 'internal/com/acme/README'

const seedReader = () =>
  seedToken({
    name: 'reader',
    secret: 'pw3',
    routes: [{ path: 'internal/com/acme/', permissions: ['read'] }],
  })

interface RepoRef {
  name: string
  visibility: string
}
interface BrowseEntry {
  type: 'directory' | 'file'
  name: string
  size?: number
  lastModified?: number
}
interface BrowseBody {
  repository: RepoRef
  path: string
  entries: BrowseEntry[]
  truncated: boolean
}

const browseJson = async (res: Response) => (await res.json()) as BrowseBody
const repoJson = async (res: Response) => (await res.json()) as RepoRef[]

beforeEach(async () => {
  await resetStorage()
  await seedStandard()
})

describe('gET /api/site', () => {
  it('returns deployment defaults', async () => {
    const res = await call(req('api/site'), createExecutionContext())
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toStrictEqual({
      title: 'haven',
      description: null,
      homepage: null,
      logoUrl: null,
    })
  })

  it('reflects SITE_* vars, mapping empty strings to null', async () => {
    const bindings = {
      ...env,
      SITE_TITLE: 'acme repo',
      SITE_DESCRIPTION: 'a maven repo',
      SITE_HOMEPAGE: 'https://example.com',
      SITE_LOGO_URL: '',
    }
    const res = await call(req('api/site'), createExecutionContext(), bindings)
    await expect(res.json()).resolves.toStrictEqual({
      title: 'acme repo',
      description: 'a maven repo',
      homepage: 'https://example.com',
      logoUrl: null,
    })
  })
})

describe('gET /api/me', () => {
  it('challenges anonymous with a JSON 401 + WWW-Authenticate', async () => {
    const res = await call(req('api/me'), createExecutionContext())
    expect(res.status).toBe(401)
    expect(res.headers.get('WWW-Authenticate')).toContain('Basic realm=')
    expect(res.headers.get('Content-Type')).toContain('application/json')
    await expect(res.json()).resolves.toStrictEqual({ errors: ['Unauthorized'] })
  })

  it('returns the caller’s own token shape — no token:* permission needed', async () => {
    // ci carries no token:* permissions at all.
    const res = await call(req('api/me', { headers: ci }), createExecutionContext())
    expect(res.status).toBe(200)
    const body = (await res.json()) as Record<string, unknown>
    expect(body.name).toBe('ci')
    expect(body.type).toBe('persistent')
    expect(Array.isArray(body.routes)).toBeTruthy()
    expect(Array.isArray(body.permissions)).toBeTruthy()
    expect(body).not.toHaveProperty('secretHash')
    expect(body).not.toHaveProperty('secret')
  })
})

describe('gET /api/repositories', () => {
  it('lists only public repos for anonymous', async () => {
    const res = await call(req('api/repositories'), createExecutionContext())
    expect(res.status).toBe(200)
    await expect(repoJson(res)).resolves.toStrictEqual([
      { name: 'releases', visibility: 'public', createdAt: expect.any(Number) },
      { name: 'snapshots', visibility: 'public', createdAt: expect.any(Number) },
    ])
  })

  it('includes private repos a token can read', async () => {
    const res = await call(req('api/repositories', { headers: ci }), createExecutionContext())
    await expect(repoJson(res)).resolves.toStrictEqual([
      { name: 'internal', visibility: 'private', createdAt: expect.any(Number) },
      { name: 'releases', visibility: 'public', createdAt: expect.any(Number) },
      { name: 'snapshots', visibility: 'public', createdAt: expect.any(Number) },
    ])
  })

  it('hides private repos from write-only grants', async () => {
    // deployer can write internal/com/acme/ but holds no read routes.
    const res = await call(req('api/repositories', { headers: deployer }), createExecutionContext())
    await expect(repoJson(res)).resolves.toStrictEqual([
      { name: 'releases', visibility: 'public', createdAt: expect.any(Number) },
      { name: 'snapshots', visibility: 'public', createdAt: expect.any(Number) },
    ])
  })

  it('includes a private repo for a subtree read grant', async () => {
    await seedReader()
    const res = await call(req('api/repositories', { headers: reader }), createExecutionContext())
    expect((await repoJson(res)).map((r) => r.name)).toContain('internal')
  })
})

describe('gET /api/browse', () => {
  it('lists a public repo root — directories first, then files', async () => {
    await seedR2(JAR, 'jar-bytes')
    await seedR2(POM, '<pom/>')
    await seedR2('releases/top.txt', 'hello')
    const res = await call(req('api/browse?path=releases'), createExecutionContext())
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('no-cache')
    const body = await browseJson(res)
    expect(body.repository).toStrictEqual({
      name: 'releases',
      visibility: 'public',
      createdAt: expect.any(Number),
    })
    expect(body.path).toBe('')
    expect(body.truncated).toBeFalsy()
    expect(body.entries).toStrictEqual([
      { type: 'directory', name: 'com' },
      { type: 'file', name: 'top.txt', size: 5, lastModified: expect.any(Number) },
    ])
  })

  it('lists a nested directory with file sizes', async () => {
    await seedR2(JAR, 'jar-bytes')
    await seedR2(POM, '<pom/>')
    const res = await call(
      req('api/browse?path=releases/com/acme/app/1.0'),
      createExecutionContext(),
    )
    expect(res.status).toBe(200)
    const body = await browseJson(res)
    expect(body.path).toBe('com/acme/app/1.0')
    expect(body.entries).toStrictEqual([
      { type: 'file', name: 'app-1.0.jar', size: 9, lastModified: expect.any(Number) },
      { type: 'file', name: 'app-1.0.pom', size: 6, lastModified: expect.any(Number) },
    ])
  })

  it('tolerates leading and trailing slashes', async () => {
    await seedR2('releases/com/top.txt', 'hi')
    for (const p of ['releases/com', '/releases/com/', 'releases/com/']) {
      const res = await call(req(`api/browse?path=${p}`), createExecutionContext())
      expect(res.status).toBe(200)
      expect((await browseJson(res)).path).toBe('com')
    }
  })

  it('404s on unknown repo and on a missing directory', async () => {
    const ctx = createExecutionContext()
    const missing = await call(req('api/browse?path=norepo'), ctx)
    expect(missing.status).toBe(404)
    await expect(missing.json()).resolves.toStrictEqual({ errors: ['Not Found'] })

    const dir = await call(req('api/browse?path=releases/com/empty'), ctx)
    expect(dir.status).toBe(404)
    await expect(dir.json()).resolves.toStrictEqual({ errors: ['Not Found'] })
  })

  it('200s an empty repo root', async () => {
    const res = await call(req('api/browse?path=snapshots'), createExecutionContext())
    expect(res.status).toBe(200)
    const body = await browseJson(res)
    expect(body.path).toBe('')
    expect(body.entries).toStrictEqual([])
  })

  it('400s invalid paths', async () => {
    const ctx = createExecutionContext()
    for (const p of ['releases/../x', 'releases//com', 'releases/./x', '']) {
      const res = await call(req(`api/browse?path=${encodeURIComponent(p)}`), ctx)
      expect(res.status).toBe(400)
      await expect(res.json()).resolves.toStrictEqual({ errors: ['invalid path'] })
    }
    expect((await call(req('api/browse'), ctx)).status).toBe(400)
  })

  it('challenges anonymous on private repos', async () => {
    await seedR2(INT_JAR, 'secret')
    const res = await call(req('api/browse?path=internal'), createExecutionContext())
    expect(res.status).toBe(401)
    expect(res.headers.get('WWW-Authenticate')).toContain('Basic realm=')
    await expect(res.json()).resolves.toStrictEqual({ errors: ['Unauthorized'] })
  })

  it('403s tokens without read scope on private repos', async () => {
    const res = await call(
      req('api/browse?path=internal', { headers: deployer }),
      createExecutionContext(),
    )
    expect(res.status).toBe(403)
    await expect(res.json()).resolves.toStrictEqual({ errors: ['Forbidden'] })
  })

  it('lists a private repo for a reader with private Cache-Control', async () => {
    await seedR2(INT_JAR, 'secret')
    await seedR2(INT_SECRET, 'shh')
    const res = await call(
      req('api/browse?path=internal', { headers: ci }),
      createExecutionContext(),
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('private, no-cache')
    const body = await browseJson(res)
    expect(body.repository).toStrictEqual({
      name: 'internal',
      visibility: 'private',
      createdAt: expect.any(Number),
    })
    expect(body.entries).toStrictEqual([
      { type: 'directory', name: 'com' },
      { type: 'file', name: 'secret.txt', size: 3, lastModified: expect.any(Number) },
    ])
  })

  it('filters entries for a partial read scope', async () => {
    await seedReader()
    await seedR2(INT_JAR, 'secret')
    await seedR2(INT_OTHER, 'other')
    await seedR2(INT_SECRET, 'shh')
    await seedR2(INT_README, 'hi')
    const ctx = createExecutionContext()

    // Repo root: only the 'com' subtree survives; secret.txt is hidden.
    const root = await call(req('api/browse?path=internal', { headers: reader }), ctx)
    expect(root.status).toBe(200)
    expect((await browseJson(root)).entries).toStrictEqual([{ type: 'directory', name: 'com' }])

    // One level down: 'acme' (full scope) stays, sibling 'other' is hidden.
    const com = await call(req('api/browse?path=internal/com', { headers: reader }), ctx)
    expect(com.status).toBe(200)
    expect((await browseJson(com)).entries).toStrictEqual([{ type: 'directory', name: 'acme' }])

    // Inside the granted subtree everything is visible.
    const acme = await call(req('api/browse?path=internal/com/acme', { headers: reader }), ctx)
    expect(acme.status).toBe(200)
    const { entries } = await browseJson(acme)
    expect(entries).toContainEqual({ type: 'directory', name: 'app' })
    expect(entries).toContainEqual({
      type: 'file',
      name: 'README',
      size: 2,
      lastModified: expect.any(Number),
    })

    // A subtree outside the grant is forbidden outright.
    const other = await call(req('api/browse?path=internal/com/other', { headers: reader }), ctx)
    expect(other.status).toBe(403)
  })

  it('404s a non-root path emptied by filtering but 200s an empty root', async () => {
    await seedReader()
    await seedR2(INT_SECRET, 'shh') // root-level file the reader cannot see
    const ctx = createExecutionContext()

    const root = await call(req('api/browse?path=internal', { headers: reader }), ctx)
    expect(root.status).toBe(200)
    expect((await browseJson(root)).entries).toStrictEqual([])

    // 'internal/com' has partial scope (the grant nests beneath it) but no
    // visible entries — a 404 like any other missing directory.
    const com = await call(req('api/browse?path=internal/com', { headers: reader }), ctx)
    expect(com.status).toBe(404)
  })
})
