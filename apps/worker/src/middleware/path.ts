import { parseRepoPath } from '@/domain/paths'
import { getRepo } from '@/app/repos'
import factory from '@/factory'
import { notFound } from '@/responses'

/** Split and normalise `{repo}/{path}` once for every Maven route. */
export const repoPath = factory.createMiddleware(async (c, next) => {
  const rp = parseRepoPath(c.req.path)
  if (!rp) return notFound()
  c.set('rp', rp)
  await next()
})

/**
 * Repository resolution stage: load the repo row (D1, cached). Stores null for
 * unknown names — the authorization stage decides whether that is a 404.
 */
export const resolveRepo = factory.createMiddleware(async (c, next) => {
  c.set('repo', await getRepo(c.env, c.get('rp').repo))
  await next()
})
