import { eq } from 'drizzle-orm'
import type { SettingsInput, SiteInfo, SiteSettings } from 'contracts'
import { getDb } from '@/infra/db'
import { settings } from '@/infra/schema'

const KEY = 'site'

const DEFAULTS: SiteSettings = {
  title: '',
  description: '',
  homepage: '',
  logoUrl: '',
  allowOverwrite: true,
  generateChecksums: false,
  maxUploadBytes: null,
  snapshotKeep: null,
}

/**
 * Runtime settings. Each field falls back to its default when the stored blob
 * is absent or malformed — a corrupt row must never break the Maven pipeline.
 */
export async function getSettings(env: Env): Promise<SiteSettings> {
  const row = await getDb(env.DB).select().from(settings).where(eq(settings.key, KEY)).get()
  const v = row?.value ?? {}
  return {
    title: typeof v.title === 'string' ? v.title : DEFAULTS.title,
    description: typeof v.description === 'string' ? v.description : DEFAULTS.description,
    homepage: typeof v.homepage === 'string' ? v.homepage : DEFAULTS.homepage,
    logoUrl: typeof v.logoUrl === 'string' ? v.logoUrl : DEFAULTS.logoUrl,
    allowOverwrite:
      typeof v.allowOverwrite === 'boolean' ? v.allowOverwrite : DEFAULTS.allowOverwrite,
    generateChecksums:
      typeof v.generateChecksums === 'boolean' ? v.generateChecksums : DEFAULTS.generateChecksums,
    maxUploadBytes:
      typeof v.maxUploadBytes === 'number' ? v.maxUploadBytes : DEFAULTS.maxUploadBytes,
    snapshotKeep: typeof v.snapshotKeep === 'number' ? v.snapshotKeep : DEFAULTS.snapshotKeep,
  }
}

/** Merge a validated patch into the stored blob and return the result. */
export async function updateSettings(env: Env, patch: SettingsInput): Promise<SiteSettings> {
  const next = { ...(await getSettings(env)), ...patch }
  await getDb(env.DB)
    .insert(settings)
    .values({ key: KEY, value: next })
    .onConflictDoUpdate({ target: settings.key, set: { value: next } })
    .run()
  return next
}

/** Settings after env-var seeds and code defaults resolve — what the runtime enforces. */
export interface EffectiveSettings extends SiteInfo {
  allowOverwrite: boolean
  generateChecksums: boolean
  maxUploadBytes: number
  snapshotKeep: number
}

const envInt = (v: string | undefined, min: number, fallback: number) => {
  const n = Number(v)
  return Number.isFinite(n) && n >= min ? Math.floor(n) : fallback
}

/**
 * A stored setting wins over its env-binding seed, which wins over the code
 * default. The seeds are compile-time literals in cloudflare.config.ts —
 * the role wrangler `[vars]` seeds play in other Workers+D1 apps.
 */
export async function getEffectiveSettings(env: Env): Promise<EffectiveSettings> {
  const s = await getSettings(env)
  return {
    title: s.title || env.SITE_TITLE || 'haven',
    description: s.description || env.SITE_DESCRIPTION || null,
    homepage: s.homepage || env.SITE_HOMEPAGE || null,
    logoUrl: s.logoUrl || env.SITE_LOGO_URL || null,
    allowOverwrite: s.allowOverwrite,
    generateChecksums: s.generateChecksums,
    maxUploadBytes: s.maxUploadBytes ?? envInt(env.MAX_UPLOAD_BYTES, 1, 104_857_600),
    snapshotKeep: s.snapshotKeep ?? envInt(env.SNAPSHOT_KEEP, 0, 0),
  }
}
