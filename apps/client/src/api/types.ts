/** Client-side view of the /api wire shapes — the shapes themselves live in the contracts package. */

export type * from 'contracts'

export interface Credentials {
  name: string
  secret: string
}
