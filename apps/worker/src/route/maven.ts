import {
  deleteFile,
  getArtifact,
  headArtifact,
  md5Mismatch,
  putArtifact,
  putText,
} from '@/app/artifacts'
import { getEffectiveSettings } from '@/app/settings'
import {
  contentTypeFor,
  fileExtension,
  isMavenMetadataChecksum,
  uploadTextLimit,
  WRITE_EXTENSIONS,
} from '@/domain/paths'
import factory from '@/factory'
import { edgeCache } from '@/infra/cache'
import { track } from '@/infra/tasks'
import { repoPath, resolveRepo, routePerm } from '@/middleware'
import {
  badRequest,
  cacheControlFor,
  conflict,
  created,
  forbidden,
  lengthRequired,
  noContent,
  notFound,
  payloadTooLarge,
} from '@/responses'

/**
 * Maven repository: GET/HEAD/PUT/DELETE `/{repo}/{path}`.
 *
 * Pipeline: authenticate (index.ts) → repoPath → resolveRepo → routePerm →
 * handler, so handlers run with the repo resolved and access granted.
 * `:repo` documents the URL shape only — the authoritative split/validation
 * is repoPath's parseRepoPath on the full path. Hono routes HEAD to GET.
 */
const maven = factory.createApp()

// ---- GET / HEAD ----

const unquote = (etag: string) => etag.trim().replace(/^W\//, '').replaceAll(/^"|"$/g, '')

/** 304 when `If-None-Match` / `If-Modified-Since` already cover the representation. */
function notModified(req: Request, headers: Headers): Response | null {
  const etag = headers.get('ETag') ?? ''
  const inm = req.headers.get('If-None-Match')
  const ims = Date.parse(req.headers.get('If-Modified-Since') ?? '')
  const hit = inm
    ? inm.split(',').some((t) => t.trim() === '*' || unquote(t) === unquote(etag))
    : Date.parse(headers.get('Last-Modified') ?? '') <= ims
  return hit ? new Response(null, { status: 304, headers: { ETag: etag } }) : null
}

maven.get('/:repo/*', repoPath, resolveRepo, routePerm('read'), async (c) => {
  const { key } = c.get('rp')
  const isPrivate = c.get('repo')!.visibility === 'private'
  const isHead = c.req.method === 'HEAD'

  // Private artifacts never touch the edge cache: shared downstream caches
  // must not see them, and a public→private flip must not serve stale copies.
  const cache = isHead || isPrivate ? null : edgeCache()
  const hit = await cache?.match(c.req.raw).catch(() => {})
  // Cache API responses have immutable headers — re-wrap so secureHeaders can mutate c.res.
  if (hit) return notModified(c.req.raw, hit.headers) ?? new Response(hit.body, hit)

  const obj = isHead ? await headArtifact(c.env, key) : await getArtifact(c.env, key)
  if (!obj) return notFound()
  const headers = new Headers({
    'Content-Type': obj.httpMetadata?.contentType ?? contentTypeFor(key),
    'Content-Length': String(obj.size),
    ETag: obj.httpEtag,
    'Last-Modified': obj.uploaded.toUTCString(),
    'Cache-Control': isPrivate ? 'private, no-cache' : cacheControlFor(key),
  })
  const nm = notModified(c.req.raw, headers)
  if (nm) return nm

  const res = new Response((obj as Partial<R2ObjectBody>).body ?? null, { headers })
  if (cache) track(cache.put(c.req.raw, res.clone()).catch(() => {}))
  return res
})

// ---- PUT ----

maven.put('/:repo/*', repoPath, resolveRepo, routePerm('write'), async (c) => {
  const { env } = c
  const rp = c.get('rp')
  const ext = fileExtension(rp.path)
  if (!WRITE_EXTENSIONS.has(ext)) return forbidden()

  const contentLength = c.req.header('Content-Length')
  if (contentLength == null) return lengthRequired()
  const size = Number(contentLength)
  if (!Number.isFinite(size) || size < 0) return badRequest()
  const settings = await getEffectiveSettings(env)
  if (size > settings.maxUploadBytes) return payloadTooLarge()

  // Metadata and checksums are small text, buffered for validation; artifacts
  // stream straight through to R2 — never buffered.
  const textLimit = uploadTextLimit(rp.path)
  if (textLimit === null) {
    const outcome = await putArtifact(
      env,
      c.get('identity'),
      rp,
      { body: c.req.raw.body, size, url: c.req.url },
      settings,
    )
    if (outcome === 'conflict') return conflict()
  } else {
    if (size > textLimit) return badRequest()
    // Server-owned metadata checksums: the resync rewrites both the XML and
    // its sidecars — accept client PUTs without storing them. Storing them
    // would race the rewrite and leave checksums describing the client's own
    // metadata render, which never byte-matches the server's.
    if (isMavenMetadataChecksum(rp.path)) return created()
    const body = await c.req.text()
    if (ext === 'md5' && (await md5Mismatch(env, rp.key, body))) return conflict()
    await putText(env, rp, body, c.req.url)
  }
  return created()
})

// ---- DELETE ----

maven.delete('/:repo/*', repoPath, resolveRepo, routePerm('delete'), async (c) => {
  const deleted = await deleteFile(c.env, c.get('identity'), c.get('rp'), c.req.url)
  return deleted ? noContent() : notFound()
})

export default maven
