#!/usr/bin/env node
// Prints an INSERT statement for the access_tokens table. Hash format matches
// apps/worker/src/infra/password.ts: pbkdf2-sha256$<iterations>$<salt-b64>$<hash-b64>
//
// Usage:
//   node scripts/add-token.mjs <name> [secret] [flags]
//   pnpm token:add admin mypass --perm=token:admin --route=*:read,write,delete
//   pnpm token:add ci --route=releases/:read --route=snapshots/:read,write
//
// Flags (all repeatable where plural):
//   --perm=<token:admin|token:read|repo:admin>     admin-level permission
//   --route=<path>:<perm,perm>                     route grant; path '*' = all
//   --type=<persistent|temporal>                   default persistent
//   --expires=<ISO-8601|+Nd>                       expiry; required for temporal
//   --desc=<text>                                  description
//   --secret=<text>                                alternative to the positional
//
// Omitting [secret] generates a random one, printed to stderr.
// Apply the output with `cf d1 query <ID> --sql "$(cat file)"` — never inline
// the SQL on the command line, the `$` separators in the hash get expanded.

import { pbkdf2Sync, randomBytes } from 'node:crypto'
import { parseArgs } from 'node:util'

const USAGE = `usage: node scripts/add-token.mjs <name> [secret] [flags]
  --perm=<token:admin|token:read|repo:admin>     repeatable
  --route=<path>:<perm,perm>                     repeatable; '*' = all repos
  --type=<persistent|temporal>                   default persistent
  --expires=<ISO-8601|+Nd>                       required for temporal
  --desc=<text>
  --secret=<text>`

let positionals, values
try {
  ;({ positionals, values } = parseArgs({
    allowPositionals: true,
    strict: true,
    options: {
      perm: { type: 'string', multiple: true },
      route: { type: 'string', multiple: true },
      type: { type: 'string', default: 'persistent' },
      expires: { type: 'string' },
      desc: { type: 'string' },
      secret: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  }))
} catch (error) {
  console.error(`${error.message}\n${USAGE}`)
  process.exit(1)
}

if (values.help) {
  console.log(USAGE)
  process.exit(0)
}

const [name, positionalSecret, extra] = positionals
if (!name || extra !== undefined) {
  console.error(USAGE)
  process.exit(1)
}

function fail(message) {
  console.error(message)
  process.exit(1)
}

// Mirrors the API's validation (packages/contracts/src/tokens.ts) — this script writes D1 directly.
const TOKEN_PERMISSIONS = ['token:admin', 'token:read', 'repo:admin']
const ROUTE_PERMISSIONS = ['read', 'write', 'delete']
if (!/^[A-Za-z0-9._-]{1,128}$/.test(name)) fail(`invalid token name: ${name}`)

const permissions = values.perm ?? []
for (const p of permissions) {
  if (!TOKEN_PERMISSIONS.includes(p)) fail(`--perm must be one of ${TOKEN_PERMISSIONS.join('|')}`)
}
const routes = (values.route ?? []).map((r) => {
  const i = r.lastIndexOf(':')
  const path = r.slice(0, i)
  const perms = r.slice(i + 1).split(',')
  if (i <= 0 || !(path === '*' || /^[A-Za-z0-9._~+@*/-]+$/.test(path))) fail(`bad --route: ${r}`)
  for (const p of perms) {
    if (!ROUTE_PERMISSIONS.includes(p)) fail(`--route perms must be ${ROUTE_PERMISSIONS.join(',')}`)
  }
  return { path, permissions: perms }
})
const { type } = values
if (type !== 'persistent' && type !== 'temporal') fail('--type must be persistent|temporal')
const desc = values.desc ?? null
const exp = values.expires
const expiresAt = exp
  ? exp.startsWith('+')
    ? Math.floor(Date.now() / 1000) + Number(exp.slice(1).replace(/d$/, '')) * 86_400
    : Math.floor(Date.parse(exp) / 1000)
  : null
if (expiresAt !== null && !(expiresAt > 0)) fail(`bad --expires: ${exp}`)
if (type === 'temporal' && expiresAt == null) fail('temporal tokens require --expires')

if (values.secret !== undefined && positionalSecret !== undefined) {
  fail('pass the secret either positionally or via --secret, not both')
}
const secret = values.secret ?? positionalSecret ?? randomBytes(24).toString('base64url')
if (values.secret === undefined && positionalSecret === undefined) {
  console.error(`# generated secret: ${secret}`)
} else if (secret.length < 8 || secret.length > 256) {
  fail('secret must be 8-256 characters')
}

const iterations = 100_000
const salt = randomBytes(16)
const hash = pbkdf2Sync(secret, salt, iterations, 32, 'sha256')
const stored = `pbkdf2-sha256$${iterations}$${salt.toString('base64')}$${hash.toString('base64')}`

const q = (s) => `'${String(s).replaceAll("'", "''")}'`
console.log(
  `INSERT INTO access_tokens (name, description, type, secret_hash, permissions, routes, expires_at) VALUES (` +
    `${q(name)}, ${desc === null ? 'NULL' : q(desc)}, ${q(type)}, ${q(stored)}, ` +
    `${q(JSON.stringify(permissions))}, ${q(JSON.stringify(routes))}, ` +
    `${expiresAt === null ? 'NULL' : expiresAt}` +
    `);`,
)
