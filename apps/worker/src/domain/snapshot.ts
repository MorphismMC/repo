/**
 * SNAPSHOT retention helpers. Timestamped snapshot files look like
 * `app-1.0.0-20231201.123456-7.jar`; the `YYYYMMDD.HHMMSS-BUILD` stamp sits
 * before the extension chain, so checksums and signatures fall into the same
 * build. Files without a stamp (maven-metadata.xml, non-unique
 * `app-1.0.0-SNAPSHOT.jar`) are never touched.
 */
const BUILD_STAMP = /-(\d{8}\.\d{6})-(\d+)(?=[-.])/

/** `key`'s parent dir when it is a `*-SNAPSHOT` version dir, else null. */
export function snapshotDirOf(key: string): string | null {
  const slash = key.lastIndexOf('/')
  const dir = key.slice(0, slash)
  return dir.endsWith('-SNAPSHOT') ? dir : null
}

/** Sortable stamp of a timestamped snapshot file name — zero-padded build number. */
export function buildStamp(fileName: string): string | null {
  const m = BUILD_STAMP.exec(fileName)
  return m ? `${m[1]}.${m[2]!.padStart(9, '0')}` : null
}

/** Every build past the newest `keep` per version dir, as dir → keys to delete. */
export function staleSnapshotKeys(keys: Iterable<string>, keep: number): Map<string, string[]> {
  const dirs = new Map<string, Map<string, string[]>>()
  for (const key of keys) {
    const dir = snapshotDirOf(key)
    const stamp = dir === null ? null : buildStamp(key.slice(dir.length + 1))
    if (dir === null || stamp === null) continue
    const builds = dirs.get(dir) ?? new Map<string, string[]>()
    builds.set(stamp, [...(builds.get(stamp) ?? []), key])
    dirs.set(dir, builds)
  }
  const stale = new Map<string, string[]>()
  for (const [dir, builds] of dirs) {
    if (builds.size <= keep) continue
    const doomed = [...builds.keys()].sort().reverse().slice(keep)
    stale.set(
      dir,
      doomed.flatMap((stamp) => builds.get(stamp)!),
    )
  }
  return stale
}
