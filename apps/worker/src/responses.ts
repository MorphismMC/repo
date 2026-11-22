/** WWW-Authenticate value on every 401 — Maven/Gradle only send credentials after the challenge. */
export const BASIC_REALM = 'Basic realm="haven-maven", charset="UTF-8"'

// ---- Maven routes: plain text ----

const text = (status: number, body: string, headers?: Record<string, string>) =>
  new Response(body, { status, headers: { 'Content-Type': 'text/plain', ...headers } })

export const unauthorized = () => text(401, 'Unauthorized', { 'WWW-Authenticate': BASIC_REALM })
export const forbidden = () => text(403, 'Forbidden')
export const notFound = () => text(404, 'Not Found')
export const badRequest = () => text(400, 'Bad Request')
export const conflict = () => text(409, 'Conflict')
export const lengthRequired = () => text(411, 'Length Required')
export const payloadTooLarge = () => text(413, 'Payload Too Large')
export const created = () => text(201, 'Created')
export const noContent = () => new Response(null, { status: 204 })

// ---- /api outside the typed routers (middleware, fallbacks): {errors: [...]} ----

const apiError = (status: number, message: string, headers?: HeadersInit) =>
  Response.json({ errors: [message] }, { status, headers })

export const apiUnauthorized = () =>
  apiError(401, 'Unauthorized', { 'WWW-Authenticate': BASIC_REALM })
export const apiForbidden = () => apiError(403, 'Forbidden')
export const apiNotFound = () => apiError(404, 'Not Found')
export const apiServerError = () => apiError(500, 'Internal Server Error')

// ---- Artifact headers ----

/**
 * Mutable objects (maven-metadata, SNAPSHOT artifacts) get a short shared TTL;
 * everything else is immutable release content cached for a year.
 */
export function cacheControlFor(key: string): string {
  return /maven-metadata|SNAPSHOT/.test(key)
    ? 'public, s-maxage=60, max-age=0'
    : 'public, max-age=31536000, immutable'
}
