/**
 * Web Storage that never throws — private mode, disabled storage and quota
 * errors all degrade to "nothing stored" so callers fall back to defaults.
 */

type Area = 'local' | 'session'

const storage = (area: Area): Storage => (area === 'local' ? localStorage : sessionStorage)

export function readStorage(key: string, area: Area = 'local'): string | null {
  try {
    return storage(area).getItem(key)
  } catch {
    return null
  }
}

/** `null` removes the key. */
export function writeStorage(key: string, value: string | null, area: Area = 'local'): void {
  try {
    if (value === null) storage(area).removeItem(key)
    else storage(area).setItem(key, value)
  } catch {
    /* best-effort */
  }
}
