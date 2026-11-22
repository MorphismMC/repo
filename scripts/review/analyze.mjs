// Pixel-level sanity check for review PNGs: detects blank/half-loaded shots.
// Usage: node scripts/review/analyze.mjs
import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT, runReview } from './lib.mjs'

const files = globSync('*.png', { cwd: OUT }).sort()

await runReview(async (browser) => {
  const page = await browser.newPage()
  await page.goto('about:blank')

  for (const file of files) {
    const b64 = readFileSync(join(OUT, file)).toString('base64')
    const stats = await page.evaluate(async (data) => {
      const img = new Image()
      img.src = `data:image/png;base64,${data}`
      await img.decode()
      const c = document.createElement('canvas')
      // sample at reduced resolution for speed
      const scale = Math.min(1, 800 / img.width)
      c.width = Math.max(1, Math.round(img.width * scale))
      c.height = Math.max(1, Math.round(img.height * scale))
      const ctx = c.getContext('2d')
      ctx.drawImage(img, 0, 0, c.width, c.height)
      const { data: px } = ctx.getImageData(0, 0, c.width, c.height)
      const counts = new Map()
      let total = 0
      for (let i = 0; i < px.length; i += 16) {
        // quantize to 16 levels per channel
        const key = ((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4)
        counts.set(key, (counts.get(key) ?? 0) + 1)
        total++
      }
      let top = 0
      for (const v of counts.values()) top = Math.max(top, v)
      return {
        w: img.width,
        h: img.height,
        unique: counts.size,
        dominantPct: Math.round((top / total) * 100),
        samples: total,
      }
    }, b64)
    const verdict =
      stats.unique < 12 || stats.dominantPct > 97
        ? 'SUSPICIOUS (near-blank)'
        : stats.unique < 30
          ? 'check (low diversity)'
          : 'ok'
    console.log(
      `${file.padEnd(28)} ${String(stats.w).padStart(5)}x${String(stats.h).padEnd(5)} unique=${String(stats.unique).padStart(4)} dominant=${String(stats.dominantPct).padStart(3)}%  ${verdict}`,
    )
  }
})
