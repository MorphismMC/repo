import type { AccessToken, Repository } from 'contracts'
import type { RepoPath } from '@/domain/paths'

/**
 * Result of the authentication stage — anonymous requests are identities too.
 * Authentication never rejects; authorization decides what each kind may do.
 */
export type Identity = { kind: 'anonymous' } | { kind: 'token'; token: AccessToken }

export interface AppEnv {
  Bindings: Env
  Variables: {
    /** Request identity — always set by `authenticate`. */
    identity: Identity
    /** Parsed `{repo}/{path}` — set by `repoPath` on Maven routes. */
    rp: RepoPath
    /** Resolved repo, null when unknown — set by `resolveRepo`; `routePerm` decides the 404. */
    repo: Repository | null
  }
}
