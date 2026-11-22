import type { Context } from 'hono'
import { routeAllowed, type RoutePermission, type TokenPermission } from 'contracts'
import { authorize } from '@/app/tokens'
import factory from '@/factory'
import { apiForbidden, apiUnauthorized, forbidden, notFound, unauthorized } from '@/responses'
import type { AppEnv, Identity } from '@/types'

/** Split on the FIRST colon only — secrets may contain colons. */
export function parseBasicAuth(
  header: string | null | undefined,
): { name: string; secret: string } | null {
  if (!header?.startsWith('Basic ')) return null
  try {
    const decoded = atob(header.slice(6))
    const i = decoded.indexOf(':')
    if (i <= 0) return null
    return { name: decoded.slice(0, i), secret: decoded.slice(i + 1) }
  } catch {
    return null
  }
}

const ANONYMOUS: Identity = { kind: 'anonymous' }

async function identify(c: Context<AppEnv>): Promise<Identity> {
  const creds = parseBasicAuth(c.req.header('Authorization'))
  const token = creds ? await authorize(c.env, creds.name, creds.secret) : null
  return token ? { kind: 'token', token } : ANONYMOUS
}

/**
 * Authentication stage: resolves the request's identity and stores it on the
 * context for repository resolution and authorization. Never rejects — absent
 * or invalid credentials yield the anonymous identity, which downstream
 * authorization may still allow (e.g. public reads).
 */
export const authenticate = factory.createMiddleware(async (c, next) => {
  c.set('identity', await identify(c))
  await next()
})

/**
 * Route-level authorization: consumes `identity` and `repo` from the earlier
 * stages. Rejection order keeps repo existence opaque on writes — identity and
 * route grants are checked before the missing-repo 404, so callers that would
 * fail anyway cannot probe which repos exist. Reads reveal existence (404) to
 * everyone, matching normal repository semantics.
 */
export const routePerm = (permission: RoutePermission) =>
  factory.createMiddleware(async (c, next) => {
    const identity = c.get('identity')
    const token = identity.kind === 'token' ? identity.token : null
    const repo = c.get('repo')
    const granted = () => !!token && routeAllowed(c.get('rp').key, token.routes, permission)

    if (permission === 'read') {
      if (!repo) return notFound()
      if (repo.visibility === 'private') {
        if (!token) return unauthorized()
        if (!granted()) return forbidden()
      }
      return next()
    }

    if (!token) return unauthorized()
    if (!granted()) return forbidden()
    if (!repo) return notFound()
    return next()
  })

/**
 * Token-level authorization for the /api management endpoints: an
 * authenticated token carrying any of `permissions`. Errors are JSON — the 401
 * keeps the Basic challenge header.
 */
export const tokenPerm = (...permissions: TokenPermission[]) =>
  factory.createMiddleware(async (c, next) => {
    const identity = c.get('identity')
    if (identity.kind !== 'token') return apiUnauthorized()
    if (!permissions.some((p) => identity.token.permissions.includes(p))) return apiForbidden()
    await next()
  })
