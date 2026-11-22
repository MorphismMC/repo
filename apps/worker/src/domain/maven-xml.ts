/**
 * Minimal, dependency-free handling of `maven-metadata.xml`. There is no DOM
 * in Workers; the metadata schema is fixed, so we generate XML deterministically
 * and parse back only the fields we need with targeted regexes.
 */

function escapeRe(s: string): string {
  return s.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
}

function escapeXml(s: string): string {
  return s.replaceAll(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[ch]!,
  )
}

/** `<name>value</name>` at `indent` levels of two spaces, value escaped. */
const el = (indent: number, name: string, value: string | number) =>
  `${'  '.repeat(indent)}<${name}>${escapeXml(String(value))}</${name}>`

/** `el` lines only when `value` is present — lets optional fields stay inline in the tree. */
const opt = (value: string | undefined, indent: number, name: string) =>
  value ? [el(indent, name, value)] : []

/** UTC `yyyyMMddHHmmss` as Maven writes it. */
export function mavenTimestamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return (
    `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}` +
    `${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`
  )
}

/** Natural-ish version ordering: digit runs compare numerically. */
export function compareVersions(a: string, b: string): number {
  const ta = a.match(/\d+|\D+/g) ?? []
  const tb = b.match(/\d+|\D+/g) ?? []
  for (let i = 0; i < Math.max(ta.length, tb.length); i++) {
    const x = ta[i]
    const y = tb[i]
    if (x === undefined) return -1
    if (y === undefined) return 1
    if (x === y) continue
    const nx = Number(x)
    const ny = Number(y)
    if (Number.isFinite(nx) && Number.isFinite(ny)) return nx - ny
    return x < y ? -1 : 1
  }
  return 0
}

export interface ArtifactMetadata {
  /** Absent in group-level (plugin prefix) metadata. */
  groupId?: string
  artifactId?: string
  versions: Set<string>
  latest?: string
  release?: string
}

/** First occurrence of each field — artifact-level metadata has no nested duplicates of these. */
export function parseArtifactMetadata(xml: string): ArtifactMetadata {
  const versions = new Set<string>()
  const block = /<versions>([\s\S]*?)<\/versions>/.exec(xml)?.[1] ?? ''
  for (const m of block.matchAll(/<version>([^<]+)<\/version>/g)) {
    const v = m[1]?.trim()
    if (v) versions.add(v)
  }
  const tag = (name: string) =>
    new RegExp(`<${name}>([^<]*)</${name}>`).exec(xml)?.[1]?.trim() || undefined
  return {
    groupId: tag('groupId'),
    artifactId: tag('artifactId'),
    versions,
    latest: tag('latest'),
    release: tag('release'),
  }
}

export function renderArtifactMetadata(
  groupId: string,
  artifactId: string,
  versions: Iterable<string>,
  now = mavenTimestamp(),
): string {
  const sorted = [...new Set(versions)].toSorted(compareVersions)
  const release = sorted.toReversed().find((v) => !v.endsWith('-SNAPSHOT'))
  const latest = sorted.at(-1)
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<metadata>',
    el(1, 'groupId', groupId),
    el(1, 'artifactId', artifactId),
    '  <versioning>',
    ...opt(latest, 2, 'latest'),
    ...opt(release, 2, 'release'),
    '    <versions>',
    ...sorted.map((v) => el(3, 'version', v)),
    '    </versions>',
    el(2, 'lastUpdated', now),
    '  </versioning>',
    '</metadata>',
    '',
  ].join('\n')
}

export interface ParsedArtifactFileName {
  classifier: string
  extension: string
  /** `1.0-20260315.073000-3` for unique snapshots, else the base version. */
  value: string
  timestamp?: string
  buildNumber?: number
}

/**
 * Parse `<artifact>-<version>[-<classifier>].<ext>` file names. For SNAPSHOT
 * directories both unique (`-<ts>-<build>`) and non-unique (`-SNAPSHOT`)
 * layouts are recognised. Returns null for unrelated files.
 */
export function parseArtifactFileName(
  fileName: string,
  artifactId: string,
  version: string,
): ParsedArtifactFileName | null {
  const base = version.endsWith('-SNAPSHOT') ? version.slice(0, -'-SNAPSHOT'.length) : version
  if (version.endsWith('-SNAPSHOT')) {
    const ts = new RegExp(
      `^${escapeRe(artifactId)}-${escapeRe(base)}-(\\d{8}\\.\\d{6})-(\\d+)(?:-(.*?))?\\.(\\S+)$`,
    ).exec(fileName)
    if (ts) {
      return {
        classifier: ts[3] ?? '',
        extension: ts[4]!,
        value: `${base}-${ts[1]}-${ts[2]}`,
        timestamp: ts[1],
        buildNumber: Number(ts[2]),
      }
    }
  }
  const plain = new RegExp(
    `^${escapeRe(artifactId)}-${escapeRe(version)}(?:-(.*?))?\\.(\\S+)$`,
  ).exec(fileName)
  if (plain) {
    return { classifier: plain[1] ?? '', extension: plain[2]!, value: version }
  }
  return null
}

export interface SnapshotVersionEntry {
  classifier: string
  extension: string
  value: string
  updated: string
}

/** Without timestamp/buildNumber the snapshot is non-unique and renders `<localCopy>`. */
export interface SnapshotState {
  timestamp?: string
  buildNumber?: number
  entries: SnapshotVersionEntry[]
}

export function renderSnapshotMetadata(
  groupId: string,
  artifactId: string,
  baseVersion: string,
  state: SnapshotState,
  now = mavenTimestamp(),
): string {
  const stamp =
    state.timestamp && state.buildNumber !== undefined
      ? [el(3, 'timestamp', state.timestamp), el(3, 'buildNumber', state.buildNumber)]
      : ['      <localCopy>true</localCopy>']
  const entries = state.entries
    .toSorted(
      (a, b) => a.classifier.localeCompare(b.classifier) || a.extension.localeCompare(b.extension),
    )
    .flatMap((e) => [
      '      <snapshotVersion>',
      ...opt(e.classifier, 4, 'classifier'),
      el(4, 'extension', e.extension),
      el(4, 'value', e.value),
      el(4, 'updated', e.updated),
      '      </snapshotVersion>',
    ])
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<metadata modelVersion="1.1.0">',
    el(1, 'groupId', groupId),
    el(1, 'artifactId', artifactId),
    el(1, 'version', baseVersion),
    '  <versioning>',
    '    <snapshot>',
    ...stamp,
    '    </snapshot>',
    '    <snapshotVersions>',
    ...entries,
    '    </snapshotVersions>',
    el(2, 'lastUpdated', now),
    '  </versioning>',
    '</metadata>',
    '',
  ].join('\n')
}
