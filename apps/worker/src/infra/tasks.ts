import { waitUntil } from 'cloudflare:workers'

/**
 * Post-response work: scheduled via the ambient `cloudflare:workers`
 * `waitUntil` so no ExecutionContext needs threading, and tracked in a
 * self-cleaning set so tests can drain it deterministically. The ambient
 * waitUntil is invisible to `waitOnExecutionContext` under the current
 * @cloudflare/vitest-plugin — draining our own registry is reliable
 * regardless of the plugin version.
 */
const pending = new Set<Promise<unknown>>()

/** Register a promise as post-response work (e.g. cache puts, evictions). */
export function track(work: Promise<unknown>): void {
  const p = work.finally(() => {
    pending.delete(p)
  })
  pending.add(p)
  waitUntil(p)
}

/** `track` plus error logging — side work that fails loudly but never rejects. */
export function defer(label: string, work: Promise<unknown>): void {
  track(
    work.catch((error: unknown) => {
      console.error(label, error)
    }),
  )
}

/** Test seam — waits for all tracked work, including work spawned while draining. */
export async function drainPending(): Promise<void> {
  while (pending.size > 0) await Promise.allSettled(pending)
}
