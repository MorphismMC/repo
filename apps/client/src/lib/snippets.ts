import type { RepoVisibility } from '@/api/types'

export type SnippetTool = 'maven' | 'gradle-kotlin' | 'gradle-groovy' | 'sbt'

export const SNIPPET_TOOLS: { id: SnippetTool; label: string }[] = [
  { id: 'maven', label: 'Maven' },
  { id: 'gradle-kotlin', label: 'Gradle Kotlin' },
  { id: 'gradle-groovy', label: 'Gradle Groovy' },
  { id: 'sbt', label: 'SBT' },
]

export type SnippetTokenKind = 'tag' | 'attr' | 'string' | 'punct' | 'text'
export interface SnippetToken {
  kind: SnippetTokenKind
  text: string
}

export function toText(tokens: SnippetToken[]): string {
  return tokens.map((t) => t.text).join('')
}

export interface SnippetContext {
  siteTitle: string
  repo: string
  /** e.g. https://maven.example.com */
  origin: string
  /** e.g. maven.example.com — used by the SBT credentials hint. */
  hostname: string
  visibility: RepoVisibility
}

interface Gav {
  groupId: string
  artifactId: string
  version: string
}

/** 'My Repo!' → 'my-repo'; empty result → 'haven'. */
export function slug(title: string): string {
  const s = title
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-+|-+$/g, '')
  return s || 'haven'
}

/** 'haven-releases' → 'havenReleases'. */
export function camelCase(value: string): string {
  return value
    .split(/[^a-zA-Z0-9]+/)
    .filter((w) => w.length > 0)
    .map((w, i) => (i === 0 ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join('')
}

function ids(ctx: SnippetContext): { repoId: string; gradleName: string; url: string } {
  const repoId = `${slug(ctx.siteTitle)}-${ctx.repo}`
  return { repoId, gradleName: camelCase(repoId), url: `${ctx.origin}/${ctx.repo}` }
}

export const xmlEscape = (s: string): string =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

/** Whole-tag tokens ('<id>', '</id>') as 'tag', character data as 'text'. */
function tokenizeXml(src: string): SnippetToken[] {
  const out: SnippetToken[] = []
  for (const m of src.matchAll(/<\/?[A-Za-z_][\w:.-]*>|[^<]+/g)) {
    const text = m[0]
    if (text === undefined) continue
    out.push(text.startsWith('<') ? { kind: 'tag', text } : { kind: 'text', text })
  }
  return out
}

const CODE_RE =
  /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|[A-Za-z_][A-Za-z0-9_]*|[^\sA-Za-z0-9_"']+|\s+/g

const KOTLIN_KEYWORDS = new Set([
  'maven',
  'name',
  'url',
  'uri',
  'implementation',
  'credentials',
  'class',
])
const GROOVY_KEYWORDS = new Set(['maven', 'name', 'url', 'implementation', 'credentials'])
const SBT_KEYWORDS = new Set(['resolvers', 'at', 'libraryDependencies', 'credentials'])

function tokenizeCode(src: string, keywords: ReadonlySet<string>): SnippetToken[] {
  const out: SnippetToken[] = []
  for (const m of src.matchAll(CODE_RE)) {
    const text = m[0]
    if (text === undefined) continue
    if (/^\s/.test(text)) {
      out.push({ kind: 'text', text })
    } else if (text.startsWith('"') || text.startsWith("'")) {
      out.push({ kind: 'string', text })
    } else if (/^[A-Za-z_]/.test(text)) {
      out.push({ kind: keywords.has(text) ? 'tag' : 'text', text })
    } else {
      out.push({ kind: 'punct', text })
    }
  }
  return out
}

const SCALA_SUFFIX_RE = /_(?:2\.(?:1[0-3])|3)$/

/** 'lumen-json_2.13' → ['lumen-json', true]; others → [id, false]. */
export function scalaModule(artifactId: string): [string, boolean] {
  const m = SCALA_SUFFIX_RE.exec(artifactId)
  return m ? [artifactId.slice(0, artifactId.length - m[0].length), true] : [artifactId, false]
}

export function repositorySnippet(tool: SnippetTool, ctx: SnippetContext): SnippetToken[] {
  const { repoId, gradleName, url } = ids(ctx)
  switch (tool) {
    case 'maven': {
      const xml = [
        '<repository>',
        `  <id>${xmlEscape(repoId)}</id>`,
        `  <name>${xmlEscape(ctx.siteTitle)}</name>`,
        `  <url>${xmlEscape(url)}</url>`,
        '</repository>',
      ].join('\n')
      return tokenizeXml(xml)
    }
    case 'gradle-kotlin': {
      const lines = ['maven {', `    name = "${gradleName}"`, `    url = uri("${url}")`]
      if (ctx.visibility === 'private') lines.push('    credentials(PasswordCredentials::class)')
      lines.push('}')
      return tokenizeCode(lines.join('\n'), KOTLIN_KEYWORDS)
    }
    case 'gradle-groovy': {
      const lines = ['maven {', `    name = '${gradleName}'`, `    url = '${url}'`]
      if (ctx.visibility === 'private') lines.push('    credentials(PasswordCredentials)')
      lines.push('}')
      return tokenizeCode(lines.join('\n'), GROOVY_KEYWORDS)
    }
    case 'sbt': {
      const lines = [`resolvers += "${repoId}" at "${url}"`]
      if (ctx.visibility === 'private')
        lines.push('credentials += Credentials(Path.userHome / ".sbt" / ".credentials")')
      return tokenizeCode(lines.join('\n'), SBT_KEYWORDS)
    }
  }
}

export function artifactSnippet(tool: SnippetTool, ctx: SnippetContext, gav: Gav): SnippetToken[] {
  const { groupId, artifactId, version } = gav
  switch (tool) {
    case 'maven': {
      const xml = [
        '<dependency>',
        `  <groupId>${xmlEscape(groupId)}</groupId>`,
        `  <artifactId>${xmlEscape(artifactId)}</artifactId>`,
        `  <version>${xmlEscape(version)}</version>`,
        '</dependency>',
      ].join('\n')
      return tokenizeXml(xml)
    }
    case 'gradle-kotlin': {
      return tokenizeCode(`implementation("${groupId}:${artifactId}:${version}")`, KOTLIN_KEYWORDS)
    }
    case 'gradle-groovy': {
      return tokenizeCode(`implementation '${groupId}:${artifactId}:${version}'`, GROOVY_KEYWORDS)
    }
    case 'sbt': {
      const [module, isScala] = scalaModule(artifactId)
      const op = isScala ? '%%' : '%'
      return tokenizeCode(
        `libraryDependencies += "${groupId}" ${op} "${module}" % "${version}"`,
        SBT_KEYWORDS,
      )
    }
  }
}

/** Interpolation params for the localized credentials hints. */
export function credentialHintParams(ctx: SnippetContext): {
  repoId: string
  name: string
  hostname: string
} {
  const { repoId, gradleName } = ids(ctx)
  return { repoId, name: gradleName, hostname: ctx.hostname }
}
