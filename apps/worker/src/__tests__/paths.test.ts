import { describe, expect, it } from 'vitest'
import {
  fileExtension,
  isChecksumPath,
  isCompanionPath,
  isMavenMetadataChecksum,
  isMavenMetadataFile,
  parseDirPath,
  parseRepoPath,
} from '@/domain/paths'

describe('parseRepoPath', () => {
  it('parses repo + path + key', () => {
    expect(parseRepoPath('/internal/com/acme/app/1.0/app-1.0.jar')).toStrictEqual({
      repo: 'internal',
      path: 'com/acme/app/1.0/app-1.0.jar',
      key: 'internal/com/acme/app/1.0/app-1.0.jar',
    })
  })

  it('rejects traversal, literal and percent-encoded', () => {
    expect(parseRepoPath('/internal/../etc/passwd')).toBeNull()
    expect(parseRepoPath('/internal/%2e%2e/etc/passwd')).toBeNull()
    expect(parseRepoPath('/internal/com/acme/../../evil/x.jar')).toBeNull()
    expect(parseRepoPath('/internal/./x.jar')).toBeNull()
  })

  it('rejects empty segments and missing path', () => {
    expect(parseRepoPath('/')).toBeNull()
    expect(parseRepoPath('/onlyrepo')).toBeNull()
    expect(parseRepoPath('/internal/')).toBeNull()
    expect(parseRepoPath('/internal//x.jar')).toBeNull()
  })

  it('rejects characters outside the coordinate whitelist', () => {
    expect(parseRepoPath('/internal/com/acme/x y.jar')).toBeNull()
    expect(parseRepoPath('/internal/com/acme/x%20y.jar')).toBeNull()
    expect(parseRepoPath('/internal/com;rm/x.jar')).toBeNull()
  })

  it('accepts dotted/dashed/plus coordinates', () => {
    expect(parseRepoPath('/r/g.a/a_b/1.0+build/x.jar')).not.toBeNull()
  })
})

describe('parseDirPath', () => {
  it('parses repo root and nested dirs into repo/path/prefix', () => {
    expect(parseDirPath('releases')).toStrictEqual({
      repo: 'releases',
      path: '',
      prefix: 'releases/',
    })
    expect(parseDirPath('releases/com/acme')).toStrictEqual({
      repo: 'releases',
      path: 'com/acme',
      prefix: 'releases/com/acme/',
    })
  })

  it('tolerates leading and trailing slashes', () => {
    expect(parseDirPath('/releases/com/')).toStrictEqual({
      repo: 'releases',
      path: 'com',
      prefix: 'releases/com/',
    })
    expect(parseDirPath('releases/')).toStrictEqual({
      repo: 'releases',
      path: '',
      prefix: 'releases/',
    })
  })

  it('rejects empty input, empty segments and dot segments', () => {
    expect(parseDirPath('')).toBeNull()
    expect(parseDirPath('/')).toBeNull()
    expect(parseDirPath('releases//com')).toBeNull()
    expect(parseDirPath('releases/../x')).toBeNull()
    expect(parseDirPath('releases/./x')).toBeNull()
    expect(parseDirPath('releases/com/..')).toBeNull()
  })

  it('rejects characters outside the coordinate whitelist', () => {
    expect(parseDirPath('re leases/com')).toBeNull()
    expect(parseDirPath('releases/com;x')).toBeNull()
    expect(parseDirPath('releases/%2e%2e/x')).toBeNull()
  })
})

describe('extension predicates', () => {
  it('fileExtension lowercases and takes the last suffix', () => {
    expect(fileExtension('a/b/X.JAR')).toBe('jar')
    expect(fileExtension('a/b/x.tar.gz')).toBe('gz')
    expect(fileExtension('a/b/noext')).toBe('')
  })

  it('checksum and metadata predicates', () => {
    expect(isChecksumPath('g/a/v/x.jar.md5')).toBeTruthy()
    expect(isChecksumPath('g/a/v/x.jar')).toBeFalsy()
    expect(isMavenMetadataFile('g/a/maven-metadata.xml')).toBeTruthy()
    expect(isMavenMetadataFile('g/a/maven-metadata.xml.md5')).toBeFalsy()
    expect(isCompanionPath('g/a/v/x.jar.asc')).toBeTruthy()
    expect(isCompanionPath('g/a/v/x.jar.asc.sha1')).toBeTruthy()
    expect(isCompanionPath('g/a/v/x.pom')).toBeFalsy()
  })

  it('isMavenMetadataChecksum matches only maven-metadata.xml checksum sidecars', () => {
    for (const algo of ['md5', 'sha1', 'sha256', 'sha512']) {
      expect(isMavenMetadataChecksum(`g/a/maven-metadata.xml.${algo}`)).toBeTruthy()
      expect(isMavenMetadataChecksum(`maven-metadata.xml.${algo}`)).toBeTruthy()
    }
    expect(isMavenMetadataChecksum('g/a/maven-metadata.xml')).toBeFalsy()
    expect(isMavenMetadataChecksum('g/a/maven-metadata.xml.asc')).toBeFalsy()
    expect(isMavenMetadataChecksum('g/a/v/app-1.0.jar.md5')).toBeFalsy()
    expect(isMavenMetadataChecksum('g/a/maven-metadata.xml.bak')).toBeFalsy()
  })
})
