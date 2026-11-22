// Auto-apply pending D1 migrations — `pnpm dev` runs this first (local mode),
// `pnpm deploy` runs it with --remote before and after `cf deploy` (the second
// pass covers first-deploy provisioning).
//
// stdin stays closed so cf's "About to apply…" prompt takes its documented
// non-interactive fallback: yes.
//
// Failure policy differs by mode:
// - local: never blocks dev startup — a fresh clone without .env/cf auth or a
//   wiped .cloudflare/state still gets vite; the app reports the old schema.
// - remote: a real apply failure aborts the deploy (new code must not meet an
//   old schema), but exit 2 from d1.mjs — "no database resolvable" — means the
//   database hasn't been provisioned yet, so deployment proceeds.
import { spawnSync } from 'node:child_process'

const remote = process.argv.includes('--remote')
const args = ['scripts/d1.mjs', 'migrations', 'apply', 'DB', ...(remote ? [] : ['--local'])]
const status =
  spawnSync(process.execPath, args, { stdio: ['ignore', 'inherit', 'inherit'] }).status ?? 1

if (status !== 0) {
  if (remote && status !== 2) process.exit(status)
  console.warn(
    remote
      ? '[db] no database to migrate yet — continuing; deploy provisions it'
      : '[db] local migration check skipped — starting vite anyway',
  )
}
