import { createExecutionContext, env } from 'cloudflare:test'
import { app } from '@/index'
import type { AccessRoute, TokenPermission } from 'contracts'
import { getDb } from '@/infra/db'
import { hashSecret } from '@/infra/password'
import { accessTokens, repositories } from '@/infra/schema'

export { createExecutionContext, env }
export { drainPending } from '@/infra/tasks'

export const basic = (u: string, p: string) => `Basic ${btoa(`${u}:${p}`)}`

export const req = (path: string, init: RequestInit = {}) =>
  new Request(`https://repo.test/${path}`, init)

export const put = (path: string, body: string, headers: Record<string, string> = {}) => {
  const len = new TextEncoder().encode(body).byteLength
  return req(path, {
    method: 'PUT',
    body,
    headers: { 'Content-Length': String(len), ...headers },
  })
}

export const call = (input: Request, ctx: ExecutionContext, bindings: Env = env) =>
  app.request(input, undefined, bindings, ctx)

interface TokenSeed {
  name: string
  secret: string
  type?: 'persistent' | 'temporal'
  permissions?: TokenPermission[]
  routes?: AccessRoute[]
  expiresAt?: number | null
}

export async function seedToken(t: TokenSeed): Promise<void> {
  await getDb(env.DB)
    .insert(accessTokens)
    .values({
      name: t.name,
      type: t.type ?? 'persistent',
      secretHash: await hashSecret(t.secret, 1000),
      permissions: t.permissions ?? [],
      routes: t.routes ?? [],
      expiresAt: t.expiresAt ?? null,
    })
    .run()
}

/** Empty both D1 tables and the R2 bucket — storage is isolated per file, not per test. */
export async function resetStorage(): Promise<void> {
  await env.DB.exec('DELETE FROM access_tokens')
  await env.DB.exec('DELETE FROM repositories')
  await env.DB.exec('DELETE FROM audit_events')
  await env.DB.exec('DELETE FROM settings')
  for (;;) {
    const page = await env.ARTIFACTS.list()
    if (page.objects.length === 0) return
    await env.ARTIFACTS.delete(page.objects.map((o) => o.key))
  }
}

/** The shared fixture: three repos plus ci / deployer / admin tokens. */
export async function seedStandard(): Promise<void> {
  await getDb(env.DB)
    .insert(repositories)
    .values([
      { name: 'releases', visibility: 'public' },
      { name: 'snapshots', visibility: 'public' },
      { name: 'internal', visibility: 'private' },
    ])
    .run()
  await seedToken({
    name: 'ci',
    secret: 'pw',
    routes: [
      { path: 'internal/', permissions: ['read'] },
      { path: 'internal/com/acme/', permissions: ['write'] },
      { path: 'releases/', permissions: ['read', 'write', 'delete'] },
      { path: 'snapshots/', permissions: ['read', 'write', 'delete'] },
    ],
  })
  await seedToken({
    name: 'deployer',
    secret: 'pw2',
    routes: [{ path: 'internal/com/acme/', permissions: ['write'] }],
  })
  await seedToken({
    name: 'admin',
    secret: 'root',
    permissions: ['token:admin', 'repo:admin'],
    routes: [{ path: '*', permissions: ['read', 'write', 'delete'] }],
  })
}

/** Plant an object in the real R2 test bucket. */
export const seedR2 = (key: string, body: string, contentType?: string) =>
  env.ARTIFACTS.put(key, body, contentType ? { httpMetadata: { contentType } } : undefined)
