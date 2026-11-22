import { OpenAPIHono, z } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { REPO_VISIBILITIES } from 'contracts'
import { BASIC_REALM } from '@/responses'
import type { AppEnv } from '@/types'

/**
 * Shared plumbing for the zod-validated /api routers: validation failures
 * and handler errors both use the `{errors: [...]}` body.
 */
export function createApi() {
  return new OpenAPIHono<AppEnv>({
    defaultHook: (result, c) => {
      if (!result.success) {
        const errors = result.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`)
        return c.json({ errors }, 400)
      }
    },
  })
}

const errorsSchema = z.object({ errors: z.array(z.string()) }).openapi('Errors')

/** OpenAPI response entry for a JSON body. */
export const json = (schema: z.ZodType, description: string) => ({
  content: { 'application/json': { schema } },
  description,
})

const errorResponse = (description: string) => json(errorsSchema, description)

/** Error responses by status, for spreading into `createRoute({responses})`. */
export const ERRORS = {
  400: { 400: errorResponse('Invalid request') },
  401: { 401: errorResponse('Unauthorized') },
  403: { 403: errorResponse('Forbidden') },
  404: { 404: errorResponse('Not Found') },
  409: { 409: errorResponse('Name already exists') },
}

/** The usual guard pair for token-gated routes. */
export const AUTH_ERRORS = { ...ERRORS[401], ...ERRORS[403] }

const DEFAULT_MESSAGES = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
} as const

/** Typed JSON error — the 401 keeps the Basic challenge so clients retry with credentials. */
export function fail<S extends keyof typeof DEFAULT_MESSAGES>(
  c: Context<AppEnv>,
  status: S,
  message: string = DEFAULT_MESSAGES[status],
) {
  const headers = status === 401 ? { 'WWW-Authenticate': BASIC_REALM } : undefined
  return c.json({ errors: [message] }, status, headers)
}

export const repositorySchema = z
  .object({
    name: z.string(),
    visibility: z.enum(REPO_VISIBILITIES),
    createdAt: z.number(),
  })
  .openapi('Repository')
