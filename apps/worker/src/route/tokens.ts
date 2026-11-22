import { createRoute, z } from '@hono/zod-openapi'
import {
  generateSecret,
  ROUTE_PERMISSIONS,
  TOKEN_NAME_RE,
  TOKEN_PERMISSIONS,
  TOKEN_ROUTE_PATH_RE,
  TOKEN_TYPES,
} from 'contracts'
import { listAudit, recordAudit } from '@/app/audit'
import {
  createToken,
  deleteToken,
  getTokenByName,
  listTokens,
  purgeExpiredTokens,
  updateToken,
} from '@/app/tokens'
import { tokenPerm } from '@/middleware'
import { AUTH_ERRORS, createApi, ERRORS, fail, json } from './openapi'

const api = createApi()

const routeSchema = z.object({
  path: z.string().refine((p) => p === '*' || TOKEN_ROUTE_PATH_RE.test(p), {
    message: '* or [A-Za-z0-9._~+@*/-] chars',
  }),
  permissions: z.array(z.enum(ROUTE_PERMISSIONS)),
})

/** Accept epoch seconds or an ISO-8601 string; normalizes to epoch seconds. */
const expiresAtSchema = z.union([
  z
    .number()
    .positive()
    .transform((v) => Math.floor(v)),
  z
    .string()
    .refine((v) => !Number.isNaN(Date.parse(v)), { message: 'epoch seconds or ISO-8601 date' })
    .transform((v) => Math.floor(Date.parse(v) / 1000)),
  z.null(),
])

const tokenFields = {
  description: z.string().nullable().optional(),
  type: z.enum(TOKEN_TYPES).optional(),
  permissions: z.array(z.enum(TOKEN_PERMISSIONS)).optional(),
  routes: z.array(routeSchema).optional(),
  expiresAt: expiresAtSchema.optional(),
}

const createBodySchema = z
  .object({ name: z.string().regex(TOKEN_NAME_RE), ...tokenFields })
  .openapi('TokenCreate')

/** Omitted fields keep their stored value. */
const updateBodySchema = z
  .object({ ...tokenFields, rotateSecret: z.boolean().optional() })
  .openapi('TokenUpdate')

const tokenSchema = z
  .object({
    id: z.number(),
    name: z.string(),
    description: z.string().nullable(),
    type: z.enum(TOKEN_TYPES),
    permissions: z.array(z.enum(TOKEN_PERMISSIONS)),
    routes: z.array(
      z.object({ path: z.string(), permissions: z.array(z.enum(ROUTE_PERMISSIONS)) }),
    ),
    expiresAt: z.number().nullable(),
    createdAt: z.number(),
    lastUsedAt: z.number().nullable(),
    updatedAt: z.number(),
  })
  .openapi('Token')

const issuedTokenSchema = tokenSchema.extend({ secret: z.string() }).openapi('IssuedToken')

const auditEventSchema = z
  .object({
    id: z.number(),
    ts: z.number(),
    actor: z.string(),
    action: z.string(),
    target: z.string(),
    detail: z.record(z.string(), z.unknown()).nullable(),
  })
  .openapi('AuditEvent')

const body = <T extends z.ZodType>(schema: T) => ({
  body: { required: true, content: { 'application/json': { schema } } },
})

const TEMPORAL_NEEDS_EXPIRY = 'expiresAt required for temporal tokens'

const readers = tokenPerm('token:admin', 'token:read')
const admins = tokenPerm('token:admin')

api.openapi(
  createRoute({
    method: 'get',
    path: '/tokens',
    middleware: [readers] as const,
    responses: { 200: json(z.array(tokenSchema), 'All access tokens'), ...AUTH_ERRORS },
  }),
  async (c) => c.json(await listTokens(c.env), 200),
)

api.openapi(
  createRoute({
    method: 'get',
    path: '/tokens/{name}',
    middleware: [readers] as const,
    responses: { 200: json(tokenSchema, 'The token'), ...AUTH_ERRORS, ...ERRORS[404] },
  }),
  async (c) => {
    const token = await getTokenByName(c.env, c.req.param('name'))
    return token ? c.json(token, 200) : fail(c, 404)
  },
)

// Any valid token may inspect itself — no token:* permission required.
api.openapi(
  createRoute({
    method: 'get',
    path: '/me',
    responses: { 200: json(tokenSchema, 'The authenticated token'), ...ERRORS[401] },
  }),
  (c) => {
    const identity = c.get('identity')
    return identity.kind === 'token' ? c.json(identity.token, 200) : fail(c, 401)
  },
)

// Any valid token may rotate its own secret; the new one is returned exactly once.
api.openapi(
  createRoute({
    method: 'post',
    path: '/me/rotate',
    responses: {
      200: json(issuedTokenSchema, 'The token with its one-time new secret'),
      ...ERRORS[401],
    },
  }),
  async (c) => {
    const identity = c.get('identity')
    if (identity.kind !== 'token') return fail(c, 401)
    const secret = generateSecret()
    const token = await updateToken(c.env, identity.token.name, { secret })
    if (!token) return fail(c, 401)
    await recordAudit(c.env, { actor: identity, action: 'token.rotate', target: token.name })
    return c.json({ ...token, secret }, 200)
  },
)

api.openapi(
  createRoute({
    method: 'post',
    path: '/tokens/purge-expired',
    middleware: [admins] as const,
    responses: {
      200: json(z.object({ deleted: z.number() }), 'Count of already-expired tokens revoked'),
      ...AUTH_ERRORS,
    },
  }),
  async (c) => {
    const deleted = await purgeExpiredTokens(c.env)
    if (deleted > 0)
      await recordAudit(c.env, {
        actor: c.get('identity'),
        action: 'token.purge',
        target: 'tokens',
        detail: { deleted },
      })
    return c.json({ deleted }, 200)
  },
)

api.openapi(
  createRoute({
    method: 'post',
    path: '/tokens',
    request: body(createBodySchema),
    middleware: [admins] as const,
    responses: {
      201: json(issuedTokenSchema, 'Created token with its one-time secret'),
      ...ERRORS[400],
      ...AUTH_ERRORS,
      ...ERRORS[409],
    },
  }),
  async (c) => {
    const v = c.req.valid('json')
    if (v.type === 'temporal' && v.expiresAt == null) return fail(c, 400, TEMPORAL_NEEDS_EXPIRY)
    // Secrets are always server-issued — the plaintext leaves exactly once.
    const secret = generateSecret()
    const token = await createToken(c.env, { ...v, secret })
    if (!token) return fail(c, 409)
    await recordAudit(c.env, {
      actor: c.get('identity'),
      action: 'token.create',
      target: token.name,
    })
    return c.json({ ...token, secret }, 201)
  },
)

api.openapi(
  createRoute({
    method: 'put',
    path: '/tokens/{name}',
    request: body(updateBodySchema),
    middleware: [admins] as const,
    responses: {
      200: json(
        tokenSchema.extend({ secret: z.string().optional() }),
        'Updated token (with its new secret when rotated)',
      ),
      ...ERRORS[400],
      ...AUTH_ERRORS,
      ...ERRORS[404],
    },
  }),
  async (c) => {
    const name = c.req.param('name')
    const { rotateSecret, ...patch } = c.req.valid('json')
    const existing = await getTokenByName(c.env, name)
    if (!existing) return fail(c, 404)
    // Validate the merged result, not just the payload.
    const type = patch.type ?? existing.type
    const expiresAt = patch.expiresAt === undefined ? existing.expiresAt : patch.expiresAt
    if (type === 'temporal' && expiresAt == null) return fail(c, 400, TEMPORAL_NEEDS_EXPIRY)

    const secret = rotateSecret ? generateSecret() : undefined
    const token = await updateToken(c.env, name, { ...patch, secret })
    if (!token) return fail(c, 404)
    await recordAudit(c.env, {
      actor: c.get('identity'),
      action: 'token.update',
      target: name,
      detail: { rotated: !!secret },
    })
    return c.json(secret ? { ...token, secret } : token, 200)
  },
)

api.openapi(
  createRoute({
    method: 'delete',
    path: '/tokens/{name}',
    middleware: [admins] as const,
    responses: { 204: { description: 'Deleted' }, ...AUTH_ERRORS, ...ERRORS[404] },
  }),
  async (c) => {
    const name = c.req.param('name')
    if (!(await deleteToken(c.env, name))) return fail(c, 404)
    await recordAudit(c.env, { actor: c.get('identity'), action: 'token.delete', target: name })
    return c.body(null, 204)
  },
)

// Read-only audit feed — token:read is exactly the auditor persona.
api.openapi(
  createRoute({
    method: 'get',
    path: '/audit',
    request: {
      query: z.object({
        limit: z.coerce.number().int().min(1).max(200).default(50),
        before: z.coerce.number().int().positive().optional(),
      }),
    },
    middleware: [readers] as const,
    responses: {
      200: json(z.array(auditEventSchema), 'Newest-first audit events'),
      ...ERRORS[400],
      ...AUTH_ERRORS,
    },
  }),
  async (c) => {
    const { limit, before } = c.req.valid('query')
    c.header('Cache-Control', 'no-cache')
    return c.json(await listAudit(c.env, limit, before), 200)
  },
)

export default api
