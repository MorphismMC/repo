import { CHECKSUM_ALGOS, checksumTee, digestHex, firstHexToken } from '@/domain/checksum'
import { syncAfterDirDelete, syncAfterFileDelete, syncAfterUpload } from '@/domain/metadata'
import { contentTypeFor, isSnapshotPath, type DirPath, type RepoPath } from '@/domain/paths'
import { evictUrl } from '@/infra/cache'
import { deleteByPrefix, listPages } from '@/infra/r2'
import { defer } from '@/infra/tasks'
import type { Identity } from '@/types'
import { recordAudit } from './audit'

/**
 * Artifact storage service shared by the Maven wire routes and the browse
 * API: object reads, deploy writes (checksum tee, overwrite guard, audit,
 * edge eviction, background metadata resync) and deletion. Handlers keep
 * request validation and response shaping; storage orchestration lives here.
 */

export const getArtifact = (env: Env, key: string) => env.ARTIFACTS.get(key)
export const headArtifact = (env: Env, key: string) => env.ARTIFACTS.head(key)

/** `.sha1`, `.asc`, `.asc.sha1`, … appended to a file name. */
const COMPANION_SUFFIX_RE = new RegExp(`^(\\.(${[...CHECKSUM_ALGOS, 'asc'].join('|')}))+$`)

/**
 * Store an artifact body. Release immutability: a non-SNAPSHOT path that
 * already exists conflicts (sidecars always land; check-then-put is
 * best-effort, like the rest of the pipeline). The body streams straight to
 * R2 — never buffered. With generateChecksums it is teed through the digest
 * streams and the four companions are written in waitUntil — later
 * client-side checksum PUTs just overwrite them with the same content.
 */
export async function putArtifact(
  env: Env,
  actor: Identity,
  rp: RepoPath,
  upload: { body: ReadableStream | null; size: number; url: string },
  settings: { allowOverwrite: boolean; generateChecksums: boolean },
): Promise<'created' | 'conflict'> {
  const { body, size, url } = upload
  if (!settings.allowOverwrite && !isSnapshotPath(rp.path) && (await env.ARTIFACTS.head(rp.key)))
    return 'conflict'
  const hasher = settings.generateChecksums ? checksumTee(size) : null
  const data: ReadableStream | string = hasher && body !== null ? hasher.readable : (body ?? '')
  const pumpDone = hasher && body !== null ? hasher.pump(body) : null
  await Promise.all([
    env.ARTIFACTS.put(rp.key, data, { httpMetadata: { contentType: contentTypeFor(rp.key) } }),
    pumpDone,
  ])
  if (hasher) {
    const name = rp.key.slice(rp.key.lastIndexOf('/') + 1)
    const digests = await hasher.digests()
    defer(
      'checksum generation failed',
      Promise.all(
        CHECKSUM_ALGOS.map((algo) =>
          env.ARTIFACTS.put(`${rp.key}.${algo}`, `${digests[algo]}  ${name}`, {
            httpMetadata: { contentType: 'text/plain' },
          }),
        ),
      ),
    )
  }
  // One audit row per artifact — checksum/metadata PUTs are side-effects of
  // the same deploy and would just spam the feed.
  await recordAudit(env, {
    actor,
    action: 'artifact.put',
    target: rp.key,
    detail: { bytes: size },
  })
  evictUrl(url)
  defer('metadata sync failed', syncAfterUpload(env, rp))
  return 'created'
}

/** Store a small text object (metadata, checksum file): put, evict, resync. */
export async function putText(env: Env, rp: RepoPath, body: string, url: string): Promise<void> {
  await env.ARTIFACTS.put(rp.key, body, {
    httpMetadata: { contentType: contentTypeFor(rp.key) },
  })
  evictUrl(url)
  defer('metadata sync failed', syncAfterUpload(env, rp))
}

/**
 * Verify an uploaded `.md5` against the target object's digest — streamed,
 * never buffered. Tolerates what it cannot prove: a target that has not
 * arrived yet is stored blind.
 */
export async function md5Mismatch(env: Env, key: string, body: string): Promise<boolean> {
  const claimed = firstHexToken(body)
  if (!claimed) return true
  const target = await env.ARTIFACTS.get(key.slice(0, -'.md5'.length))
  if (!target) return false
  const actual = await digestHex('md5', target.body as ReadableStream<Uint8Array>)
  return actual !== claimed
}

/**
 * Delete one stored file. With `withCompanions`, its checksum/signature files
 * go too — the browser hides them, and leftovers would keep a version alive.
 */
export async function deleteFile(
  env: Env,
  actor: Identity,
  rp: RepoPath,
  origin: string,
  withCompanions = false,
): Promise<number> {
  if (!(await env.ARTIFACTS.head(rp.key))) return 0
  const keys = [rp.key]
  if (withCompanions) {
    for await (const page of listPages(env.ARTIFACTS, { prefix: `${rp.key}.` })) {
      for (const o of page.objects) {
        if (COMPANION_SUFFIX_RE.test(o.key.slice(rp.key.length))) keys.push(o.key)
      }
    }
  }
  await env.ARTIFACTS.delete(keys)
  for (const key of keys) evictUrl(new URL(`/${key}`, origin).href)
  await recordAudit(env, { actor, action: 'artifact.delete', target: rp.key })
  defer('metadata resync failed', syncAfterFileDelete(env, rp))
  return keys.length
}

/**
 * Delete every object under a directory — a Maven un-release of that subtree.
 * No per-key eviction: Cache API calls share the subrequest quota, and the
 * cached copies are immutable releases or short-`s-maxage` snapshots anyway.
 */
export async function deleteDirectory(env: Env, actor: Identity, dp: DirPath): Promise<number> {
  const deleted = await deleteByPrefix(env.ARTIFACTS, dp.prefix)
  if (deleted === 0) return 0
  await recordAudit(env, {
    actor,
    action: 'artifact.delete',
    target: dp.prefix,
    detail: { deleted },
  })
  defer('metadata resync failed', syncAfterDirDelete(env, dp.repo, dp.path))
  return deleted
}
