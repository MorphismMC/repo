import { describe, expect, it } from 'vitest'

import type { BrowseEntry } from '@/api/types'
import { isHashFile, sortEntries, visibleEntries } from './entries'

const dir = (name: string): BrowseEntry => ({ type: 'directory', name })
const file = (name: string, lastModified = 0): BrowseEntry => ({
  type: 'file',
  name,
  size: 1,
  lastModified,
})

describe('sortEntries', () => {
  it('sorts directories first, then files, naturally', () => {
    const entries = [file('b.txt'), dir('v10'), dir('v2'), file('a10.txt'), file('a2.txt')]
    expect(sortEntries(entries, false).map((e) => e.name)).toStrictEqual([
      'v2',
      'v10',
      'a2.txt',
      'a10.txt',
      'b.txt',
    ])
  })

  it('newestFirst reverses directory order and sorts files by lastModified', () => {
    const entries = [
      dir('2.2.0'),
      dir('2.10.0'),
      dir('2.3.0'),
      file('old.jar', 100),
      file('new.jar', 300),
      file('mid.jar', 200),
    ]
    expect(sortEntries(entries, true).map((e) => e.name)).toStrictEqual([
      '2.10.0',
      '2.3.0',
      '2.2.0',
      'new.jar',
      'mid.jar',
      'old.jar',
    ])
  })
})

describe('hash files', () => {
  it('detects checksum and signature extensions', () => {
    expect(isHashFile('app-1.0.jar.sha1')).toBeTruthy()
    expect(isHashFile('app-1.0.jar.md5')).toBeTruthy()
    expect(isHashFile('app-1.0.jar.sha256')).toBeTruthy()
    expect(isHashFile('app-1.0.jar.sha512')).toBeTruthy()
    expect(isHashFile('app-1.0.jar.asc')).toBeTruthy()
    expect(isHashFile('maven-metadata.xml.sha1')).toBeTruthy()
    expect(isHashFile('app-1.0.jar')).toBeFalsy()
    expect(isHashFile('sha1notes.txt')).toBeFalsy()
  })

  it('visibleEntries hides hash files when showHash is off', () => {
    const entries = [
      dir('com'),
      file('app.jar'),
      file('app.jar.sha1'),
      file('maven-metadata.xml.sha256'),
    ]
    expect(visibleEntries(entries, false).map((e) => e.name)).toStrictEqual(['com', 'app.jar'])
    expect(visibleEntries(entries, true)).toHaveLength(4)
  })
})
