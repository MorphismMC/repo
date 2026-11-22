import { listPages } from '@/infra/r2'
import { isCompanionPath, isMavenMetadataFile, type RepoPath } from './paths'
import {
  mavenTimestamp,
  parseArtifactFileName,
  parseArtifactMetadata,
  renderArtifactMetadata,
  renderSnapshotMetadata,
  type ParsedArtifactFileName,
  type SnapshotVersionEntry,
} from './maven-xml'
import { CHECKSUM_ALGOS, hashHex } from './checksum'

/**
 * Server-maintained `maven-metadata.xml`, at two levels:
 * - artifact `<g>/<a>/` — the `<versions>` list (one entry per version dir);
 * - snapshot `<g>/<a>/<v>-SNAPSHOT/` — the newest build's files.
 *
 * `merge` (after uploads) keeps versions the stored file already declares;
 * `rebuild` (after deletes) derives everything from storage and removes
 * metadata whose last entry is gone. Writes are etag-conditional and
 * retried, so concurrent publishers converge.
 */
type Mode = 'merge' | 'rebuild'

interface ArtifactDir {
  groupId: string
  artifactId: string
  /** R2 prefix `repo/<g>/<a>/` */
  dir: string
}

interface VersionDir extends ArtifactDir {
  version: string
  /** R2 prefix `repo/<g>/<a>/<v>/` */
  versionDir: string
}

/** `[...group, artifact]` — at least one group segment. */
function artifactDirOf(repo: string, segments: string[]): ArtifactDir | null {
  if (segments.length < 2) return null
  return {
    groupId: segments.slice(0, -1).join('.'),
    artifactId: segments.at(-1)!,
    dir: `${repo}/${segments.join('/')}/`,
  }
}

/** `[...group, artifact, version]`. */
function versionDirOf(repo: string, segments: string[]): VersionDir | null {
  const a = artifactDirOf(repo, segments.slice(0, -1))
  const version = segments.at(-1)
  return a && version ? { ...a, version, versionDir: `${a.dir}${version}/` } : null
}

/**
 * The version dir of an artifact file laid out as `<g>/<a>/<v>/<a>-<v>…` —
 * null for metadata, checksums, signatures and anything off the layout.
 */
function versionDirOfFile(rp: RepoPath): VersionDir | null {
  if (isCompanionPath(rp.path)) return null
  const segments = rp.path.split('/')
  const v = versionDirOf(rp.repo, segments.slice(0, -1))
  return v && parseArtifactFileName(segments.at(-1)!, v.artifactId, v.version) ? v : null
}

const isSnapshot = (version: string) => version.endsWith('-SNAPSHOT')

const SKIP = Symbol('skip')
const REMOVE = Symbol('remove')

/**
 * Rewrite `key` from its current content: `next` returns the new XML, SKIP
 * to leave it alone, or REMOVE to delete it with its checksums. A lost etag
 * race re-reads and retries.
 */
async function rewrite(
  bucket: R2Bucket,
  key: string,
  next: (current: string | null) => string | typeof SKIP | typeof REMOVE,
): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const cur = await bucket.get(key)
    const xml = next(cur ? await cur.text() : null)
    if (xml === SKIP) return
    if (xml === REMOVE) {
      await bucket.delete([key, ...CHECKSUM_ALGOS.map((algo) => `${key}.${algo}`)])
      return
    }
    const written = await bucket
      .put(key, xml, {
        httpMetadata: { contentType: 'application/xml' },
        onlyIf: cur ? { etagMatches: cur.etag } : { etagDoesNotMatch: '*' },
      })
      .catch(() => null)
    if (written) {
      const name = key.slice(key.lastIndexOf('/') + 1)
      await Promise.all(
        CHECKSUM_ALGOS.map(async (algo) =>
          bucket.put(`${key}.${algo}`, `${await hashHex(algo, xml)}  ${name}`, {
            httpMetadata: { contentType: 'text/plain' },
          }),
        ),
      )
      return
    }
  }
  console.error(`metadata rewrite lost the race 3x: ${key}`)
}

async function syncArtifact(env: Env, a: ArtifactDir, mode: Mode): Promise<void> {
  const listed: string[] = []
  for await (const page of listPages(env.ARTIFACTS, { prefix: a.dir, delimiter: '/' })) {
    for (const p of page.delimitedPrefixes) listed.push(p.slice(a.dir.length, -1))
  }
  await rewrite(env.ARTIFACTS, `${a.dir}maven-metadata.xml`, (current) => {
    const meta = current === null ? null : parseArtifactMetadata(current)
    // Only this artifact's own metadata is ours to maintain — group-level
    // (plugin) metadata or an unrelated parent directory stays untouched.
    if (meta && (meta.groupId !== a.groupId || meta.artifactId !== a.artifactId)) return SKIP
    if (mode === 'rebuild' && !meta) return SKIP
    const versions = new Set(listed)
    if (mode === 'merge') for (const v of meta?.versions ?? []) versions.add(v)
    if (versions.size === 0) return mode === 'rebuild' ? REMOVE : SKIP
    return renderArtifactMetadata(a.groupId, a.artifactId, versions)
  })
}

const newer = (a: ParsedArtifactFileName, b: ParsedArtifactFileName) =>
  a.timestamp! > b.timestamp! || (a.timestamp === b.timestamp && a.buildNumber! > b.buildNumber!)

/**
 * Advertise the newest timestamped build stored in the version dir; plain
 * `-SNAPSHOT` files (non-unique deploys) only when no build is stamped.
 */
async function syncSnapshot(env: Env, v: VersionDir, mode: Mode): Promise<void> {
  const files: { p: ParsedArtifactFileName; uploaded: Date }[] = []
  for await (const page of listPages(env.ARTIFACTS, { prefix: v.versionDir, delimiter: '/' })) {
    for (const o of page.objects) {
      const name = o.key.slice(v.versionDir.length)
      const p = isCompanionPath(name) ? null : parseArtifactFileName(name, v.artifactId, v.version)
      if (p) files.push({ p, uploaded: o.uploaded })
    }
  }
  let latest: ParsedArtifactFileName | undefined
  for (const { p } of files) if (p.timestamp && (!latest || newer(p, latest))) latest = p

  const entries = new Map<string, SnapshotVersionEntry>()
  for (const { p, uploaded } of files) {
    const current = latest
      ? p.timestamp === latest.timestamp && p.buildNumber === latest.buildNumber
      : !p.timestamp
    const id = `${p.classifier}:${p.extension}`
    if (!current || entries.has(id)) continue
    entries.set(id, {
      classifier: p.classifier,
      extension: p.extension,
      value: p.value,
      updated: mavenTimestamp(uploaded),
    })
  }

  await rewrite(env.ARTIFACTS, `${v.versionDir}maven-metadata.xml`, (current) => {
    if (entries.size === 0) return mode === 'rebuild' && current !== null ? REMOVE : SKIP
    return renderSnapshotMetadata(v.groupId, v.artifactId, v.version, {
      timestamp: latest?.timestamp,
      buildNumber: latest?.buildNumber,
      entries: [...entries.values()],
    })
  })
}

/**
 * After a successful PUT. Artifact files update their version's metadata; a
 * client-supplied `maven-metadata.xml` is regenerated as the union of what it
 * declares and what storage holds. Checksums/signatures change nothing.
 */
export async function syncAfterUpload(env: Env, rp: RepoPath): Promise<void> {
  if (isMavenMetadataFile(rp.path)) {
    const dir = rp.path.split('/').slice(0, -1)
    const v = versionDirOf(rp.repo, dir)
    if (v && isSnapshot(v.version)) return syncSnapshot(env, v, 'merge')
    const a = artifactDirOf(rp.repo, dir)
    if (a) await syncArtifact(env, a, 'merge')
    return
  }
  const v = versionDirOfFile(rp)
  if (!v) return
  if (isSnapshot(v.version)) await syncSnapshot(env, v, 'merge')
  await syncArtifact(env, v, 'merge')
}

/** Snapshot first — an emptied version dir must lose its metadata before the artifact level lists dirs. */
async function rebuildVersion(env: Env, v: VersionDir): Promise<void> {
  if (isSnapshot(v.version)) await syncSnapshot(env, v, 'rebuild')
  await syncArtifact(env, v, 'rebuild')
}

/** After deleting one file: drop what no longer exists from its version's metadata. */
export async function syncAfterFileDelete(env: Env, rp: RepoPath): Promise<void> {
  const v = versionDirOfFile(rp)
  if (v) await rebuildVersion(env, v)
}

/**
 * After deleting or pruning a directory `path` (repo-relative). Treated as a
 * version dir; for any other directory the ownership check in syncArtifact
 * makes this a no-op.
 */
export async function syncAfterDirDelete(env: Env, repo: string, path: string): Promise<void> {
  const v = versionDirOf(repo, path.split('/'))
  if (v) await rebuildVersion(env, v)
}
