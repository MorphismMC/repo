/**
 * Repository rules shared by the worker routes and the SPA forms — single
 * source of truth for validation constants and the visibility vocabulary.
 * Keep this dependency-free (no zod) so the client bundle stays lean.
 */

/**
 * Maven-safe repository names: the name is the first URL path segment in
 * `/{repo}/{group-path}/...`, so it must be a clean single segment — lowercase
 * ASCII alnum at both ends, `._-` allowed inside (Maven convention).
 */
export const REPO_NAME_RE = /^[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?$/

export const REPO_VISIBILITIES = ['public', 'private'] as const
export type RepoVisibility = (typeof REPO_VISIBILITIES)[number]
