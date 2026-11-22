import { createI18n } from 'vue-i18n'

import en from './locales/en'
import zhCN from './locales/zh-CN'
import { readStorage, writeStorage } from '@/lib/storage'

// Adding a language: extend the list + LOCALE_NAMES, add locales/<code>.ts.
export const SUPPORTED_LOCALES = ['en', 'zh-CN'] as const
export type AppLocale = (typeof SUPPORTED_LOCALES)[number]

/** Native name per locale — shown in the switcher, never translated. */
export const LOCALE_NAMES: Record<AppLocale, string> = {
  en: 'English',
  'zh-CN': '简体中文',
}

const STORAGE_KEY = 'haven-locale'

export const isSupportedLocale = (value: unknown): value is AppLocale =>
  (SUPPORTED_LOCALES as readonly unknown[]).includes(value)

/**
 * Saved choice wins; otherwise walk navigator.languages — exact match first
 * ('zh-CN', case-insensitive), then primary subtag ('zh-TW' → 'zh-CN'),
 * defaulting to English.
 */
function detectLocale(): AppLocale {
  const saved = readStorage(STORAGE_KEY)
  if (isSupportedLocale(saved)) return saved
  const langs = navigator.languages?.length ? navigator.languages : [navigator.language]
  for (const lang of langs) {
    const match = SUPPORTED_LOCALES.find((l) => l.toLowerCase() === lang.toLowerCase())
    if (match) return match
  }
  const primary = (l: string) => l.toLowerCase().split('-')[0]
  for (const lang of langs) {
    const match = SUPPORTED_LOCALES.find((l) => primary(l) === primary(lang))
    if (match) return match
  }
  return 'en'
}

export const i18n = createI18n({
  legacy: false,
  locale: detectLocale(),
  fallbackLocale: 'en',
  messages: { en, 'zh-CN': zhCN },
})

document.documentElement.lang = i18n.global.locale.value

export function setLocale(locale: AppLocale): void {
  i18n.global.locale.value = locale
  document.documentElement.lang = locale
  writeStorage(STORAGE_KEY, locale)
}
