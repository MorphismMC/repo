import { describe, expect, it } from 'vitest'

import { formatDate, formatDateTime, formatSize, relTime } from './format'

describe('formatSize', () => {
  it('formats bytes under 1000', () => {
    expect(formatSize(0)).toBe('0 B')
    expect(formatSize(1)).toBe('1 B')
    expect(formatSize(512)).toBe('512 B')
    expect(formatSize(999)).toBe('999 B')
    expect(formatSize(-5)).toBe('0 B')
    expect(formatSize(Number.NaN)).toBe('0 B')
  })

  it('formats kB with three significant digits', () => {
    expect(formatSize(1000)).toBe('1 kB')
    expect(formatSize(1500)).toBe('1.5 kB')
    expect(formatSize(3550)).toBe('3.55 kB')
    expect(formatSize(12_340)).toBe('12.3 kB')
  })

  it('formats larger units', () => {
    expect(formatSize(665_000)).toBe('665 kB')
    expect(formatSize(1_210_000)).toBe('1.21 MB')
    expect(formatSize(12_400_000)).toBe('12.4 MB')
    expect(formatSize(1_500_000_000)).toBe('1.5 GB')
  })

  it('carries when rounding hits 1000', () => {
    expect(formatSize(999_960)).toBe('1 MB')
    expect(formatSize(999_400)).toBe('999 kB')
  })
})

describe('formatDate', () => {
  const epoch = Date.UTC(2026, 10, 19) / 1000

  it('localizes the date', () => {
    expect(formatDate(epoch, 'en')).toBe('Nov 19, 2026')
    expect(formatDate(epoch, 'zh-CN')).toBe('2026年11月19日')
  })
})

describe('formatDateTime', () => {
  const epoch = Date.UTC(2026, 10, 19, 8, 30) / 1000

  it('localizes date and 2-digit time', () => {
    expect(formatDateTime(epoch, 'en', 'UTC')).toBe('Nov 19, 2026, 08:30 AM')
    expect(formatDateTime(epoch, 'zh-CN', 'UTC')).toBe('2026年11月19日 08:30')
  })
})

describe('relTime', () => {
  const now = Date.UTC(2026, 10, 19, 12, 0, 0)
  const at = (msFromNow: number) => (now + msFromNow) / 1000

  it('formats days', () => {
    expect(relTime(at(5 * 86_400_000), 'en', now)).toBe('in 5 days')
    expect(relTime(at(-3 * 86_400_000), 'en', now)).toBe('3 days ago')
  })

  it('formats hours and minutes below a day', () => {
    expect(relTime(at(2 * 3_600_000), 'en', now)).toBe('in 2 hours')
    expect(relTime(at(-45 * 60_000), 'en', now)).toBe('45 minutes ago')
  })

  it('truncates sub-day fractions and localizes', () => {
    expect(relTime(at(36 * 3_600_000), 'en', now)).toBe('tomorrow')
    expect(relTime(at(-3 * 86_400_000), 'zh-CN', now)).toBe('3天前')
  })

  it('uses auto phrasing for immediate values', () => {
    expect(relTime(at(30_000), 'en', now)).toBe('this minute')
  })
})
