// Geometric sanity checks: overlap, clipping, key dimensions.
import { ADMIN, ARTIFACT_PAGE, MOBILE, check, runReview, withPage } from './lib.mjs'

const rect = (page, sel) =>
  page.evaluate((s) => {
    const el = document.querySelector(s)
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }
  }, sel)
const overlap = (a, b) =>
  a && b && a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom

await runReview(async (browser) => {
  console.log('desktop artifact page geometry:')
  await withPage(
    browser,
    { url: ARTIFACT_PAGE, prefs: { theme: 'light', tool: 'gradle-kotlin' } },
    async (p) => {
      await p.waitForSelector('.details-card', { timeout: 20_000 })
      await p.waitForSelector('.entries .row', { timeout: 20_000 })
      await p.waitForTimeout(500)
      const header = await rect(p, '.app-header')
      const hero = await rect(p, '.logo')
      const browser_ = await rect(p, '.file-browser')
      const card = await rect(p, '.details-card')
      check('header ~72px', header && Math.abs(header.h - 72) <= 2, `h=${header?.h}`)
      check(
        'hero logo 112px',
        hero && Math.abs(hero.w - 112) <= 2 && Math.abs(hero.h - 112) <= 2,
        `${hero?.w}x${hero?.h}`,
      )
      check('browser left of card', browser_ && card && browser_.x < card.x)
      check('browser/card do not overlap', !overlap(browser_, card))
      check(
        'content within viewport',
        browser_ && card && card.right <= 1440 && browser_.right <= 1440,
      )
      check(
        'columns roughly equal width',
        browser_ && card && Math.abs(browser_.w - card.w) < 60,
        `${browser_?.w} vs ${card?.w}`,
      )
      const gap = card && browser_ ? card.x - browser_.right : null
      check('column gap ~40px', gap !== null && gap >= 30 && gap <= 60, `gap=${gap}`)
    },
  )

  console.log('mobile artifact page geometry:')
  await withPage(
    browser,
    { url: ARTIFACT_PAGE, viewport: MOBILE, prefs: { theme: 'light' } },
    async (p) => {
      await p.waitForSelector('.details-card', { timeout: 20_000 })
      await p.waitForSelector('.entries .row', { timeout: 20_000 })
      await p.waitForTimeout(500)
      const browser_ = await rect(p, '.file-browser')
      const card = await rect(p, '.details-card')
      check(
        'single column (browser full width)',
        browser_ && Math.abs(browser_.w - (390 - 64)) < 40,
        `w=${browser_?.w}`,
      )
      check('no overlap mobile', !overlap(browser_, card))
      check(
        'details above browser on mobile',
        card && browser_ && card.bottom <= browser_.y + 1,
        `card.bottom=${card?.bottom} browser.y=${browser_?.y}`,
      )
      const sw = await p.evaluate(() => document.documentElement.scrollWidth)
      check('no horizontal scroll', sw <= 390, `scrollWidth=${sw}`)
    },
  )

  console.log('tokens mobile geometry:')
  await withPage(
    browser,
    { url: '/?tab=tokens', viewport: MOBILE, prefs: { theme: 'light', credentials: ADMIN } },
    async (p) => {
      await p.waitForSelector('.token-list .token-row', { timeout: 20_000 })
      await p.waitForTimeout(500)
      const tbl = await rect(p, '.token-list')
      const panel = await rect(p, '.tokens-panel')
      check(
        'list inside panel',
        tbl && panel && tbl.x >= panel.x - 1 && tbl.right <= panel.right + 1,
      )
      const sw = await p.evaluate(() => document.documentElement.scrollWidth)
      check('no horizontal scroll', sw <= 390, `scrollWidth=${sw}`)
    },
  )

  console.log('token form dialog geometry:')
  await withPage(
    browser,
    { url: '/?tab=tokens', prefs: { theme: 'light', credentials: ADMIN } },
    async (p) => {
      await p.waitForSelector('.create-btn', { timeout: 20_000 })
      await p.click('.create-btn')
      await p
        .locator('[role="dialog"][aria-label="Create token"]')
        .waitFor({ state: 'visible', timeout: 10_000 })
      await p.waitForTimeout(300)
      const dlg = await rect(p, '[role="dialog"][aria-label="Create token"]')
      check('dialog within viewport', dlg && dlg.x >= 0 && dlg.right <= 1440, JSON.stringify(dlg))
    },
  )
})
