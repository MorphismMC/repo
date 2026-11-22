import { track } from '@/infra/tasks'

/**
 * The colo-local edge cache. Read structurally: test type-checks also load
 * lib.dom, whose CacheStorage has no `default`.
 */
export const edgeCache = (): Cache => (caches as unknown as { default: Cache }).default

/**
 * JSON values memoised in the edge cache under synthetic URLs. Every cache
 * failure degrades to a miss — the cache is never authoritative.
 */
export async function cacheGetJson<T>(url: string): Promise<T | null> {
  const res = await edgeCache()
    .match(url)
    .catch(() => {})
  return res ? ((await res.json().catch(() => null)) as T | null) : null
}

export function cachePutJson(url: string, value: unknown, ttlSeconds: number): void {
  if (ttlSeconds <= 0) return
  const res = Response.json(value, {
    headers: { 'Cache-Control': `public, max-age=${ttlSeconds}` },
  })
  track(
    edgeCache()
      .put(url, res)
      .catch(() => {}),
  )
}

/**
 * Best-effort eviction. `cache.delete` only clears the local PoP — freshness
 * elsewhere is bounded by each entry's TTL / `s-maxage`.
 */
export function evictUrl(url: string): void {
  track(
    edgeCache()
      .delete(url)
      .catch(() => {}),
  )
}
