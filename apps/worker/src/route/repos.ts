import { createRoute, z } from '@hono/zod-openapi'
import { REPO_NAME_RE, REPO_VISIBILITIES } from 'contracts'
import { recordAudit } from '@/app/audit'
import {
  createRepo,
  deleteRepo,
  evictRepo,
  findRepo,
  getRepo,
  repoStats,
  setRepoVisibility,
} from '@/app/repos'
import { tokenPerm } from '@/middleware'
import { AUTH_ERRORS, createApi, ERRORS, fail, json, repositorySchema } from './openapi'

/** Repository management — every route requires repo:admin. */
const api = createApi()

const visibilitySchema = z.enum(REPO_VISIBILITIES)
const admins = tokenPerm('repo:admin')

const body = <T extends z.ZodType>(schema: T) => ({
  body: { required: true, content: { 'application/json': { schema } } },
})

api.openapi(
  createRoute({
    method: 'post',
    path: '/repositories',
    request: body(
      z
        .object({ name: z.string().regex(REPO_NAME_RE), visibility: visibilitySchema })
        .openapi('RepositoryCreate'),
    ),
    middleware: [admins] as const,
    responses: {
      201: json(repositorySchema, 'Created repository'),
      ...ERRORS[400],
      ...AUTH_ERRORS,
      ...ERRORS[409],
    },
  }),
  async (c) => {
    const repo = await createRepo(c.env, c.req.valid('json'))
    if (!repo) return fail(c, 409)
    evictRepo(repo.name) // a cached miss marker
    await recordAudit(c.env, {
      actor: c.get('identity'),
      action: 'repo.create',
      target: repo.name,
      detail: { visibility: repo.visibility },
    })
    return c.json(repo, 201)
  },
)

api.openapi(
  createRoute({
    method: 'put',
    path: '/repositories/{name}',
    request: body(z.object({ visibility: visibilitySchema }).openapi('RepositoryUpdate')),
    middleware: [admins] as const,
    responses: {
      200: json(repositorySchema, 'Updated repository'),
      ...ERRORS[400],
      ...AUTH_ERRORS,
      ...ERRORS[404],
    },
  }),
  async (c) => {
    const repo = await setRepoVisibility(c.env, c.req.param('name'), c.req.valid('json').visibility)
    if (!repo) return fail(c, 404)
    evictRepo(repo.name)
    await recordAudit(c.env, {
      actor: c.get('identity'),
      action: 'repo.visibility',
      target: repo.name,
      detail: { visibility: repo.visibility },
    })
    return c.json(repo, 200)
  },
)

api.openapi(
  createRoute({
    method: 'delete',
    path: '/repositories/{name}',
    middleware: [admins] as const,
    responses: {
      200: json(
        z.object({ name: z.string(), artifacts: z.number() }),
        'Deleted repository and its artifact count',
      ),
      ...AUTH_ERRORS,
      ...ERRORS[404],
    },
  }),
  async (c) => {
    const name = c.req.param('name')
    if (!(await findRepo(c.env, name))) return fail(c, 404)
    const artifacts = await deleteRepo(c.env, name)
    evictRepo(name)
    await recordAudit(c.env, {
      actor: c.get('identity'),
      action: 'repo.delete',
      target: name,
      detail: { artifacts },
    })
    return c.json({ name, artifacts }, 200)
  },
)

// Object count + total bytes for one repo — an O(objects) listing scan,
// cached five minutes server-side.
api.openapi(
  createRoute({
    method: 'get',
    path: '/repositories/{name}/stats',
    middleware: [admins] as const,
    responses: {
      200: json(
        z.object({ objects: z.number(), bytes: z.number() }).openapi('RepoStats'),
        'Artifact count and total size',
      ),
      ...AUTH_ERRORS,
      ...ERRORS[404],
    },
  }),
  async (c) => {
    const name = c.req.param('name')
    if (!(await getRepo(c.env, name))) return fail(c, 404)
    return c.json(await repoStats(c.env, name), 200)
  },
)

export default api
