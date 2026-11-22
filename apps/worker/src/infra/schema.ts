import { sql } from 'drizzle-orm'
import { check, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import {
  REPO_VISIBILITIES,
  TOKEN_TYPES,
  type AccessRoute,
  type SiteSettings,
  type TokenPermission,
} from 'contracts'

/**
 * Source of truth for the D1 schema — migrations in migrations/ are produced
 * by `pnpm db:generate` (drizzle-kit diffs this file).
 */
export const repositories = sqliteTable(
  'repositories',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull().unique(),
    visibility: text('visibility', { enum: REPO_VISIBILITIES }).notNull(),
    createdAt: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [check('repositories_visibility_check', sql`${t.visibility} in ('public', 'private')`)],
)

export const accessTokens = sqliteTable(
  'access_tokens',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull().unique(),
    description: text('description'),
    type: text('type', { enum: TOKEN_TYPES }).notNull().default('persistent'),
    secretHash: text('secret_hash').notNull(),
    permissions: text('permissions', { mode: 'json' })
      .notNull()
      .default('[]')
      .$type<TokenPermission[]>(),
    routes: text('routes', { mode: 'json' }).notNull().default('[]').$type<AccessRoute[]>(),
    expiresAt: integer('expires_at'),
    createdAt: integer('created_at')
      .notNull()
      .default(sql`(unixepoch())`),
    lastUsedAt: integer('last_used_at'),
    updatedAt: integer('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [check('access_tokens_type_check', sql`${t.type} in ('persistent', 'temporal')`)],
)

/**
 * Runtime settings — one row per scope ('site' holds the SiteSettings JSON).
 * Columns stay generic so new settings never need a migration.
 */
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value', { mode: 'json' }).notNull().$type<Partial<SiteSettings>>(),
})

/**
 * Management/security audit trail — actor is the token NAME (or 'anonymous'),
 * never a secret or hash; detail is a small JSON object of non-secret context
 * (e.g. {"visibility":"private"}).
 */
export const auditEvents = sqliteTable('audit_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  ts: integer('ts')
    .notNull()
    .default(sql`(unixepoch())`),
  actor: text('actor').notNull(),
  action: text('action').notNull(),
  target: text('target').notNull(),
  detail: text('detail', { mode: 'json' }).$type<Record<string, unknown>>(),
})
