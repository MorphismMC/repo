import { beforeEach, describe, expect, it } from 'vitest'
import { hashHex } from '@/domain/checksum'
import {
  basic,
  call,
  createExecutionContext,
  env,
  put,
  req,
  resetStorage,
  seedR2,
  seedStandard,
  seedToken,
  drainPending,
} from './helpers'

const JAR = 'releases/com/acme/app/1.0/app-1.0.jar'
const PRIV_JAR = 'internal/com/acme/app/1.0/app-1.0.jar'

beforeEach(async () => {
  await resetStorage()
  await seedStandard()
})

describe('gET download', () => {
  it('serves a public artifact with immutable caching', async () => {
    await seedR2(JAR, 'jar-bytes', 'application/java-archive')
    const ctx = createExecutionContext()
    const res = await call(req(JAR), ctx)
    expect(res.status).toBe(200)
    await expect(res.text()).resolves.toBe('jar-bytes')
    expect(res.headers.get('Cache-Control')).toContain('immutable')
    expect(res.headers.get('ETag')).toBeTruthy()
  })

  it('404s on missing object and unknown repo', async () => {
    const ctx = createExecutionContext()
    expect((await call(req('releases/no/such.jar'), ctx)).status).toBe(404)
    expect((await call(req('norepo/com/x.jar'), ctx)).status).toBe(404)
  })

  it('challenges private repos with WWW-Authenticate', async () => {
    await seedR2(PRIV_JAR, 'secret-jar')
    const ctx = createExecutionContext()
    const res = await call(req(PRIV_JAR), ctx)
    expect(res.status).toBe(401)
    expect(res.headers.get('WWW-Authenticate')).toContain('Basic realm=')
  })

  it('serves private artifacts to readers and 403s readers without the prefix', async () => {
    await seedR2(PRIV_JAR, 'secret-jar')
    const ctx = createExecutionContext()
    expect(
      (await call(req(PRIV_JAR, { headers: { Authorization: basic('ci', 'pw') } }), ctx)).status,
    ).toBe(200)
    expect(
      (await call(req(PRIV_JAR, { headers: { Authorization: basic('ci', 'bad') } }), ctx)).status,
    ).toBe(401)
    // deployer has write on internal/com/acme/ but no read grants at all
    expect(
      (await call(req(PRIV_JAR, { headers: { Authorization: basic('deployer', 'pw2') } }), ctx))
        .status,
    ).toBe(403)
  })

  it('answers HEAD with headers only', async () => {
    await seedR2(JAR, 'jar-bytes')
    const ctx = createExecutionContext()
    const res = await call(req(JAR, { method: 'HEAD' }), ctx)
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Length')).toBe('9')
    await expect(res.text()).resolves.toBe('')
  })

  it('supports conditional requests', async () => {
    await seedR2(JAR, 'jar-bytes')
    const ctx = createExecutionContext()
    const first = await call(req(JAR), ctx)
    const etag = first.headers.get('ETag')!
    const res = await call(req(JAR, { headers: { 'If-None-Match': etag } }), ctx)
    expect(res.status).toBe(304)
    await drainPending()
  })

  it('serves repeat GETs from the edge cache, not R2', async () => {
    await seedR2(JAR, 'jar-bytes')
    const ctx = createExecutionContext()
    await call(req(JAR), ctx)
    await drainPending() // let the edge-cache put land
    await env.ARTIFACTS.delete(JAR) // object gone — only the cache can answer
    const res = await call(req(JAR), ctx)
    expect(res.status).toBe(200)
    await expect(res.text()).resolves.toBe('jar-bytes')
  })

  it('re-checks auth before serving a private object', async () => {
    await seedR2(PRIV_JAR, 'secret-jar')
    const ctx = createExecutionContext()
    await call(req(PRIV_JAR, { headers: { Authorization: basic('ci', 'pw') } }), ctx)
    await drainPending()
    const res = await call(
      req(PRIV_JAR, { headers: { Authorization: basic('deployer', 'pw2') } }),
      ctx,
    )
    expect(res.status).toBe(403)
  })
})

describe('pUT upload', () => {
  const auth = { Authorization: basic('ci', 'pw') }

  it('requires auth and write permission', async () => {
    const ctx = createExecutionContext()
    expect((await call(put(JAR, 'x'), ctx)).status).toBe(401)
    expect((await call(put(JAR, 'x', { Authorization: basic('ci', 'bad') }), ctx)).status).toBe(401)
    // deployer cannot write outside internal/com/acme/
    expect(
      (await call(put(JAR, 'x', { Authorization: basic('deployer', 'pw2') }), ctx)).status,
    ).toBe(403)
  })

  it('streams artifacts to R2', async () => {
    const ctx = createExecutionContext()
    const res = await call(put(JAR, 'jar-bytes', auth), ctx)
    expect(res.status).toBe(201)
    const stored = await env.ARTIFACTS.get(JAR)
    await expect(stored!.text()).resolves.toBe('jar-bytes')
    await drainPending()
  })

  it('rejects disallowed extensions, traversal and unknown repos', async () => {
    const ctx = createExecutionContext()
    expect((await call(put('releases/com/acme/evil.exe', 'x', auth), ctx)).status).toBe(403)
    // literal and percent-encoded '..' are both normalised away by the URL
    // parser — they land as plain paths and fail the write-prefix check
    expect((await call(put('internal/com/acme/../../evil/x.jar', 'x', auth), ctx)).status).toBe(403)
    expect((await call(put('internal/com/acme/%2e%2e/evil/x.jar', 'x', auth), ctx)).status).toBe(
      403,
    )
    // authenticated + wildcard write grant, but the repo itself does not exist
    expect(
      (await call(put('norepo/com/x.jar', 'x', { Authorization: basic('admin', 'root') }), ctx))
        .status,
    ).toBe(404)
  })

  it('requires Content-Length and enforces the size cap', async () => {
    const smallEnv = { ...env, MAX_UPLOAD_BYTES: '4' }
    const ctx = createExecutionContext()
    const big = put(JAR, '12345', auth)
    expect((await call(big, ctx, smallEnv)).status).toBe(413)

    const noLen = put('releases/com/acme/app/2.0/app-2.0.jar', 'x', auth)
    noLen.headers.delete('content-length')
    expect((await call(noLen, ctx, smallEnv)).status).toBe(411)
  })

  it('verifies uploaded .md5 against the stored artifact', async () => {
    await seedR2(JAR, 'jar-bytes')
    const { etag } = (await env.ARTIFACTS.head(JAR))!
    const ctx = createExecutionContext()
    expect((await call(put(`${JAR}.md5`, etag, auth), ctx)).status).toBe(201)
    expect((await call(put(`${JAR}.sha1`, 'f'.repeat(40), auth), ctx)).status).toBe(201)
    expect((await call(put(`${JAR}.md5`, '0'.repeat(32), auth), ctx)).status).toBe(409)
    // tolerant when the artifact has not arrived yet
    expect(
      (await call(put('releases/com/acme/app/2.0/app-2.0.jar.md5', etag, auth), ctx)).status,
    ).toBe(201)
    await drainPending()
  })

  it('regenerates artifact-level metadata after a pom upload', async () => {
    const ctx = createExecutionContext()
    await call(put('releases/com/acme/app/1.0/app-1.0.pom', '<pom/>', auth), ctx)
    await call(put('releases/com/acme/app/1.0/app-1.0.jar', 'j', auth), ctx)
    await drainPending()
    const meta = await env.ARTIFACTS.get('releases/com/acme/app/maven-metadata.xml')
    expect(meta).toBeTruthy()
    const xml = await meta!.text()
    expect(xml).toContain('<version>1.0</version>')
    expect(xml).toContain('<groupId>com.acme</groupId>')
    await expect(
      env.ARTIFACTS.get('releases/com/acme/app/maven-metadata.xml.md5'),
    ).resolves.toBeTruthy()
    await expect(
      env.ARTIFACTS.get('releases/com/acme/app/maven-metadata.xml.sha1'),
    ).resolves.toBeTruthy()
  })

  it('accumulates versions across uploads', async () => {
    const ctx = createExecutionContext()
    await call(put('releases/com/acme/app/1.0/app-1.0.pom', '<pom/>', auth), ctx)
    await drainPending()
    await call(put('releases/com/acme/app/1.1/app-1.1.pom', '<pom/>', auth), ctx)
    await drainPending()
    const xml = await (await env.ARTIFACTS.get('releases/com/acme/app/maven-metadata.xml'))!.text()
    expect(xml).toContain('<version>1.0</version>')
    expect(xml).toContain('<version>1.1</version>')
    expect(xml).toContain('<latest>1.1</latest>')
  })

  it('regenerates SNAPSHOT version metadata from stored files', async () => {
    const ctx = createExecutionContext()
    await call(
      put('snapshots/com/acme/app/1.0-SNAPSHOT/app-1.0-20260315.073000-3.jar', 'j', auth),
      ctx,
    )
    await call(
      put('snapshots/com/acme/app/1.0-SNAPSHOT/app-1.0-20260315.073000-3-sources.jar', 'j', auth),
      ctx,
    )
    await drainPending()
    const xml = await (await env.ARTIFACTS.get(
      'snapshots/com/acme/app/1.0-SNAPSHOT/maven-metadata.xml',
    ))!.text()
    expect(xml).toContain('<buildNumber>3</buildNumber>')
    expect(xml).toContain('<classifier>sources</classifier>')
    expect(xml).toContain('<value>1.0-20260315.073000-3</value>')
  })

  it('merges client-uploaded maven-metadata.xml with storage state', async () => {
    const ctx = createExecutionContext()
    await call(put('releases/com/acme/app/1.0/app-1.0.pom', '<pom/>', auth), ctx)
    await drainPending()
    const clientMeta = [
      '<?xml version="1.0"?>',
      '<metadata><groupId>com.acme</groupId><artifactId>app</artifactId>',
      '<versioning><versions><version>0.9</version><version>1.0</version></versions></versioning>',
      '</metadata>',
    ].join('')
    const res = await call(put('releases/com/acme/app/maven-metadata.xml', clientMeta, auth), ctx)
    expect(res.status).toBe(201)
    await drainPending()
    const xml = await (await env.ARTIFACTS.get('releases/com/acme/app/maven-metadata.xml'))!.text()
    expect(xml).toContain('<version>0.9</version>')
    expect(xml).toContain('<version>1.0</version>')
  })

  it('accepts but discards client checksums of server-maintained metadata', async () => {
    const ctx = createExecutionContext()
    await call(put('releases/com/acme/app/1.0/app-1.0.pom', '<pom/>', auth), ctx)
    await drainPending()
    const clientMeta = [
      '<?xml version="1.0"?>',
      '<metadata><groupId>com.acme</groupId><artifactId>app</artifactId>',
      '<versioning><versions><version>1.0</version></versions></versioning>',
      '</metadata>',
    ].join('')
    const dir = 'releases/com/acme/app'
    expect((await call(put(`${dir}/maven-metadata.xml`, clientMeta, auth), ctx)).status).toBe(201)
    // Gradle hashes its own metadata render, which never byte-matches the
    // server's — these used to 409 (md5) or land stale (sha*).
    expect(
      (await call(put(`${dir}/maven-metadata.xml.md5`, '0'.repeat(32), auth), ctx)).status,
    ).toBe(201)
    expect(
      (await call(put(`${dir}/maven-metadata.xml.sha256`, '1'.repeat(64), auth), ctx)).status,
    ).toBe(201)
    await drainPending()
    // The stored pair stays self-consistent, generated by the resync.
    const xml = await (await env.ARTIFACTS.get(`${dir}/maven-metadata.xml`))!.text()
    const md5 = await (await env.ARTIFACTS.get(`${dir}/maven-metadata.xml.md5`))!.text()
    expect(md5).toContain(await hashHex('md5', xml))
    const sha256 = await (await env.ARTIFACTS.get(`${dir}/maven-metadata.xml.sha256`))!.text()
    expect(sha256).toContain(await hashHex('sha256', xml))
  })

  it('leaves group-level (plugin prefix) metadata as uploaded', async () => {
    const ctx = createExecutionContext()
    const groupMeta =
      '<metadata><plugins><plugin><prefix>acme</prefix></plugin></plugins></metadata>'
    await call(put('releases/com/acme/maven-metadata.xml', groupMeta, auth), ctx)
    await call(put('releases/com/acme/app/1.0/app-1.0.pom', '<pom/>', auth), ctx)
    await drainPending()
    const stored = await (await env.ARTIFACTS.get('releases/com/acme/maven-metadata.xml'))!.text()
    expect(stored).toBe(groupMeta)
  })

  it('does not read the artifact body into memory for hashing', async () => {
    // .sha1 uploads are stored blind — no crypto, no 409s
    const ctx = createExecutionContext()
    await seedR2(JAR, 'jar-bytes')
    const res = await call(put(`${JAR}.sha1`, 'not-a-real-sha1', auth), ctx)
    expect(res.status).toBe(201)
  })
})

describe('dELETE artifact', () => {
  const ci = { Authorization: basic('ci', 'pw') }

  it('deletes with a delete grant and drops the version from metadata', async () => {
    const ctx = createExecutionContext()
    await call(put('releases/com/acme/app/1.0/app-1.0.pom', '<pom/>', ci), ctx)
    await call(put(JAR, 'j', ci), ctx)
    await drainPending()
    const res = await call(req(JAR, { method: 'DELETE', headers: ci }), ctx)
    expect(res.status).toBe(204)
    await expect(env.ARTIFACTS.get(JAR)).resolves.toBeNull()
    await drainPending()
    // the pom remains, so the version dir survives and metadata keeps 1.0
    const mid = await (await env.ARTIFACTS.get('releases/com/acme/app/maven-metadata.xml'))!.text()
    expect(mid).toContain('<version>1.0</version>')
    // deleting the last file removes the version dir — and the metadata itself
    const res2 = await call(
      req('releases/com/acme/app/1.0/app-1.0.pom', { method: 'DELETE', headers: ci }),
      ctx,
    )
    expect(res2.status).toBe(204)
    await drainPending()
    await expect(env.ARTIFACTS.get('releases/com/acme/app/maven-metadata.xml')).resolves.toBeNull()
  })

  it('deleting metadata or checksum files never fabricates parent metadata', async () => {
    const ctx = createExecutionContext()
    await call(put('releases/com/acme/app/1.0/app-1.0.pom', '<pom/>', ci), ctx)
    await drainPending()
    for (const file of ['maven-metadata.xml.sha1', 'maven-metadata.xml', '1.0/app-1.0.pom.asc']) {
      await seedR2(`releases/com/acme/app/${file}`, 'x')
      const res = await call(
        req(`releases/com/acme/app/${file}`, { method: 'DELETE', headers: ci }),
        ctx,
      )
      expect(res.status).toBe(204)
      await drainPending()
    }
    // 'app' is an artifact, not a version of an artifact called 'acme'.
    await expect(env.ARTIFACTS.head('releases/com/acme/maven-metadata.xml')).resolves.toBeNull()
  })

  it('drops a SNAPSHOT version once its last build is deleted', async () => {
    const dir = 'snapshots/com/acme/app/1.0-SNAPSHOT'
    const pom = `${dir}/app-1.0-20260101.000000-1.pom`
    const ctx = createExecutionContext()
    await call(put('snapshots/com/acme/app/0.9/app-0.9.pom', '<pom/>', ci), ctx)
    await call(put(pom, '<pom/>', ci), ctx)
    await drainPending()
    const meta = 'snapshots/com/acme/app/maven-metadata.xml'
    await expect((await env.ARTIFACTS.get(meta))!.text()).resolves.toContain('1.0-SNAPSHOT')

    expect((await call(req(pom, { method: 'DELETE', headers: ci }), ctx)).status).toBe(204)
    await drainPending()
    const left = await env.ARTIFACTS.list({ prefix: `${dir}/` })
    expect(left.objects.map((o) => o.key)).toStrictEqual([])
    const xml = await (await env.ARTIFACTS.get(meta))!.text()
    expect(xml).not.toContain('1.0-SNAPSHOT')
    expect(xml).toContain('<version>0.9</version>')
  })

  it('rejects without delete grant or without auth', async () => {
    await seedR2(JAR, 'jar-bytes')
    const ctx = createExecutionContext()
    expect((await call(req(JAR, { method: 'DELETE' }), ctx)).status).toBe(401)
    // ci can write but not delete under internal/
    expect(
      (
        await call(
          req(PRIV_JAR, { method: 'DELETE', headers: { Authorization: basic('ci', 'pw') } }),
          ctx,
        )
      ).status,
    ).toBe(403)
    // delete grant present, object absent
    expect(
      (await call(req('releases/missing.jar', { method: 'DELETE', headers: ci }), ctx)).status,
    ).toBe(404)
  })
})

describe('token admin API', () => {
  const admin = { Authorization: basic('admin', 'root') }
  const ci = { Authorization: basic('ci', 'pw') }
  const json = { 'Content-Type': 'application/json' }

  it('lists tokens for admin tokens and denies it otherwise', async () => {
    const ctx = createExecutionContext()
    const res = await call(req('api/tokens', { headers: admin }), ctx)
    expect(res.status).toBe(200)
    const body = (await res.json()) as { name: string }[]
    expect(body.map((t) => t.name)).toContain('ci')
    expect((await call(req('api/tokens', { headers: ci }), ctx)).status).toBe(403)
    const unauth = await call(req('api/tokens'), ctx)
    expect(unauth.status).toBe(401)
    expect(unauth.headers.get('WWW-Authenticate')).toContain('Basic realm=')
    expect(unauth.headers.get('Content-Type')).toContain('application/json')
    await expect(unauth.json()).resolves.toStrictEqual({ errors: ['Unauthorized'] })
  })

  it('creates a token that can immediately authenticate', async () => {
    await seedR2(PRIV_JAR, 'secret-jar')
    const ctx = createExecutionContext()
    const res = await call(
      req('api/tokens', {
        method: 'POST',
        headers: { ...admin, ...json },
        body: JSON.stringify({
          name: 'bot',
          routes: [{ path: 'internal/', permissions: ['read'] }],
        }),
      }),
      ctx,
    )
    expect(res.status).toBe(201)
    const created = (await res.json()) as { name: string; secret: string }
    expect(created.name).toBe('bot')
    expect(created.secret.length).toBeGreaterThanOrEqual(8)
    await drainPending()
    const dl = await call(
      req(PRIV_JAR, { headers: { Authorization: basic('bot', created.secret) } }),
      ctx,
    )
    expect(dl.status).toBe(200)
  })

  it('ignores a client-supplied secret — the server always issues it', async () => {
    const ctx = createExecutionContext()
    const res = await call(
      req('api/tokens', {
        method: 'POST',
        headers: { ...admin, ...json },
        body: JSON.stringify({ name: 'gen', secret: 'my-chosen-secret' }),
      }),
      ctx,
    )
    expect(res.status).toBe(201)
    const created = (await res.json()) as { secret: string }
    expect(created.secret).not.toBe('my-chosen-secret')
    expect(
      (await call(req('api/me', { headers: { Authorization: basic('gen', created.secret) } }), ctx))
        .status,
    ).toBe(200)
    await drainPending()
  })

  it('validates input and rejects duplicate names', async () => {
    const ctx = createExecutionContext()
    const bad = await call(
      req('api/tokens', {
        method: 'POST',
        headers: { ...admin, ...json },
        body: JSON.stringify({ name: 'x', routes: [{ path: 1, permissions: ['fly'] }] }),
      }),
      ctx,
    )
    expect(bad.status).toBe(400)
    const body = (await bad.json()) as { errors: string[] }
    expect(body.errors.length).toBeGreaterThan(0)
    const dup = await call(
      req('api/tokens', {
        method: 'POST',
        headers: { ...admin, ...json },
        body: JSON.stringify({ name: 'ci' }),
      }),
      ctx,
    )
    expect(dup.status).toBe(409)
  })

  it('requires token:admin for mutation and delete', async () => {
    const ctx = createExecutionContext()
    expect(
      (
        await call(
          req('api/tokens', {
            method: 'POST',
            headers: { ...ci, ...json },
            body: JSON.stringify({ name: 'x' }),
          }),
          ctx,
        )
      ).status,
    ).toBe(403)
    expect((await call(req('api/tokens/ci', { method: 'DELETE', headers: ci }), ctx)).status).toBe(
      403,
    )
    expect(
      (await call(req('api/tokens/ci', { method: 'DELETE', headers: admin }), ctx)).status,
    ).toBe(204)
    expect(
      (await call(req('api/tokens/ci', { method: 'DELETE', headers: admin }), ctx)).status,
    ).toBe(404)
  })

  it('rejects temporal updates that would leave no expiry', async () => {
    const ctx = createExecutionContext()
    const put = (name: string, body: unknown) =>
      call(
        req(`api/tokens/${name}`, {
          method: 'PUT',
          headers: { ...admin, ...json },
          body: JSON.stringify(body),
        }),
        ctx,
      )
    // switching to temporal with an explicit null
    expect((await put('ci', { type: 'temporal', expiresAt: null })).status).toBe(400)
    // switching to temporal when the stored row has no expiry either
    expect((await put('ci', { type: 'temporal' })).status).toBe(400)
    // clearing expiry on a token that is already temporal
    expect(
      (
        await call(
          req('api/tokens', {
            method: 'POST',
            headers: { ...admin, ...json },
            body: JSON.stringify({
              name: 'temp',
              type: 'temporal',
              expiresAt: Math.floor(Date.now() / 1000) + 3600,
            }),
          }),
          ctx,
        )
      ).status,
    ).toBe(201)
    expect((await put('temp', { expiresAt: null })).status).toBe(400)
    // partial update and missing-token paths stay intact
    expect((await put('ci', { description: 'renamed' })).status).toBe(200)
    expect((await put('ghost', { type: 'temporal' })).status).toBe(404)
  })

  it('serves the OpenAPI document behind token:admin', async () => {
    const ctx = createExecutionContext()
    expect((await call(req('api/openapi.json'), ctx)).status).toBe(401)
    const res = await call(req('api/openapi.json', { headers: admin }), ctx)
    expect(res.status).toBe(200)
    const spec = (await res.json()) as { paths: Record<string, unknown> }
    // One spec for every /api router, not just the token one.
    expect(Object.keys(spec.paths)).toStrictEqual(
      expect.arrayContaining(['/tokens', '/browse', '/repositories/{name}']),
    )
  })
})

describe('expired temporal tokens', () => {
  it('fall back to anonymous — public reads still work, private is challenged', async () => {
    await seedR2(JAR, 'jar-bytes')
    await seedR2(PRIV_JAR, 'secret-jar')
    await seedToken({
      name: 'cron',
      secret: 'expired-secret',
      type: 'temporal',
      expiresAt: 1, // long past
      routes: [{ path: 'internal/', permissions: ['read'] }],
    })
    const ctx = createExecutionContext()
    const stale = { Authorization: basic('cron', 'expired-secret') }
    expect((await call(req(PRIV_JAR, { headers: stale }), ctx)).status).toBe(401)
    expect((await call(req(JAR, { headers: stale }), ctx)).status).toBe(200)
  })
})

describe('unmatched /api fallthrough', () => {
  const admin = { Authorization: basic('admin', 'root') }

  // /api paths that no API route matches get a JSON 404 — they never reach the
  // maven routes, and they never 500 on an unset rp.
  it('404s with a JSON error instead of 500', async () => {
    const ctx = createExecutionContext()
    const res = await call(req('api/nope'), ctx)
    expect(res.status).toBe(404)
    expect(res.headers.get('Content-Type')).toContain('application/json')
    await expect(res.json()).resolves.toStrictEqual({ errors: ['Not Found'] })
    expect((await call(req('api'), ctx)).status).toBe(404)
    expect((await call(req('api/nope', { method: 'PUT' }), ctx)).status).toBe(404)
    expect((await call(req('api/nope', { method: 'PUT', headers: admin }), ctx)).status).toBe(404)
    expect((await call(req('api/nope', { method: 'DELETE', headers: admin }), ctx)).status).toBe(
      404,
    )
  })
})
