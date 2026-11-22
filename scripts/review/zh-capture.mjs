// zh-CN UI screenshots: repo list, artifact details, tokens, token form, sheet.
// Usage: node scripts/review/zh-capture.mjs   (dev server must run on :5199)
import { ADMIN, ARTIFACT_PAGE, MOBILE, runReview, settle, shot, withPage } from './lib.mjs'

await runReview(async (browser) => {
  const zh = (opts, fn) => withPage(browser, { locale: 'zh-CN', ...opts }, fn)

  // zh-root.png: repository list
  await zh({ url: '/', prefs: { theme: 'light' } }, async (page) => {
    await page.waitForSelector('.entries .row', { timeout: 20_000 })
    await settle(page)
    await shot(page, 'zh-root.png')
  })

  // zh-details.png: artifact page, details card (zh hints + tabs)
  await zh({ url: ARTIFACT_PAGE, prefs: { theme: 'light' } }, async (page) => {
    await page.waitForSelector('.details-card code', { timeout: 20_000 })
    await settle(page)
    await shot(page, 'zh-details.png')
  })

  // zh-tokens.png: tokens table as admin
  await zh({ url: '/?tab=tokens', prefs: { theme: 'light', credentials: ADMIN } }, async (page) => {
    await page.waitForSelector('.token-list .token-row', { timeout: 20_000 })
    await settle(page)
    await shot(page, 'zh-tokens.png')
  })

  // zh-token-form.png: create token dialog
  await zh({ url: '/?tab=tokens', prefs: { theme: 'light', credentials: ADMIN } }, async (page) => {
    await page.waitForSelector('.create-btn', { timeout: 20_000 })
    await page.click('.create-btn')
    const dialog = page.locator('[role="dialog"][aria-label="创建令牌"]')
    await dialog.waitFor({ state: 'visible', timeout: 10_000 })
    await dialog.getByRole('button', { name: '添加路由' }).click()
    await dialog.locator('.route-row').waitFor({ state: 'visible', timeout: 5000 })
    await page.waitForTimeout(300)
    await shot(page, 'zh-token-form.png')
  })

  // zh-sheet.png: adjustments sheet
  await zh({ url: '/releases', prefs: { theme: 'light' } }, async (page) => {
    await page.waitForSelector('.head-actions', { timeout: 20_000 })
    await page.click('.head-actions button:last-child')
    await page.waitForSelector('.sheet-head', { timeout: 10_000 })
    await settle(page)
    await shot(page, 'zh-sheet.png')
  })

  // zh-mobile.png: artifact page at 390px
  await zh({ url: ARTIFACT_PAGE, viewport: MOBILE, prefs: { theme: 'light' } }, async (page) => {
    await page.waitForSelector('.details-card code', { timeout: 20_000 })
    await settle(page)
    await shot(page, 'zh-mobile.png', { fullPage: true })
  })

  console.log('done')
})
