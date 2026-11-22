import { drizzle } from 'drizzle-orm/d1'
import * as schema from './schema'

/** Typed Drizzle facade over the D1 binding — cheap to construct per call. */
export function getDb(d1: D1Database) {
  return drizzle(d1, { schema })
}
