/** Typed /api endpoints — the only place the SPA spells out server URLs. */

import { apiFetch, fetchBlob, fetchText } from './client'
import type {
  AccessToken,
  AuditEvent,
  BrowseResult,
  Credentials,
  DeletedRepository,
  IssuedToken,
  RepoStats,
  RepoVisibility,
  Repository,
  SettingsInput,
  SiteInfo,
  SiteSettings,
  TokenInput,
} from './types'

export { ApiError, setApiAuth } from './client'

const repoUrl = (name: string) => `/api/repositories/${encodeURIComponent(name)}`
const tokenUrl = (name: string) => `/api/tokens/${encodeURIComponent(name)}`
const browseUrl = (path: string) => `/api/browse?path=${encodeURIComponent(path)}`

export const api = {
  site: () => apiFetch<SiteInfo>('/api/site'),

  settings: {
    get: () => apiFetch<SiteSettings>('/api/settings'),
    update: (json: SettingsInput) =>
      apiFetch<SiteSettings>('/api/settings', { method: 'PUT', json }),
  },

  /** The authenticated token; `auth` overrides the session (sign-in check). */
  me: (auth?: Credentials) => apiFetch<AccessToken>('/api/me', { auth }),
  rotateSelf: () => apiFetch<IssuedToken>('/api/me/rotate', { method: 'POST' }),

  repositories: {
    list: (signal?: AbortSignal) => apiFetch<Repository[]>('/api/repositories', { signal }),
    create: (json: { name: string; visibility: RepoVisibility }) =>
      apiFetch<Repository>('/api/repositories', { method: 'POST', json }),
    setVisibility: (name: string, visibility: RepoVisibility) =>
      apiFetch<Repository>(repoUrl(name), { method: 'PUT', json: { visibility } }),
    remove: (name: string) => apiFetch<DeletedRepository>(repoUrl(name), { method: 'DELETE' }),
    stats: (name: string) => apiFetch<RepoStats>(`${repoUrl(name)}/stats`),
  },

  browse: {
    get: (path: string, signal?: AbortSignal) =>
      apiFetch<BrowseResult>(browseUrl(path), { signal }),
    remove: (path: string) => apiFetch<{ deleted: number }>(browseUrl(path), { method: 'DELETE' }),
  },

  tokens: {
    list: () => apiFetch<AccessToken[]>('/api/tokens'),
    create: (json: TokenInput) => apiFetch<IssuedToken>('/api/tokens', { method: 'POST', json }),
    update: (name: string, json: TokenInput) =>
      apiFetch<AccessToken>(tokenUrl(name), { method: 'PUT', json }),
    rotate: (name: string) =>
      apiFetch<IssuedToken>(tokenUrl(name), { method: 'PUT', json: { rotateSecret: true } }),
    remove: (name: string) => apiFetch<void>(tokenUrl(name), { method: 'DELETE' }),
    purgeExpired: () =>
      apiFetch<{ deleted: number }>('/api/tokens/purge-expired', { method: 'POST' }),
  },

  /** Newest-first page; `before` is the exclusive id cursor. */
  audit: (limit: number, before?: number) =>
    apiFetch<AuditEvent[]>(
      `/api/audit?limit=${limit}${before === undefined ? '' : `&before=${before}`}`,
    ),

  /** Raw repository files (`{repo}/{path}` keys) — Maven routes, not /api. */
  artifact: {
    text: (key: string, signal?: AbortSignal) => fetchText(`/${key}`, { signal }),
    blob: (key: string) => fetchBlob(`/${key}`),
  },
}
