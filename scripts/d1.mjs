// Thin wrapper over `cf d1`: the positional token `DB` is replaced with the
// haven-maven database UUID — from D1_DATABASE_ID when set (.env or process
// env), otherwise resolved by name via `cf d1 list`.
// Usage: `pnpm db migrations apply DB [--local]`, `pnpm db query DB --sql=@file`
import { existsSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

if (existsSync('.env')) process.loadEnvFile()

// Run cf's JS entry through node — array args with no shell, so values
// containing spaces (SQL, JSON) survive on every platform.
const cfBin = join(import.meta.dirname, '..', 'node_modules', 'cf', 'bin', 'cf')
const run = (args) => spawnSync(process.execPath, [cfBin, ...args], { stdio: 'inherit' })
const capture = (args) => spawnSync(process.execPath, [cfBin, ...args], { encoding: 'utf8' })

let id = process.env.D1_DATABASE_ID
if (!id) {
  const list = capture(['d1', 'list', '--quiet'])
  const matches =
    list.status === 0 ? JSON.parse(list.stdout).filter((d) => d.name === 'haven-maven') : []
  if (matches.length === 1) {
    id = matches[0].uuid
  } else {
    console.error(
      matches.length === 0
        ? 'No database named "haven-maven" found — run `pnpm deploy` once to provision it, or set D1_DATABASE_ID in .env'
        : 'Multiple databases named "haven-maven" — set D1_DATABASE_ID in .env to pick one',
    )
    // Exit 2 = "no database resolvable" — scripts/migrate.mjs treats this as
    // "not provisioned yet" and continues; every other failure is fatal.
    process.exit(2)
  }
}

// Non-strict tokens: the wrapper consumes nothing itself, so `DB` is only
// substituted in positional position — an option's value passes through
// untouched, and the original argument order is preserved via token.index.
const args = process.argv.slice(2)
const { tokens } = parseArgs({ args, strict: false, allowPositionals: true, tokens: true })
const dbTokens = tokens.filter((t) => t.kind === 'positional' && t.value === 'DB')
if (dbTokens.length === 0) {
  console.error(
    'Usage: pnpm db <cf-d1-args...> DB [flags] — e.g. `pnpm db migrations apply DB --local`',
  )
  process.exit(1)
}
for (const t of dbTokens) args[t.index] = id

// `@path` expands to the file's contents — args reach cf via spawnSync's
// argv array untouched by any shell, so SQL full of quotes and `$` survives.
for (const [i, a] of args.entries()) {
  if (a.startsWith('@')) args[i] = readFileSync(a.slice(1), 'utf8').trim()
}

process.exit(run(['d1', ...args]).status ?? 1)
