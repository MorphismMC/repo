/** Every listing page for `options` — R2 returns at most 1000 entries per call. */
export async function* listPages(
  bucket: R2Bucket,
  options: R2ListOptions,
): AsyncGenerator<R2Objects> {
  let cursor: string | undefined
  do {
    const page = await bucket.list({ limit: 1000, ...options, cursor })
    yield page
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
}

/** Delete every object under `prefix`, one batch delete per listing page. Returns the count. */
export async function deleteByPrefix(bucket: R2Bucket, prefix: string): Promise<number> {
  let deleted = 0
  for await (const page of listPages(bucket, { prefix })) {
    const keys = page.objects.map(({ key }) => key)

    if (keys.length > 0) {
      await bucket.delete(keys)
      deleted += keys.length
    }
  }
  return deleted
}
