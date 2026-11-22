import type { BrowseEntry, RepoVisibility } from '@/api/types'

interface ArtifactMetadata {
  groupId: string
  artifactId: string
  release?: string
  latest?: string
  /** <version> elements in document order. */
  versions: string[]
}

export type DetailsInfo =
  | { kind: 'repository'; repo: string; visibility: RepoVisibility }
  | {
      kind: 'artifact'
      repo: string
      visibility: RepoVisibility
      groupId: string
      artifactId: string
      version: string
    }

export interface DetailsInput {
  repo: string
  /** Repo-relative directory path ('' at repo root). */
  path: string
  entries: BrowseEntry[]
  visibility: RepoVisibility
  /** GET /<key> as text; may reject (missing file, abort, network). */
  fetchText: (key: string) => Promise<string>
}

/** Parsed metadata cached per URL for the session. */
const metadataCache = new Map<string, Promise<ArtifactMetadata | null>>()

export function clearDetailsCache(): void {
  metadataCache.clear()
}

/** Parses artifact-level maven-metadata.xml; malformed XML → null. */
export function parseArtifactMetadata(xml: string): ArtifactMetadata | null {
  const doc = new DOMParser().parseFromString(xml, 'text/xml')
  if (doc.querySelector('parsererror')) return null
  const groupId = doc.querySelector('metadata > groupId')?.textContent?.trim()
  const artifactId = doc.querySelector('metadata > artifactId')?.textContent?.trim()
  if (!groupId || !artifactId) return null
  const versioning = doc.querySelector('metadata > versioning')
  const versions = [...(versioning?.querySelectorAll('versions > version') ?? [])]
    .map((v) => v.textContent?.trim() ?? '')
    .filter((v) => v.length > 0)
  const pick = (tag: string): string | undefined => {
    const v = versioning?.querySelector(tag)?.textContent?.trim()
    return v ? v : undefined
  }
  return { groupId, artifactId, versions, release: pick('release'), latest: pick('latest') }
}

/** Successful parses are cached; failures (incl. aborted navigations) are retried next time. */
function fetchMetadata(
  fetchText: DetailsInput['fetchText'],
  key: string,
): Promise<ArtifactMetadata | null> {
  let pending = metadataCache.get(key)
  if (!pending) {
    pending = fetchText(key)
      .then(parseArtifactMetadata)
      .catch(() => null)
      .then((meta) => {
        if (!meta) metadataCache.delete(key)
        return meta
      })
    metadataCache.set(key, pending)
  }
  return pending
}

const hasFile = (entries: BrowseEntry[], name: string): boolean =>
  entries.some((e) => e.type === 'file' && e.name === name)

/**
 * Decides what the details card describes, in order:
 * 1. the listing contains maven-metadata.xml → artifact details
 *    (version = release, else latest, else last <version>);
 * 2. ≥3 path segments below the repo → parent's maven-metadata.xml,
 *    version = current segment;
 * 3. the listing has `<artifact>-<version>.pom` (snapshots:
 *    `<artifact>-<version minus -SNAPSHOT>-*.pom`) → derive GAV from the path;
 * 4. otherwise → repository details.
 */
export async function resolveDetails(input: DetailsInput): Promise<DetailsInfo> {
  const { repo, path, entries, visibility, fetchText } = input
  const segments = path ? path.split('/') : []

  if (segments.length > 0 && hasFile(entries, 'maven-metadata.xml')) {
    const meta = await fetchMetadata(fetchText, `${repo}/${path}/maven-metadata.xml`)
    if (meta) {
      const version = meta.release ?? meta.latest ?? meta.versions.at(-1)
      if (version) {
        return {
          kind: 'artifact',
          repo,
          visibility,
          groupId: meta.groupId,
          artifactId: meta.artifactId,
          version,
        }
      }
    }
  }

  if (segments.length >= 3) {
    const parentPath = segments.slice(0, -1).join('/')
    const meta = await fetchMetadata(fetchText, `${repo}/${parentPath}/maven-metadata.xml`)
    if (meta) {
      return {
        kind: 'artifact',
        repo,
        visibility,
        groupId: meta.groupId,
        artifactId: meta.artifactId,
        version: segments.at(-1) ?? '',
      }
    }
  }

  if (segments.length >= 3) {
    const version = segments.at(-1) ?? ''
    const artifactId = segments.at(-2) ?? ''
    const groupId = segments.slice(0, -2).join('.')
    const snapshot = version.endsWith('-SNAPSHOT')
    const stem = snapshot ? version.slice(0, -'-SNAPSHOT'.length) : version
    const hasPom = entries.some(
      (e) =>
        e.type === 'file' &&
        e.name.endsWith('.pom') &&
        (snapshot
          ? e.name.startsWith(`${artifactId}-${stem}-`)
          : e.name === `${artifactId}-${version}.pom`),
    )
    if (hasPom && groupId && artifactId && version) {
      return { kind: 'artifact', repo, visibility, groupId, artifactId, version }
    }
  }

  return { kind: 'repository', repo, visibility }
}
