const rtfCache = new Map<string, Intl.RelativeTimeFormat>()

function relativeFormat(locale: string, value: number, unit: Intl.RelativeTimeFormatUnit): string {
  let rtf = rtfCache.get(locale)
  if (!rtf) {
    rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
    rtfCache.set(locale, rtf)
  }
  return rtf.format(value, unit)
}

/** "Dec 19, 2026" / "2026年11月19日" from epoch seconds. */
export function formatDate(epochSeconds: number, locale: string): string {
  return new Date(epochSeconds * 1000).toLocaleDateString(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

/** "Nov 19, 2026, 08:30 AM" / "2026年11月19日 08:30" from epoch seconds (local time by default). */
export function formatDateTime(epochSeconds: number, locale: string, timeZone?: string): string {
  return new Date(epochSeconds * 1000).toLocaleString(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  })
}

/** "in 5 days" / "2 hours ago" / "3 minutes ago" — day → hour → minute. */
export function relTime(epochSeconds: number, locale: string, now = Date.now()): string {
  const diffMs = epochSeconds * 1000 - now
  const days = diffMs / 86_400_000
  const hours = diffMs / 3_600_000
  const minutes = diffMs / 60_000
  if (Math.abs(days) >= 1) return relativeFormat(locale, Math.trunc(days), 'day')
  if (Math.abs(hours) >= 1) return relativeFormat(locale, Math.trunc(hours), 'hour')
  return relativeFormat(locale, Math.trunc(minutes) || 0, 'minute')
}

const UNITS = ['B', 'kB', 'MB', 'GB', 'TB', 'PB'] as const

function trimZeros(text: string): string {
  if (!text.includes('.')) return text
  return text.replace(/0+$/, '').replace(/\.$/, '')
}

/** Three significant digits: 512 B, 3.55 kB, 665 kB, 1.21 MB, 12.4 MB. */
function sig3(value: number): string {
  if (value >= 100) return trimZeros(String(Math.round(value)))
  if (value >= 10) return trimZeros(value.toFixed(1))
  return trimZeros(value.toFixed(2))
}

/** Decimal (1000-based) byte sizes. */
export function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1000) return `${Math.round(bytes)} B`
  let unit = 0
  let value = bytes
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1000
    unit++
  }
  let text = sig3(value)
  // Rounding can produce "1000 kB" — carry into the next unit once.
  if (Number(text) >= 1000 && unit < UNITS.length - 1) {
    unit++
    text = sig3(value / 1000)
  }
  return `${text} ${UNITS[unit] ?? 'B'}`
}
