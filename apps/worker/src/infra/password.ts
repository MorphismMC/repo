const HASH_PREFIX = 'pbkdf2-sha256'
const KEY_BITS = 256

async function derivePbkdf2(
  secret: string,
  salt: Uint8Array,
  iterations: number,
): Promise<ArrayBuffer> {
  const pw = new TextEncoder().encode(secret) as Uint8Array<ArrayBuffer>
  const key = await crypto.subtle.importKey('raw', pw, 'PBKDF2', false, ['deriveBits'])
  return crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as Uint8Array<ArrayBuffer>, iterations },
    key,
    KEY_BITS,
  )
}

export function b64encode(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
}

export function b64decode(s: string): Uint8Array | null {
  try {
    return Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0))
  } catch {
    return null
  }
}

/** `pbkdf2-sha256$<iterations>$<salt-b64>$<hash-b64>` — same format as scripts/add-token.mjs. */
export async function hashSecret(
  secret: string,
  iterations = 100_000,
  salt = crypto.getRandomValues(new Uint8Array(16)),
): Promise<string> {
  const bits = await derivePbkdf2(secret, salt, iterations)
  return `${HASH_PREFIX}$${iterations}$${b64encode(salt)}$${b64encode(new Uint8Array(bits))}`
}

/** Constant-time comparison — the XOR fold never short-circuits. */
export async function verifySecret(stored: string, secret: string): Promise<boolean> {
  const parts = stored.split('$')
  if (parts.length !== 4 || parts[0] !== HASH_PREFIX) return false
  const [, iterStr, saltStr, hashStr] = parts
  const iterations = Number(iterStr)
  const salt = b64decode(saltStr!)
  const expected = b64decode(hashStr!)
  if (!Number.isInteger(iterations) || iterations <= 0 || !salt || !expected) return false
  const actual = new Uint8Array(await derivePbkdf2(secret, salt, iterations))
  if (actual.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < actual.length; i++) diff |= actual[i]! ^ expected[i]!
  return diff === 0
}

/**
 * Validly-formed but never-matching hash. Verifying against it costs the same
 * PBKDF2 as a real token, so an unknown token name takes as long as a wrong
 * secret — no name-existence timing oracle.
 */
export const DUMMY_HASH = `pbkdf2-sha256$100000$${btoa('\0'.repeat(16))}$${btoa('\0'.repeat(32))}`
