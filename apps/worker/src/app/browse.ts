import { routeAllowed, type AccessRoute, type BrowseEntry } from 'contracts'
import type { DirPath } from '@/domain/paths'
import { listPages } from '@/infra/r2'
import { readScope, type ReadScope } from './tokens'

/** Listing pages per browse request — beyond this the result is marked truncated. */
const MAX_LIST_PAGES = 10

/**
 * One directory listing: the immediate children of `dp.prefix` filtered by
 * what the caller's read routes cover — a directory shows when any read grant
 * nests beneath it, a file when a grant covers its key. At most
 * MAX_LIST_PAGES of R2 listing; beyond that the result is `truncated`.
 */
export async function listDir(
  env: Env,
  dp: DirPath,
  scope: ReadScope,
  routes: AccessRoute[],
): Promise<{ dirs: string[]; files: BrowseEntry[]; truncated: boolean }> {
  const dirs = new Set<string>()
  const files: BrowseEntry[] = []
  let pages = 0
  let truncated = false
  for await (const page of listPages(env.ARTIFACTS, { prefix: dp.prefix, delimiter: '/' })) {
    for (const p of page.delimitedPrefixes) {
      const name = p.slice(dp.prefix.length, -1)
      if (name && (scope === 'full' || readScope(p, routes) !== 'none')) dirs.add(name)
    }
    for (const o of page.objects) {
      const name = o.key.slice(dp.prefix.length)
      if (name && (scope === 'full' || routeAllowed(o.key, routes, 'read'))) {
        files.push({
          type: 'file',
          name,
          size: o.size,
          lastModified: Math.floor(o.uploaded.getTime() / 1000),
        })
      }
    }
    if (++pages === MAX_LIST_PAGES) {
      truncated = page.truncated
      break
    }
  }
  return { dirs: [...dirs], files, truncated }
}
