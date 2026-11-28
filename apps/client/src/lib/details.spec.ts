import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { BrowseEntry } from '@/api/types'
import {
  clearDetailsCache,
  parseArtifactMetadata,
  resolveDetails,
  type DetailsInput,
} from './details'

const dir = (name: string): BrowseEntry => ({ type: 'directory', name })
const file = (name: string): BrowseEntry => ({ type: 'file', name, size: 1, lastModified: 0 })

const META_XML = [
  '<metadata>',
  '<groupId>com.example</groupId>',
  '<artifactId>lumen-core</artifactId>',
  '<versioning>',
  '<release>2.3.0</release>',
  '<latest>2.3.0</latest>',
  '<versions><version>2.2.0</version><version>2.3.0</version></versions>',
  '</versioning>',
  '</metadata>',
].join('')

function input(over: Partial<DetailsInput> = {}): DetailsInput {
  return {
    repo: 'releases',
    path: '',
    entries: [],
    visibility: 'public',
    fetchText: vi.fn<DetailsInput['fetchText']>(async () => {
      throw new Error('404')
    }),
    ...over,
  }
}

beforeEach(() => {
  clearDetailsCache()
})

describe('parseArtifactMetadata', () => {
  it('parses group/artifact/versioning', () => {
    const meta = parseArtifactMetadata(META_XML)
    expect(meta).toStrictEqual({
      groupId: 'com.example',
      artifactId: 'lumen-core',
      release: '2.3.0',
      latest: '2.3.0',
      versions: ['2.2.0', '2.3.0'],
    })
  })

  it('returns null for malformed XML', () => {
    expect(parseArtifactMetadata('<metadata><groupId>unclosed')).toBeNull()
    expect(parseArtifactMetadata('not xml at all <<<')).toBeNull()
  })

  it('returns null when groupId or artifactId missing', () => {
    expect(parseArtifactMetadata('<metadata><artifactId>x</artifactId></metadata>')).toBeNull()
    expect(parseArtifactMetadata('<metadata><groupId>g</groupId></metadata>')).toBeNull()
  })
})

describe('resolveDetails', () => {
  it('rule 1: listing maven-metadata.xml → artifact details (release version)', async () => {
    const fetchText = vi.fn<DetailsInput['fetchText']>(async () => META_XML)
    const info = await resolveDetails(
      input({
        path: 'com/example/lumen-core',
        entries: [dir('2.2.0'), dir('2.3.0'), file('maven-metadata.xml')],
        fetchText,
      }),
    )
    expect(fetchText).toHaveBeenCalledWith('releases/com/example/lumen-core/maven-metadata.xml')
    expect(info).toStrictEqual({
      kind: 'artifact',
      repo: 'releases',
      visibility: 'public',
      groupId: 'com.example',
      artifactId: 'lumen-core',
      version: '2.3.0',
    })
  })

  it('rule 1 falls back to latest, then last <version>', async () => {
    const noRelease = META_XML.replace('<release>2.3.0</release>', '')
    const fetchText = vi.fn<DetailsInput['fetchText']>(async () => noRelease)
    const info = await resolveDetails(
      input({
        path: 'com/example/lumen-core',
        entries: [file('maven-metadata.xml')],
        fetchText,
      }),
    )
    expect(info.kind === 'artifact' && info.version).toBe('2.3.0')

    const noLatest = noRelease.replace('<latest>2.3.0</latest>', '')
    const fetchText2 = vi.fn<DetailsInput['fetchText']>(async () => noLatest)
    const info2 = await resolveDetails(
      input({
        path: 'com/example/lumen-core',
        entries: [file('maven-metadata.xml')],
        fetchText: fetchText2,
      }),
    )
    expect(info2.kind === 'artifact' && info2.version).toBe('2.3.0')
  })

  it('rule 1: malformed metadata falls through to repository details', async () => {
    const info = await resolveDetails(
      input({
        path: 'com/example/lumen-core',
        entries: [file('maven-metadata.xml'), dir('2.3.0')],
        fetchText: vi.fn<DetailsInput['fetchText']>(async () => '<broken'),
      }),
    )
    expect(info).toStrictEqual({ kind: 'repository', repo: 'releases', visibility: 'public' })
  })

  it('rule 2: ≥3 segments → parent metadata, version = current segment', async () => {
    const fetchText = vi.fn<DetailsInput['fetchText']>(async (key: string) =>
      key === 'releases/com/example/lumen-core/maven-metadata.xml'
        ? META_XML
        : Promise.reject(new Error('404')),
    )
    const info = await resolveDetails(
      input({
        path: 'com/example/lumen-core/2.3.0',
        entries: [file('lumen-core-2.3.0.jar'), file('lumen-core-2.3.0.pom')],
        fetchText,
      }),
    )
    expect(info).toStrictEqual({
      kind: 'artifact',
      repo: 'releases',
      visibility: 'public',
      groupId: 'com.example',
      artifactId: 'lumen-core',
      version: '2.3.0',
    })
  })

  it('rule 3: POM fallback derives GAV from the path', async () => {
    const info = await resolveDetails(
      input({
        path: 'com/example/lumen-core/2.3.0',
        entries: [file('lumen-core-2.3.0.jar'), file('lumen-core-2.3.0.pom')],
      }),
    )
    expect(info).toStrictEqual({
      kind: 'artifact',
      repo: 'releases',
      visibility: 'public',
      groupId: 'com.example',
      artifactId: 'lumen-core',
      version: '2.3.0',
    })
  })

  it('rule 3: snapshot POM wildcard', async () => {
    const info = await resolveDetails(
      input({
        repo: 'snapshots',
        path: 'com/example/lumen-core/2.4.0-SNAPSHOT',
        entries: [
          file('lumen-core-2.4.0-20260315.073000-3.jar'),
          file('lumen-core-2.4.0-20260315.073000-3.pom'),
        ],
      }),
    )
    expect(info).toStrictEqual({
      kind: 'artifact',
      repo: 'snapshots',
      visibility: 'public',
      groupId: 'com.example',
      artifactId: 'lumen-core',
      version: '2.4.0-SNAPSHOT',
    })
  })

  it('rule 3 does not fire without the matching POM', async () => {
    const info = await resolveDetails(
      input({
        path: 'com/example/lumen-core/2.3.0',
        entries: [file('lumen-core-2.3.0.jar'), file('other-2.3.0.pom')],
      }),
    )
    expect(info.kind).toBe('repository')
  })

  it('rule 4: shallow paths → repository details', async () => {
    const info = await resolveDetails(input({ path: 'com/example', entries: [dir('lumen-core')] }))
    expect(info).toStrictEqual({ kind: 'repository', repo: 'releases', visibility: 'public' })

    const root = await resolveDetails(input({ path: '', entries: [dir('com')] }))
    expect(root).toStrictEqual({ kind: 'repository', repo: 'releases', visibility: 'public' })
  })

  it('caches parsed metadata per URL', async () => {
    const fetchText = vi.fn<DetailsInput['fetchText']>(async () => META_XML)
    const args = input({
      path: 'com/example/lumen-core',
      entries: [file('maven-metadata.xml')],
      fetchText,
    })
    await resolveDetails(args)
    await resolveDetails(args)
    expect(fetchText).toHaveBeenCalledTimes(1)
  })

  it('retries metadata whose fetch failed (e.g. an aborted navigation)', async () => {
    const fetchText = vi
      .fn<DetailsInput['fetchText']>()
      .mockRejectedValueOnce(new DOMException('aborted', 'AbortError'))
      .mockResolvedValue(META_XML)
    const args = input({
      path: 'com/lumen-core',
      entries: [file('maven-metadata.xml')],
      fetchText,
    })
    expect((await resolveDetails(args)).kind).toBe('repository')
    expect((await resolveDetails(args)).kind).toBe('artifact')
  })
})
