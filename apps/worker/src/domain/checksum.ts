import { digest, digestStream, toHex, type DigestAlgorithm } from '@/infra/crypto'

/** Maven checksum extension → Web Crypto algorithm name. */
export const DIGEST_ALGORITHMS = {
  md5: 'MD5',
  sha1: 'SHA-1',
  sha256: 'SHA-256',
  sha512: 'SHA-512',
} as const satisfies Record<string, DigestAlgorithm>

export type Checksum = keyof typeof DIGEST_ALGORITHMS

/** Checksum extension names, in companion-write order. */
export const CHECKSUM_ALGOS = Object.keys(DIGEST_ALGORITHMS) as Checksum[]

/** Hex digest of `data` — the companion-file body value. */
export async function hashHex(algo: Checksum, data: string | Uint8Array): Promise<string> {
  return toHex(await digest(DIGEST_ALGORITHMS[algo], data))
}

/** Hex digest of a body stream — chunks flow through DigestStream, never buffered. */
export async function digestHex(algo: Checksum, body: ReadableStream<Uint8Array>): Promise<string> {
  const ds = digestStream(DIGEST_ALGORITHMS[algo])
  const writer = ds.getWriter()
  for await (const chunk of body) await writer.write(chunk)
  await writer.close()
  return toHex(await ds.digest)
}

/**
 * Extract the hex digest from a checksum file's content. Handles both the
 * bare `<hash>` form and the `<hash>  <filename>` two-column form.
 */
export function firstHexToken(text: string): string | null {
  const m = /^[0-9a-fA-F]+/u.exec(text.trim())
  return m ? m[0].toLowerCase() : null
}

/**
 * Fork a request body through every checksum digest while preserving the
 * length R2 requires — `put` accepts a `FixedLengthStream` (a workerd
 * extension) as a known-length body. `digests()` is final once `pump`
 * resolves, i.e. after every byte is hashed and written.
 *
 * Chunks are fanned out serially so the slowest sink paces the stream — a
 * `tee()`/`pipeTo` split would let fast digest branches buffer unboundedly
 * ahead of R2.
 */
export function checksumTee(length: number) {
  const digests = CHECKSUM_ALGOS.map((algo) => digestStream(DIGEST_ALGORITHMS[algo]))
  const sink = new FixedLengthStream(length)
  const writers = [...digests.map((d) => d.getWriter()), sink.writable.getWriter()]
  return {
    readable: sink.readable,
    /** Push `body` through — hashing each chunk on the way. */
    pump: async (body: ReadableStream<Uint8Array>) => {
      for await (const chunk of body) {
        for (const w of writers) await w.write(chunk)
      }
      await Promise.all(writers.map((w) => w.close()))
    },
    digests: async () => {
      const [md5, sha1, sha256, sha512] = await Promise.all(
        digests.map(async (d) => toHex(await d.digest)),
      )
      return { md5, sha1, sha256, sha512 }
    },
  }
}
