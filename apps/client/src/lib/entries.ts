import type { BrowseEntry } from '@/api/types'

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/**
 * Directories first, then files. Natural (numeric-aware) ordering by default;
 * with newestFirst, directories sort in reverse natural order and files by
 * lastModified descending.
 */
export function sortEntries<T extends BrowseEntry>(entries: T[], newestFirst: boolean): T[] {
  const directories = entries.filter(
    (e): e is Extract<T, { type: 'directory' }> => e.type === 'directory',
  )
  const files = entries.filter((e): e is Extract<T, { type: 'file' }> => e.type === 'file')
  if (newestFirst) {
    directories.sort((a, b) => collator.compare(b.name, a.name))
    files.sort((a, b) => b.lastModified - a.lastModified || collator.compare(a.name, b.name))
  } else {
    directories.sort((a, b) => collator.compare(a.name, b.name))
    files.sort((a, b) => collator.compare(a.name, b.name))
  }
  return [...directories, ...files]
}

const HASH_RE = /\.(?:md5|sha1|sha256|sha512|asc)$/i

export function isHashFile(name: string): boolean {
  return HASH_RE.test(name)
}

/** Applies the "display hash files" preference — hash files are hidden when off. */
export function visibleEntries<T extends BrowseEntry>(entries: T[], showHash: boolean): T[] {
  if (showHash) return entries
  return entries.filter((e) => e.type === 'directory' || !isHashFile(e.name))
}
