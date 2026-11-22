import { syncAfterDirDelete } from '@/domain/metadata'
import { snapshotDirOf, staleSnapshotKeys } from '@/domain/snapshot'
import { listPages } from '@/infra/r2'
import { recordAudit } from './audit'
import { listRepos } from './repos'
import { getEffectiveSettings } from './settings'

/**
 * SNAPSHOT retention — keep the newest N timestamped builds per
 * `*-SNAPSHOT` version directory, drop the rest, then rebuild the
 * directory's maven-metadata.xml.
 *
 * Disabled when the resolved keep-N is <=0 — retention is opt-in because it
 * deletes data. The cron trigger is always registered; the keep value is a
 * runtime setting read here (settings > SNAPSHOT_KEEP env > off).
 */
export async function runSnapshotRetention(env: Env): Promise<{ deleted: number }> {
  const keep = (await getEffectiveSettings(env)).snapshotKeep
  if (keep <= 0) return { deleted: 0 }

  let deleted = 0
  for (const repo of await listRepos(env)) {
    const keys: string[] = []
    for await (const page of listPages(env.ARTIFACTS, { prefix: `${repo.name}/` })) {
      for (const { key } of page.objects) if (snapshotDirOf(key) !== null) keys.push(key)
    }
    for (const [dir, doomed] of staleSnapshotKeys(keys, keep)) {
      await env.ARTIFACTS.delete(doomed)
      deleted += doomed.length
      await syncAfterDirDelete(env, repo.name, dir.slice(repo.name.length + 1))
    }
  }

  if (deleted > 0) {
    await recordAudit(env, {
      actor: 'scheduled',
      action: 'snapshot.retention',
      target: '*',
      detail: { keep, deleted },
    })
  }
  return { deleted }
}
