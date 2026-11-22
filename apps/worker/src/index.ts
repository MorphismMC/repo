import { logger } from 'hono/logger'
import { requestId } from 'hono/request-id'
import { secureHeaders } from 'hono/secure-headers'
import { runSnapshotRetention } from '@/app/retention'
import { defer } from '@/infra/tasks'
import { authenticate } from '@/middleware'
import api from '@/route/api'
import maven from '@/route/maven'
import factory from './factory'
import { apiServerError, notFound } from './responses'

// Named export for tests (helpers use `app.request`); the default export is
// the worker handler object below.
export const app = factory.createApp()

app.onError((err, c) => {
  console.error('unhandled error', c.get('requestId'), err)
  return c.req.path.startsWith('/api/') ? apiServerError() : c.text('Internal Server Error', 500)
})

app.use(logger())
app.use(requestId())
app.use(secureHeaders())

// Authentication stage for every request: always produces an identity
// (anonymous on absent/invalid credentials) — it never rejects.
app.use(authenticate)

// /api first — it always terminates (JSON 404 for unmatched paths).
app.route('/api', api)

// Maven repository: GET/HEAD/PUT/DELETE /:repo/* — see route/maven.ts. The SPA
// uses hash routing, so bare paths are always Maven; "/" and the asset files
// are served by the ASSETS binding before the Worker runs.
app.route('/', maven)

app.notFound(() => notFound())

export default {
  fetch: app.fetch,
  // Cron — SNAPSHOT keep-N cleanup; keep-N resolves from settings at run time.
  async scheduled(_controller: ScheduledController, env: Env) {
    defer('snapshot retention failed', runSnapshotRetention(env))
  },
} satisfies ExportedHandler<Env>
