import { eq } from 'drizzle-orm'
import type { Repository, RepoStats, RepoVisibility } from 'contracts'
import { cacheGetJson, cachePutJson, evictUrl } from '@/infra/cache'
import { getDb } from '@/infra/db'
import { deleteByPrefix, listPages } from '@/infra/r2'
import { repositories } from '@/infra/schema'

const COLUMNS = {
  name: repositories.name,
  visibility: repositories.visibility,
  createdAt: repositories.createdAt,
}

/** All repositories sorted by name — callers filter visibility themselves. */
export function listRepos(env: Env): Promise<Repository[]> {
  return getDb(env.DB).select(COLUMNS).from(repositories).orderBy(repositories.name).all()
}

/** Uncached lookup — for admin writes that must see their own changes. */
export async function findRepo(env: Env, name: string): Promise<Repository | null> {
  const row = await getDb(env.DB)
    .select(COLUMNS)
    .from(repositories)
    .where(eq(repositories.name, name))
    .get()
  return row ?? null
}

const REPO_CACHE_BASE = 'https://repo-cache.internal/r/'
const REPO_CACHE_TTL = 60

/**
 * Hot-path lookup for every Maven/browse request, cached for a minute —
 * misses are cached too so 404 scans don't hammer D1.
 */
export async function getRepo(env: Env, name: string): Promise<Repository | null> {
  const cacheKey = REPO_CACHE_BASE + name
  const cached = await cacheGetJson<Repository | { missing: true }>(cacheKey)
  if (cached) return 'missing' in cached ? null : cached

  const repo = await findRepo(env, name)
  cachePutJson(cacheKey, repo ?? { missing: true }, REPO_CACHE_TTL)
  return repo
}

/**
 * Drop the cached entry after a mutation. `cache.delete` only clears this
 * PoP — the 60s TTL still bounds staleness elsewhere.
 */
export function evictRepo(name: string): void {
  evictUrl(REPO_CACHE_BASE + name)
}

/** Null when the name is taken. */
export async function createRepo(
  env: Env,
  input: { name: string; visibility: RepoVisibility },
): Promise<Repository | null> {
  const row = await getDb(env.DB)
    .insert(repositories)
    .values(input)
    .onConflictDoNothing()
    .returning(COLUMNS)
    .get()
  return row ?? null
}

/** Null when the repository does not exist. */
export async function setRepoVisibility(
  env: Env,
  name: string,
  visibility: RepoVisibility,
): Promise<Repository | null> {
  const row = await getDb(env.DB)
    .update(repositories)
    .set({ visibility })
    .where(eq(repositories.name, name))
    .returning(COLUMNS)
    .get()
  return row ?? null
}

/**
 * Delete a repository and everything under its prefix. R2 sweeps before the
 * row so a mid-sweep failure leaves a visible, retryable repository rather
 * than orphaned storage. Returns the removed object count.
 */
export async function deleteRepo(env: Env, name: string): Promise<number> {
  const artifacts = await deleteByPrefix(env.ARTIFACTS, `${name}/`)
  await getDb(env.DB).delete(repositories).where(eq(repositories.name, name)).run()
  return artifacts
}

const STATS_CACHE_BASE = 'https://repo-cache.internal/stats/'
const STATS_CACHE_TTL = 300

/**
 * Full-prefix object count + byte sum. A listing scan is O(objects), so the
 * result is cached for five minutes — stats are for orientation, not billing.
 */
export async function repoStats(env: Env, name: string): Promise<RepoStats> {
  const cacheKey = STATS_CACHE_BASE + name
  const cached = await cacheGetJson<RepoStats>(cacheKey)
  if (cached) return cached

  const stats: RepoStats = { objects: 0, bytes: 0 }
  for await (const page of listPages(env.ARTIFACTS, { prefix: `${name}/` })) {
    stats.objects += page.objects.length
    for (const o of page.objects) stats.bytes += o.size
  }
  cachePutJson(cacheKey, stats, STATS_CACHE_TTL)
  return stats
}
