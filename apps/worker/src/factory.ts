import type { AppEnv } from './types'
import { createFactory } from 'hono/factory'

export default createFactory<AppEnv>()
