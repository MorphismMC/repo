import { CHECKSUM_ALGOS } from './checksum'

export interface RepoPath {
  /** Repository name (first URL segment). */
  repo: string
  /** Path inside the repository, e.g. com/acme/app/1.0/app-1.0.jar */
  path: string
  /** R2 object key: `${repo}/${path}` */
  key: string
}

export interface DirPath {
  /** Repository name (first segment). */
  repo: string
  /** Path inside the repository, '' at the repo root. */
  path: string
  /** R2 listing prefix covering the directory: `${repo}/` or `${repo}/${path}/`. */
  prefix: string
}

const SEGMENT_RE = /^[A-Za-z0-9._~+@-]+$/

/** Split on `/`; null when any segment is empty, a dot segment, or outside the coordinate whitelist. */
function segmentsOf(raw: string): [string, ...string[]] | null {
  const segments = raw.split('/')
  const ok = segments.every((s) => s !== '.' && s !== '..' && SEGMENT_RE.test(s))
  return ok ? (segments as [string, ...string[]]) : null
}

/**
 * Parse `/{repo}/{path...}` from a URL pathname — percent-decoded here, so
 * encoded traversal is caught by the same segment rules. Null for anything
 * malformed or without a path below the repo.
 */
export function parseRepoPath(pathname: string): RepoPath | null {
  let decoded: string
  try {
    decoded = decodeURIComponent(pathname.replace(/^\/+/, ''))
  } catch {
    return null
  }
  const segments = segmentsOf(decoded)
  if (!segments || segments.length < 2) return null
  const [repo, ...rest] = segments
  const path = rest.join('/')
  return { repo, path, key: `${repo}/${path}` }
}

/**
 * Parse a browse path `<repo>[/<dir path>]` (already decoded, e.g. a query
 * param). Same segment rules as parseRepoPath, but the repo root alone is
 * allowed and surrounding slashes are tolerated.
 */
export function parseDirPath(input: string): DirPath | null {
  const segments = segmentsOf(input.replaceAll(/^\/+|\/+$/g, ''))
  if (!segments) return null
  const [repo, ...rest] = segments
  const path = rest.join('/')
  return { repo, path, prefix: path ? `${repo}/${path}/` : `${repo}/` }
}

/** Extensions a PUT may store — everything else is refused with 403. */
export const WRITE_EXTENSIONS = new Set([
  'jar',
  'pom',
  'xml',
  'module',
  'aar',
  'war',
  'ear',
  'zip',
  'tar',
  'gz',
  'klib',
  'asc',
  ...CHECKSUM_ALGOS,
])

const CHECKSUM_EXTENSIONS = new Set<string>(CHECKSUM_ALGOS)

export function fileExtension(path: string): string {
  const i = path.lastIndexOf('.')
  return i === -1 ? '' : path.slice(i + 1).toLowerCase()
}

export function isChecksumPath(path: string): boolean {
  return CHECKSUM_EXTENSIONS.has(fileExtension(path))
}

/** Checksums and signatures — files that only describe another file. */
export function isCompanionPath(path: string): boolean {
  return isChecksumPath(path) || fileExtension(path) === 'asc'
}

/** `maven-metadata.xml` itself, excluding its checksum companions. */
export function isMavenMetadataFile(path: string): boolean {
  return /(^|\/)maven-metadata\.xml$/.test(path)
}

const METADATA_CHECKSUM_RE = new RegExp(
  `(^|/)maven-metadata\\.xml\\.(${CHECKSUM_ALGOS.join('|')})$`,
)

/**
 * A checksum sidecar of `maven-metadata.xml` — server-owned: the metadata
 * resync rewrites both the XML and these files, so client PUTs of them are
 * accepted but discarded (their content describes the client's own render,
 * which never byte-matches the server's).
 */
export function isMavenMetadataChecksum(path: string): boolean {
  return METADATA_CHECKSUM_RE.test(path)
}

const MAX_METADATA_BYTES = 1 << 20
const MAX_CHECKSUM_BYTES = 4096

/** Byte cap for the small text uploads a PUT buffers for validation — null for binary artifacts. */
export function uploadTextLimit(path: string): number | null {
  return isMavenMetadataFile(path)
    ? MAX_METADATA_BYTES
    : isChecksumPath(path)
      ? MAX_CHECKSUM_BYTES
      : null
}

/** File inside a `-SNAPSHOT` version directory — redeployable by Maven convention. */
export function isSnapshotPath(path: string): boolean {
  return path.split('/').at(-2)?.endsWith('-SNAPSHOT') ?? false
}

const CONTENT_TYPES: Record<string, string> = {
  jar: 'application/java-archive',
  war: 'application/java-archive',
  ear: 'application/java-archive',
  pom: 'application/xml',
  xml: 'application/xml',
  module: 'application/json',
  aar: 'application/zip',
  zip: 'application/zip',
  md5: 'text/plain',
  sha1: 'text/plain',
  sha256: 'text/plain',
  sha512: 'text/plain',
  asc: 'text/plain',
}

export const contentTypeFor = (key: string): string =>
  CONTENT_TYPES[fileExtension(key)] ?? 'application/octet-stream'
