/**
 * JSON wire shapes of the /api endpoints — the worker's domain functions
 * return these and the SPA consumes them, so the two sides cannot drift.
 * Type-only: nothing here reaches either bundle.
 */

import type { RepoVisibility } from './repos'
import type { AccessRoute, AccessTokenType, TokenPermission } from './tokens'

export interface SiteInfo {
  title: string
  description: string | null
  homepage: string | null
  logoUrl: string | null
}

/**
 * Runtime settings stored in D1. Empty strings and nulls are "unset" — they
 * fall back to the matching env var seed, then a code default.
 */
export interface SiteSettings {
  /** Site title; empty falls back to SITE_TITLE then 'haven'. */
  title: string
  /** Tagline; empty falls back to SITE_DESCRIPTION then hidden. */
  description: string
  /** Linked homepage; empty falls back to SITE_HOMEPAGE then hidden. */
  homepage: string
  /** Logo image URL; empty falls back to SITE_LOGO_URL then hidden. */
  logoUrl: string
  /** When false, PUTs to an existing non-SNAPSHOT artifact path get 409. */
  allowOverwrite: boolean
  /** Write .md5/.sha1/.sha256/.sha512 companions for artifact uploads. */
  generateChecksums: boolean
  /** PUT size cap in bytes; null falls back to MAX_UPLOAD_BYTES then 100 MiB. */
  maxUploadBytes: number | null
  /** SNAPSHOT keep-N retention; null falls back to SNAPSHOT_KEEP then off (0). */
  snapshotKeep: number | null
}

/** PUT /api/settings body — omitted fields keep their stored value. */
export type SettingsInput = Partial<SiteSettings>

/** Public token shape — never carries the secret hash. */
export interface AccessToken {
  id: number
  name: string
  description: string | null
  type: AccessTokenType
  permissions: TokenPermission[]
  routes: AccessRoute[]
  expiresAt: number | null
  createdAt: number
  lastUsedAt: number | null
  updatedAt: number
}

/** A token plus its one-time plaintext secret (create / rotate). */
export interface IssuedToken extends AccessToken {
  secret: string
}

/** POST /api/tokens and PUT /api/tokens/{name} body — omitted fields keep their value on PUT. */
export interface TokenInput {
  name?: string
  description?: string | null
  type?: AccessTokenType
  permissions?: TokenPermission[]
  routes?: AccessRoute[]
  /** Epoch seconds or ISO-8601. */
  expiresAt?: number | string | null
  rotateSecret?: boolean
}

export interface Repository {
  name: string
  visibility: RepoVisibility
  createdAt: number
}

export interface RepoStats {
  objects: number
  bytes: number
}

export interface DeletedRepository {
  name: string
  artifacts: number
}

/** Management/security audit row — mirrors the `audit_events` table shape. */
export interface AuditEvent {
  id: number
  ts: number
  actor: string
  action: string
  target: string
  detail: Record<string, unknown> | null
}

export type BrowseEntry =
  | { type: 'directory'; name: string }
  | { type: 'file'; name: string; size: number; lastModified: number }

export interface BrowseResult {
  repository: Repository
  path: string
  entries: BrowseEntry[]
  truncated: boolean
}
