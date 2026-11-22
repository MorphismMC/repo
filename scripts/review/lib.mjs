// Shared helpers for the review suite — constants, browser page factory,
// check/report tally, and the screenshot/output path.
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { styleText } from 'node:util'

// Screenshots are local review artifacts — keep them in the ignored
// .impeccable/review/ dir so they never enter git.
export const OUT = join(import.meta.dirname, '..', '..', '.impeccable', 'review')
mkdirSync(OUT, { recursive: true })

export const BASE = 'http://localhost:5199'
export const ADMIN = { name: 'admin', secret: 'VhLc4e2pHv9LEyPJx1gCtQMhbHmnWFVF' }
export const ARTIFACT_PAGE = '/releases/com/example/lumen-core/2.3.0'
export const DESKTOP = { width: 1440, height: 900 }
export const MOBILE = { width: 390, height: 844 }

// NOTE: addInitScript serializes the function — prefs must be passed as the
// arg parameter, closures over outer variables do not survive.
export function prefsInit(prefs) {
  try {
    if (prefs.credentials)
      localStorage.setItem('haven:credentials', JSON.stringify(prefs.credentials))
    if (prefs.theme) localStorage.setItem('haven:theme', prefs.theme)
    if (prefs.compact) localStorage.setItem('haven:browser-compact', '1')
    if (prefs.tool) localStorage.setItem('haven:snippet-tool', prefs.tool)
  } catch {
    /* storage unavailable */
  }
}

export async function newPage(browser, { viewport = DESKTOP, prefs = {}, locale = 'en-US' } = {}) {
  const context = await browser.newContext({ locale, viewport, reducedMotion: 'reduce' })
  await context.addInitScript(prefsInit, prefs)
  const page = await context.newPage()
  page.on('pageerror', (e) => {
    console.log('  [pageerror]', e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('  [console.error]', m.text())
  })
  return { context, page }
}

// Scenario boilerplate: open a page, optionally navigate to a hash route,
// run fn(page), always close the context.
export async function withPage(browser, { url = null, ...opts } = {}, fn) {
  const { context, page } = await newPage(browser, opts)
  try {
    if (url !== null) await page.goto(`${BASE}/#${url}`, { waitUntil: 'domcontentloaded' })
    await fn(page)
  } finally {
    await context.close()
  }
}

export async function settle(page) {
  await page.evaluate(() => document.fonts.ready.then(() => {}))
  // Let Vue finish rendering + details card's second fetch settle.
  await page.waitForTimeout(400)
}

export async function shot(page, name, opts = {}) {
  await page.screenshot({ path: join(OUT, name), ...opts })
  console.log('saved', name)
}

// Pixels of horizontal overflow past the viewport (0 = none).
export const overflowX = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

// --- pass/fail tally ----------------------------------------------------------
export const stats = { pass: 0, fail: 0 }
export function check(name, cond, extra = '') {
  const ok = Boolean(cond)
  if (ok) stats.pass++
  else stats.fail++
  const tag = styleText(ok ? 'green' : 'red', ok ? 'PASS' : 'FAIL')
  console.log(`  ${tag} ${name} ${extra}`)
}

// Launch chromium, run the scenario, report, and set the exit code — setting
// process.exitCode (rather than calling process.exit) lets stdout drain.
export async function runReview(fn) {
  const browser = await chromium.launch()
  try {
    await fn(browser)
  } finally {
    await browser.close()
    if (stats.pass + stats.fail > 0) console.log(`\n${stats.pass} passed, ${stats.fail} failed`)
    if (stats.fail > 0) process.exitCode = 1
  }
}
