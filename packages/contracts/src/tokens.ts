/**
 * Token rules shared by the worker routes and the SPA form — single source of
 * truth for validation constants and the permission/type vocabulary. Keep this
 * dependency-free (no zod) so the client bundle stays lean.
 */

export const TOKEN_NAME_RE = /^[A-Za-z0-9._-]{1,128}$/
export const TOKEN_ROUTE_PATH_RE = /^[A-Za-z0-9._~+@*/-]+$/

export const TOKEN_PERMISSIONS = ['token:admin', 'token:read', 'repo:admin'] as const
export const ROUTE_PERMISSIONS = ['read', 'write', 'delete'] as const
export const TOKEN_TYPES = ['persistent', 'temporal'] as const

/** Whole-system permissions — gate the admin APIs (token/repo management). */
export type TokenPermission = (typeof TOKEN_PERMISSIONS)[number]

/** Maven resource permissions — scoped to a route's path prefix. */
export type RoutePermission = (typeof ROUTE_PERMISSIONS)[number]

export type AccessTokenType = (typeof TOKEN_TYPES)[number]

export interface AccessRoute {
  path: string
  permissions: RoutePermission[]
}

/** 24 random bytes as base64url — secrets are always issued server-side, returned once. */
export function generateSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
}

/**
 * Union-allow semantics: a route grants a permission when its normalized prefix
 * matches the key AND the permission is listed. `*` matches everything. Pure —
 * shared by the worker middleware and the SPA's per-row affordances.
 */
export function routeAllowed(
  key: string,
  routes: AccessRoute[],
  permission: RoutePermission,
): boolean {
  return routes.some((r) => {
    if (!r.permissions.includes(permission)) return false
    if (r.path === '*') return true
    const prefix = r.path.endsWith('/') ? r.path : `${r.path}/`
    return key.startsWith(prefix)
  })
}
