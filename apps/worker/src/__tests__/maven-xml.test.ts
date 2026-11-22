import { describe, expect, it } from 'vitest'
import {
  compareVersions,
  mavenTimestamp,
  parseArtifactFileName,
  parseArtifactMetadata,
  renderArtifactMetadata,
  renderSnapshotMetadata,
} from '@/domain/maven-xml'

describe('mavenTimestamp', () => {
  it('formats UTC yyyyMMddHHmmss', () => {
    expect(mavenTimestamp(new Date('2026-03-15T07:30:05Z'))).toBe('20260315073005')
  })
})

describe('compareVersions', () => {
  it('orders numerically within tokens', () => {
    const sorted = ['1.10', '1.2', '1.0', '2.0'].sort(compareVersions)
    expect(sorted).toStrictEqual(['1.0', '1.2', '1.10', '2.0'])
  })
})

describe('artifact metadata', () => {
  it('renders sorted versions with latest/release and parses back', () => {
    const xml = renderArtifactMetadata('com.acme', 'app', ['1.0-SNAPSHOT', '1.2', '1.10'])
    expect(xml).toContain('<latest>1.10</latest>')
    expect(xml).toContain('<release>1.10</release>')
    const parsed = parseArtifactMetadata(xml)
    expect([...parsed.versions].sort(compareVersions)).toStrictEqual([
      '1.0-SNAPSHOT',
      '1.2',
      '1.10',
    ])
    expect(parsed.latest).toBe('1.10')
    expect(parsed.release).toBe('1.10')
  })

  it('keeps <release> on the newest non-snapshot', () => {
    const xml = renderArtifactMetadata('com.acme', 'app', ['1.0', '1.1-SNAPSHOT'])
    expect(xml).toContain('<latest>1.1-SNAPSHOT</latest>')
    expect(xml).toContain('<release>1.0</release>')
  })

  it('omits <release> when only snapshots exist', () => {
    const xml = renderArtifactMetadata('com.acme', 'app', ['1.0-SNAPSHOT'])
    expect(xml).not.toContain('<release>')
    expect(xml).toContain('<latest>1.0-SNAPSHOT</latest>')
  })

  it('escapes xml metacharacters', () => {
    expect(renderArtifactMetadata('com.a&b', 'app', ['1.0'])).toContain('com.a&amp;b')
  })
})

describe('parseArtifactFileName', () => {
  const artifact = 'app'
  const version = '1.0-SNAPSHOT'

  it('parses timestamped snapshot names', () => {
    expect(parseArtifactFileName('app-1.0-20260315.073000-3.jar', artifact, version)).toStrictEqual(
      {
        classifier: '',
        extension: 'jar',
        value: '1.0-20260315.073000-3',
        timestamp: '20260315.073000',
        buildNumber: 3,
      },
    )
  })

  it('parses classifiers and compound extensions', () => {
    expect(
      parseArtifactFileName('app-1.0-20260315.073000-3-sources.jar', artifact, version),
    ).toMatchObject({ classifier: 'sources', extension: 'jar' })
    expect(
      parseArtifactFileName('app-1.0-20260315.073000-3-bin.tar.gz', artifact, version),
    ).toMatchObject({ classifier: 'bin', extension: 'tar.gz' })
  })

  it('parses non-unique snapshot names', () => {
    expect(parseArtifactFileName('app-1.0-SNAPSHOT.jar', artifact, version)).toStrictEqual({
      classifier: '',
      extension: 'jar',
      value: '1.0-SNAPSHOT',
    })
    expect(parseArtifactFileName('app-1.0-SNAPSHOT-javadoc.jar', artifact, version)).toMatchObject({
      classifier: 'javadoc',
      extension: 'jar',
      value: '1.0-SNAPSHOT',
    })
  })

  it('rejects unrelated file names', () => {
    expect(parseArtifactFileName('other-1.0-20260315.073000-3.jar', artifact, version)).toBeNull()
    expect(parseArtifactFileName('app-2.0-20260315.073000-3.jar', artifact, version)).toBeNull()
    expect(parseArtifactFileName('readme.txt', artifact, version)).toBeNull()
  })

  it('parses release file names in release dirs', () => {
    expect(parseArtifactFileName('app-1.0.jar', artifact, '1.0')).toMatchObject({
      classifier: '',
      extension: 'jar',
      value: '1.0',
    })
  })
})

describe('renderSnapshotMetadata', () => {
  it('renders snapshot block and entries', () => {
    const xml = renderSnapshotMetadata('com.acme', 'app', '1.0-SNAPSHOT', {
      timestamp: '20260315.073000',
      buildNumber: 3,
      entries: [
        {
          classifier: 'sources',
          extension: 'jar',
          value: '1.0-20260315.073000-3',
          updated: '20260315073001',
        },
        {
          classifier: '',
          extension: 'jar',
          value: '1.0-20260315.073000-3',
          updated: '20260315073000',
        },
        {
          classifier: '',
          extension: 'pom',
          value: '1.0-20260315.073000-3',
          updated: '20260315073000',
        },
      ],
    })
    expect(xml).toContain('<timestamp>20260315.073000</timestamp>')
    expect(xml).toContain('<buildNumber>3</buildNumber>')
    expect(xml).toContain('<classifier>sources</classifier>')
    // unclassifiered entries sort first
    expect(xml.indexOf('<extension>jar</extension>')).toBeLessThan(xml.indexOf('sources'))
  })

  it('renders localCopy for non-unique snapshots', () => {
    const xml = renderSnapshotMetadata('com.acme', 'app', '1.0-SNAPSHOT', {
      entries: [
        { classifier: '', extension: 'jar', value: '1.0-SNAPSHOT', updated: '20260315073000' },
      ],
    })
    expect(xml).toContain('<localCopy>true</localCopy>')
    expect(xml).not.toContain('<buildNumber>')
  })
})
