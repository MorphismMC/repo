import { tokenPerm } from '@/middleware'
import { apiNotFound } from '@/responses'
import browse from './browse'
import { createApi } from './openapi'
import repos from './repos'
import settings from './settings'
import tokens from './tokens'

/** Everything under /api — one OpenAPI registry, so the spec covers every router. */
const api = createApi()

// OpenAPIHono.route merges each sub-registry at runtime.
for (const sub of [tokens, browse, repos, settings]) api.route('/', sub)

// The spec sits behind the same token:admin gate as the token data it describes.
api.use('/openapi.json', tokenPerm('token:admin'))
api.doc('/openapi.json', {
  openapi: '3.0.0',
  info: { title: 'haven API', version: '1.0.0' },
})

// Unmatched /api paths get a JSON 404 rather than falling through to a Maven
// lookup of a repository named "api".
api.all('*', () => apiNotFound())

export default api
