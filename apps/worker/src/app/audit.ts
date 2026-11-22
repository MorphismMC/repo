import { desc, lt } from 'drizzle-orm'
import type { AuditEvent } from 'contracts'
import { getDb } from '@/infra/db'
import { auditEvents } from '@/infra/schema'
import type { Identity } from '@/types'

export interface NewAuditEvent {
  /** Caller identity, or a system name like 'scheduled'/'anonymous'. */
  actor: Identity | string
  /** Dotted verb, e.g. 'token.create', 'artifact.put'. */
  action: string
  /** Token name / repo name / R2 key / '*'. */
  target: string
  detail?: Record<string, unknown>
}

/**
 * Management/security audit trail. `recordAudit` is awaited — audit rows are
 * small and a lost event is worse than the ~ms write. NEVER put secrets or
 * secret hashes in `detail`. `actor` is an identity or a system name
 * ('scheduled').
 */
export async function recordAudit(env: Env, event: NewAuditEvent): Promise<void> {
  const { actor, action, target, detail } = event
  const name =
    typeof actor === 'string' ? actor : actor.kind === 'token' ? actor.token.name : 'anonymous'
  await getDb(env.DB)
    .insert(auditEvents)
    .values({ actor: name, action, target, detail: detail ?? null })
    .run()
}

/** Newest-first page — `before` is an exclusive id cursor for pagination. */
export function listAudit(env: Env, limit: number, before?: number): Promise<AuditEvent[]> {
  return getDb(env.DB)
    .select()
    .from(auditEvents)
    .where(before === undefined ? undefined : lt(auditEvents.id, before))
    .orderBy(desc(auditEvents.id))
    .limit(limit)
    .all()
}
