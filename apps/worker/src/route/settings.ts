import { createRoute, z } from '@hono/zod-openapi'
import { recordAudit } from '@/app/audit'
import { getSettings, updateSettings } from '@/app/settings'
import { tokenPerm } from '@/middleware'
import { AUTH_ERRORS, createApi, ERRORS, json } from './openapi'

const api = createApi()

const settingsSchema = z
  .object({
    title: z.string(),
    description: z.string(),
    homepage: z.string(),
    logoUrl: z.string(),
    allowOverwrite: z.boolean(),
    generateChecksums: z.boolean(),
    maxUploadBytes: z.number().nullable(),
    snapshotKeep: z.number().nullable(),
  })
  .openapi('SiteSettings')

const updateSchema = z
  .object({
    title: z.string().max(80).optional(),
    description: z.string().max(200).optional(),
    homepage: z.string().max(255).optional(),
    logoUrl: z.string().max(255).optional(),
    allowOverwrite: z.boolean().optional(),
    generateChecksums: z.boolean().optional(),
    maxUploadBytes: z.number().int().positive().nullable().optional(),
    snapshotKeep: z.number().int().min(0).nullable().optional(),
  })
  .openapi('SettingsUpdate')

const readers = tokenPerm('token:admin', 'token:read')
const admins = tokenPerm('token:admin')

api.openapi(
  createRoute({
    method: 'get',
    path: '/settings',
    middleware: [readers] as const,
    responses: { 200: json(settingsSchema, 'Current site settings'), ...AUTH_ERRORS },
  }),
  async (c) => c.json(await getSettings(c.env), 200),
)

api.openapi(
  createRoute({
    method: 'put',
    path: '/settings',
    middleware: [admins] as const,
    request: {
      body: { required: true, content: { 'application/json': { schema: updateSchema } } },
    },
    responses: {
      200: json(settingsSchema, 'Updated settings'),
      ...ERRORS[400],
      ...AUTH_ERRORS,
    },
  }),
  async (c) => {
    const patch = c.req.valid('json')
    const next = await updateSettings(c.env, patch)
    await recordAudit(c.env, {
      actor: c.get('identity'),
      action: 'settings.update',
      target: 'site',
      detail: patch,
    })
    return c.json(next, 200)
  },
)

export default api
