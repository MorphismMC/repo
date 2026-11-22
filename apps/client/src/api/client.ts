import type { Credentials } from './types'

export class ApiError extends Error {
  constructor(
    public status: number,
    public errors: string[],
  ) {
    super(errors.join('; '))
    this.name = 'ApiError'
  }
}

let activeAuth: Credentials | null = null

/** Called by the auth store whenever the signed-in credentials change. */
export function setApiAuth(credentials: Credentials | null): void {
  activeAuth = credentials
}

/** UTF-8-safe base64 for Basic auth (token secrets may contain any bytes). */
function basic({ name, secret }: Credentials): string {
  const bytes = new TextEncoder().encode(`${name}:${secret}`)
  return `Basic ${btoa(String.fromCharCode(...bytes))}`
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  /** JSON request body — serialized with a matching Content-Type. */
  json?: unknown
  signal?: AbortSignal
  /** Per-request credentials; `null` forces anonymous, omitted uses the session. */
  auth?: Credentials | null
}

/** Authenticated fetch; non-2xx responses throw ApiError with the `{errors}` body. */
async function request(path: string, opts: RequestOptions = {}): Promise<Response> {
  const creds = opts.auth === undefined ? activeAuth : opts.auth
  const headers = new Headers()
  if (creds) headers.set('Authorization', basic(creds))
  if (opts.json !== undefined) headers.set('Content-Type', 'application/json')
  let res: Response
  try {
    // credentials:'omit' is critical — a 401 with WWW-Authenticate would
    // otherwise pop the browser's native login dialog on fetch().
    res = await fetch(path, {
      method: opts.method,
      headers,
      body: opts.json === undefined ? undefined : JSON.stringify(opts.json),
      signal: opts.signal,
      credentials: 'omit',
    })
  } catch {
    throw new ApiError(0, ['Network error'])
  }
  if (!res.ok) {
    const body: unknown = await res.json().catch(() => null)
    const errors =
      body && typeof body === 'object' && 'errors' in body && Array.isArray(body.errors)
        ? (body.errors as string[])
        : [`HTTP ${res.status}`]
    throw new ApiError(res.status, errors)
  }
  return res
}

/** JSON call — resolves undefined for empty (204) bodies. */
export async function apiFetch<T>(path: string, opts?: RequestOptions): Promise<T> {
  const text = await (await request(path, opts)).text()
  return (text ? JSON.parse(text) : undefined) as T
}

export async function fetchText(path: string, opts?: RequestOptions): Promise<string> {
  return (await request(path, opts)).text()
}

export async function fetchBlob(path: string, opts?: RequestOptions): Promise<Blob> {
  return (await request(path, opts)).blob()
}
