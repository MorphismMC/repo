export const DIGEST_ALGORITHMS = ['MD5', 'SHA-1', 'SHA-256', 'SHA-512'] as const

export type DigestAlgorithm = (typeof DIGEST_ALGORITHMS)[number]

const encoder = new TextEncoder()

export function digestStream(algorithm: DigestAlgorithm): DigestStream {
  return new crypto.DigestStream(algorithm)
}

export function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function digest(
  algorithm: DigestAlgorithm,
  data: string | Uint8Array,
): Promise<ArrayBuffer> {
  return crypto.subtle.digest(algorithm, typeof data === 'string' ? encoder.encode(data) : data)
}
