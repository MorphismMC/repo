import { createRoute, z } from '@hono/zod-openapi'
import { routeAllowed, type BrowseEntry } from 'contracts'
import { deleteDirectory, deleteFile } from '@/app/artifacts'
import { listDir } from '@/app/browse'
import { getRepo, listRepos } from '@/app/repos'
import { getEffectiveSettings } from '@/app/settings'
import { readScope, type ReadScope } from '@/app/tokens'
import { parseDirPath } from '@/domain/paths'
import { AUTH_ERRORS, createApi, ERRORS, fail, json, repositorySchema } from './openapi'

const api = createApi()

const siteSchema = z
  .object({
    title: z.string(),
    description: z.string().nullable(),
    homepage: z.string().nullable(),
    logoUrl: z.string().nullable(),
  })
  .openapi('Site')

const entrySchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('directory'), name: z.string() }),
  z.object({
    type: z.literal('file'),
    name: z.string(),
    size: z.number(),
    lastModified: z.number(),
  }),
])

const browseSchema = z
  .object({
    repository: repositorySchema,
    path: z.string(),
    entries: z.array(entrySchema),
    truncated: z.boolean(),
  })
  .openapi('BrowseResult')

const pathQuery = { query: z.object({ path: z.string() }) }

api.openapi(
  createRoute({
    method: 'get',
    path: '/site',
    responses: { 200: json(siteSchema, 'Public site identity') },
  }),
  async (c) => {
    const { title, description, homepage, logoUrl } = await getEffectiveSettings(c.env)
    return c.json({ title, description, homepage, logoUrl }, 200)
  },
)

api.openapi(
  createRoute({
    method: 'get',
    path: '/repositories',
    responses: { 200: json(z.array(repositorySchema), 'Repositories visible to the caller') },
  }),
  async (c) => {
    const identity = c.get('identity')
    const token = identity.kind === 'token' ? identity.token : null
    // A private repo shows when any read route covers or nests beneath its
    // root, or when the caller manages repositories outright (repo:admin).
    const visible = (await listRepos(c.env)).filter(
      (r) =>
        r.visibility === 'public' ||
        (token !== null &&
          (token.permissions.includes('repo:admin') ||
            readScope(`${r.name}/`, token.routes) !== 'none')),
    )
    return c.json(visible, 200)
  },
)

api.openapi(
  createRoute({
    method: 'get',
    path: '/browse',
    request: pathQuery,
    responses: {
      200: json(browseSchema, 'Directory listing'),
      ...ERRORS[400],
      ...AUTH_ERRORS,
      ...ERRORS[404],
    },
  }),
  async (c) => {
    const dp = parseDirPath(c.req.valid('query').path)
    if (!dp) return fail(c, 400, 'invalid path')

    const repo = await getRepo(c.env, dp.repo)
    if (!repo) return fail(c, 404)

    const identity = c.get('identity')
    const token = identity.kind === 'token' ? identity.token : null
    const isPrivate = repo.visibility === 'private'

    // Reads reveal existence (404 above for everyone); private repos then
    // mirror routePerm('read') — anonymous is challenged, a token needs a
    // read scope covering this prefix.
    let scope: ReadScope = 'full'
    if (isPrivate) {
      if (!token) return fail(c, 401)
      scope = readScope(dp.prefix, token.routes)
      if (scope === 'none') return fail(c, 403)
    }
    const { dirs, files, truncated } = await listDir(c.env, dp, scope, token?.routes ?? [])

    // A missing/emptied subdirectory is a 404; the repo root may legitimately
    // be empty and still answers 200 with an empty listing.
    if (dp.path !== '' && dirs.length + files.length === 0) return fail(c, 404)

    // Directories first; R2 lists objects in key order, so files arrive sorted.
    const entries: BrowseEntry[] = [
      ...dirs.sort().map((name) => ({ type: 'directory' as const, name })),
      ...files,
    ]
    c.header('Cache-Control', isPrivate ? 'private, no-cache' : 'no-cache')
    return c.json({ repository: repo, path: dp.path, entries, truncated }, 200)
  },
)

// File or whole-directory delete, backed by the same route grants as the
// Maven DELETE. A directory delete is a Maven un-release: every object under
// the prefix goes.
api.openapi(
  createRoute({
    method: 'delete',
    path: '/browse',
    request: pathQuery,
    responses: {
      200: json(z.object({ deleted: z.number() }), 'Deleted object count'),
      ...ERRORS[400],
      ...AUTH_ERRORS,
      ...ERRORS[404],
    },
  }),
  async (c) => {
    const dp = parseDirPath(c.req.valid('query').path)
    // The repo root is refused — repository deletion lives on the admin API.
    if (!dp || dp.path === '') return fail(c, 400, 'invalid path')

    // Anti-probing, mirroring routePerm('delete'): identity and the route
    // grant run before the missing-repo 404.
    const identity = c.get('identity')
    if (identity.kind !== 'token') return fail(c, 401)
    if (!routeAllowed(dp.prefix, identity.token.routes, 'delete')) return fail(c, 403)
    if (!(await getRepo(c.env, dp.repo))) return fail(c, 404)

    const rp = { repo: dp.repo, path: dp.path, key: `${dp.repo}/${dp.path}` }
    const deleted =
      (await deleteFile(c.env, identity, rp, c.req.url, true)) ||
      (await deleteDirectory(c.env, identity, dp))
    return deleted ? c.json({ deleted }, 200) : fail(c, 404)
  },
)

export default api
