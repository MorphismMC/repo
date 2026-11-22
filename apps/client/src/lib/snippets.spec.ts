import { describe, expect, it } from 'vitest'

import {
  artifactSnippet,
  camelCase,
  credentialHintParams,
  repositorySnippet,
  scalaModule,
  slug,
  toText,
  type SnippetContext,
} from './snippets'

const ctx = (over: Partial<SnippetContext> = {}): SnippetContext => ({
  siteTitle: 'haven',
  repo: 'releases',
  origin: 'https://maven.example.com',
  hostname: 'maven.example.com',
  visibility: 'public',
  ...over,
})

const gav = { groupId: 'com.example', artifactId: 'lumen-core', version: '2.3.0' }

describe('slug', () => {
  it('lowercases and hyphenates', () => {
    expect(slug('haven')).toBe('haven')
    expect(slug('My Repo!')).toBe('my-repo')
    expect(slug('  ACME  Corp  ')).toBe('acme-corp')
  })

  it('falls back to haven when empty', () => {
    expect(slug('!!!')).toBe('haven')
    expect(slug('')).toBe('haven')
  })
})

describe('camelCase', () => {
  it('capitalizes segments after separators', () => {
    expect(camelCase('haven-releases')).toBe('havenReleases')
    expect(camelCase('my_repo.name')).toBe('myRepoName')
    expect(camelCase('repo')).toBe('repo')
    expect(camelCase('a--b__c')).toBe('aBC')
  })
})

describe('scalaModule', () => {
  it('detects Scala suffixes', () => {
    expect(scalaModule('lumen-json_2.13')).toStrictEqual(['lumen-json', true])
    expect(scalaModule('lib_3')).toStrictEqual(['lib', true])
    expect(scalaModule('lib_2.12')).toStrictEqual(['lib', true])
    expect(scalaModule('lumen-core')).toStrictEqual(['lumen-core', false])
    expect(scalaModule('lib_2.9')).toStrictEqual(['lib_2.9', false])
  })
})

describe('repositorySnippet', () => {
  it('maven public', () => {
    expect(toText(repositorySnippet('maven', ctx()))).toBe(
      [
        '<repository>',
        '  <id>haven-releases</id>',
        '  <name>haven</name>',
        '  <url>https://maven.example.com/releases</url>',
        '</repository>',
      ].join('\n'),
    )
  })

  it('maven private is identical (credentials live in settings.xml)', () => {
    expect(
      toText(repositorySnippet('maven', ctx({ repo: 'internal', visibility: 'private' }))),
    ).toBe(
      [
        '<repository>',
        '  <id>haven-internal</id>',
        '  <name>haven</name>',
        '  <url>https://maven.example.com/internal</url>',
        '</repository>',
      ].join('\n'),
    )
  })

  it('gradle kotlin public', () => {
    expect(toText(repositorySnippet('gradle-kotlin', ctx()))).toBe(
      [
        'maven {',
        '    name = "havenReleases"',
        '    url = uri("https://maven.example.com/releases")',
        '}',
      ].join('\n'),
    )
  })

  it('gradle kotlin private adds credentials line', () => {
    expect(
      toText(repositorySnippet('gradle-kotlin', ctx({ repo: 'internal', visibility: 'private' }))),
    ).toBe(
      [
        'maven {',
        '    name = "havenInternal"',
        '    url = uri("https://maven.example.com/internal")',
        '    credentials(PasswordCredentials::class)',
        '}',
      ].join('\n'),
    )
  })

  it('gradle groovy public uses single quotes', () => {
    expect(toText(repositorySnippet('gradle-groovy', ctx()))).toBe(
      [
        'maven {',
        "    name = 'havenReleases'",
        "    url = 'https://maven.example.com/releases'",
        '}',
      ].join('\n'),
    )
  })

  it('gradle groovy private adds credentials line', () => {
    expect(
      toText(repositorySnippet('gradle-groovy', ctx({ repo: 'internal', visibility: 'private' }))),
    ).toBe(
      [
        'maven {',
        "    name = 'havenInternal'",
        "    url = 'https://maven.example.com/internal'",
        '    credentials(PasswordCredentials)',
        '}',
      ].join('\n'),
    )
  })

  it('sbt public', () => {
    expect(toText(repositorySnippet('sbt', ctx()))).toBe(
      'resolvers += "haven-releases" at "https://maven.example.com/releases"',
    )
  })

  it('sbt private adds credentials line', () => {
    expect(toText(repositorySnippet('sbt', ctx({ repo: 'internal', visibility: 'private' })))).toBe(
      [
        'resolvers += "haven-internal" at "https://maven.example.com/internal"',
        'credentials += Credentials(Path.userHome / ".sbt" / ".credentials")',
      ].join('\n'),
    )
  })
})

describe('artifactSnippet', () => {
  it('maven', () => {
    expect(toText(artifactSnippet('maven', ctx(), gav))).toBe(
      [
        '<dependency>',
        '  <groupId>com.example</groupId>',
        '  <artifactId>lumen-core</artifactId>',
        '  <version>2.3.0</version>',
        '</dependency>',
      ].join('\n'),
    )
  })

  it('gradle kotlin', () => {
    expect(toText(artifactSnippet('gradle-kotlin', ctx(), gav))).toBe(
      'implementation("com.example:lumen-core:2.3.0")',
    )
  })

  it('gradle groovy', () => {
    expect(toText(artifactSnippet('gradle-groovy', ctx(), gav))).toBe(
      "implementation 'com.example:lumen-core:2.3.0'",
    )
  })

  it('sbt uses single % for Java artifacts', () => {
    expect(toText(artifactSnippet('sbt', ctx(), gav))).toBe(
      'libraryDependencies += "com.example" % "lumen-core" % "2.3.0"',
    )
  })

  it('sbt uses %% for Scala-suffixed artifacts', () => {
    expect(
      toText(
        artifactSnippet('sbt', ctx(), {
          groupId: 'com.example',
          artifactId: 'lumen-json_2.13',
          version: '1.0.0',
        }),
      ),
    ).toBe('libraryDependencies += "com.example" %% "lumen-json" % "1.0.0"')
  })
})

describe('credentialHintParams', () => {
  it('derives the server id, Gradle property prefix and host', () => {
    expect(credentialHintParams(ctx({ repo: 'internal', visibility: 'private' }))).toStrictEqual({
      repoId: 'haven-internal',
      name: 'havenInternal',
      hostname: 'maven.example.com',
    })
  })
})
