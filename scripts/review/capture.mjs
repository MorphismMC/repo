// Screenshot capture for the haven browser UI review.
// Usage: node scripts/review/capture.mjs   (dev server must run on :5199)
import {
  ADMIN,
  ARTIFACT_PAGE,
  MOBILE,
  overflowX,
  runReview,
  settle,
  shot,
  withPage,
} from './lib.mjs'

// Wait until the file browser shows real content (rows) or a terminal state.
async function waitBrowser(page, { compact = false, details = false, repos = 0 } = {}) {
  const rowSel = compact ? '.compact-list a, .compact-list li' : '.entries .row, .entries li'
  await page.waitForSelector('.file-browser .head-row', { timeout: 20_000 })
  if (repos > 0) {
    await page.waitForFunction(
      (n) => document.querySelectorAll('.entries .row').length >= n,
      repos,
      { timeout: 20_000 },
    )
  } else {
    await page.waitForSelector(`${rowSel}, .state-note, .empty-note`, { timeout: 20_000 })
    // If a state-note appeared first (e.g. anonymous 401 before auth restore),
    // keep waiting for real rows when the page is expected to have content.
    const hasRows = await page.$(rowSel)
    if (!hasRows) {
      await page.waitForSelector(rowSel, { timeout: 20_000 }).catch(() => {})
    }
  }
  if (details) {
    await page.waitForSelector('.details-card', { timeout: 20_000 })
    await page.waitForSelector('.details-card .code-well, .details-card code', {
      timeout: 20_000,
    })
  }
  await settle(page)
}

await runReview(async (browser) => {
  // --- desktop.png: artifact version dir, card mode, Gradle Kotlin ----------
  await withPage(
    browser,
    { url: ARTIFACT_PAGE, prefs: { theme: 'light', tool: 'gradle-kotlin' } },
    async (page) => {
      await waitBrowser(page, { details: true })
      await shot(page, 'desktop.png')
    },
  )

  // --- mobile.png: same page, 390x844, full page ------------------------------
  await withPage(
    browser,
    { url: ARTIFACT_PAGE, viewport: MOBILE, prefs: { theme: 'light', tool: 'gradle-kotlin' } },
    async (page) => {
      await waitBrowser(page, { details: true })
      console.log('mobile horizontal overflow px:', await overflowX(page))
      await shot(page, 'mobile.png', { fullPage: true })
    },
  )

  // --- mobile-signed-in.png: artifact page at 390px as admin -------------------
  await withPage(
    browser,
    { url: ARTIFACT_PAGE, viewport: MOBILE, prefs: { theme: 'light', credentials: ADMIN } },
    async (page) => {
      await waitBrowser(page, { details: true })
      await shot(page, 'mobile-signed-in.png', { fullPage: true })
    },
  )

  // --- root.png: repository list, anonymous ------------------------------------
  await withPage(browser, { url: '/', prefs: { theme: 'light' } }, async (page) => {
    await waitBrowser(page, { repos: 2 })
    await shot(page, 'root.png')
  })

  // --- root-admin.png: signed in, shows internal lock + Tokens tab -------------
  await withPage(
    browser,
    { url: '/', prefs: { theme: 'light', credentials: ADMIN } },
    async (page) => {
      await waitBrowser(page, { repos: 3 })
      await page.waitForSelector('.row-lock', { timeout: 20_000 })
      await page.waitForSelector('a.tab:has-text("Tokens")', { timeout: 20_000 })
      await settle(page)
      await shot(page, 'root-admin.png')
    },
  )

  // --- dir-compact.png: /releases/com/example in compact mode ------------------
  await withPage(
    browser,
    { url: '/releases/com/example', prefs: { theme: 'light', compact: true } },
    async (page) => {
      await waitBrowser(page, { compact: true })
      await shot(page, 'dir-compact.png')
    },
  )

  // --- adjustments.png: adjustments sheet open ---------------------------------
  await withPage(
    browser,
    { url: '/releases/com/example', prefs: { theme: 'light' } },
    async (page) => {
      await waitBrowser(page)
      await page.click('button[aria-label="File browser adjustments"]')
      await page.waitForSelector('[role="dialog"][aria-label="File browser adjustments"]', {
        state: 'visible',
        timeout: 10_000,
      })
      await page.waitForTimeout(300)
      await shot(page, 'adjustments.png')
    },
  )

  // --- adjustments-mobile.png: sheet open at 390px ------------------------------
  await withPage(
    browser,
    { url: '/releases/com/example', viewport: MOBILE, prefs: { theme: 'light' } },
    async (page) => {
      await waitBrowser(page)
      await page.click('button[aria-label="File browser adjustments"]')
      await page.waitForSelector('[role="dialog"][aria-label="File browser adjustments"]', {
        state: 'visible',
        timeout: 10_000,
      })
      await page.waitForTimeout(300)
      await shot(page, 'adjustments-mobile.png')
    },
  )

  // --- signin-error.png: sign-in dialog after a wrong secret --------------------
  await withPage(browser, { url: '/', prefs: { theme: 'light' } }, async (page) => {
    await page.waitForSelector('button:has-text("Sign in")', { timeout: 20_000 })
    await page.click('button:has-text("Sign in")')
    const dialog = page.locator('[role="dialog"][aria-label="Sign in"]')
    await dialog.waitFor({ state: 'visible', timeout: 10_000 })
    await dialog.locator('input[type="text"]').fill('admin')
    await dialog.locator('input[type="password"]').fill('definitely-wrong-secret')
    await dialog.locator('button[type="submit"]').click()
    await dialog.locator('.form-error').waitFor({ state: 'visible', timeout: 10_000 })
    await page.waitForTimeout(200)
    await shot(page, 'signin-error.png')
  })

  // --- private-401.png: /internal anonymous -------------------------------------
  await withPage(browser, { url: '/internal', prefs: { theme: 'light' } }, async (page) => {
    await page.waitForSelector('.state-note', { timeout: 20_000 })
    await page.waitForSelector('.state-note:has-text("private")', { timeout: 10_000 })
    await settle(page)
    await shot(page, 'private-401.png')
  })

  // --- private-repo-details.png: /internal as admin, Repository details + Maven -
  await withPage(
    browser,
    { url: '/internal', prefs: { theme: 'light', credentials: ADMIN } },
    async (page) => {
      await waitBrowser(page, { details: true })
      await page.waitForSelector('.details-card:has-text("Repository details")', {
        timeout: 20_000,
      })
      await page.waitForSelector('.details-card .hint', { timeout: 10_000 }).catch(() => {})
      await settle(page)
      await shot(page, 'private-repo-details.png')
    },
  )

  // --- scala-sbt.png: lumen-json_2.13 version dir, SBT tab -----------------------
  await withPage(
    browser,
    { url: '/releases/com/example/lumen-json_2.13/1.0.0', prefs: { theme: 'light', tool: 'sbt' } },
    async (page) => {
      await waitBrowser(page, { details: true })
      await shot(page, 'scala-sbt.png')
    },
  )

  // --- tokens.png: Tokens tab as admin (desktop) ---------------------------------
  await withPage(
    browser,
    { url: '/?tab=tokens', prefs: { theme: 'light', credentials: ADMIN } },
    async (page) => {
      await page.waitForSelector('.token-list', { timeout: 20_000 })
      await page.waitForSelector('.token-list .token-row', { timeout: 20_000 })
      await settle(page)
      await shot(page, 'tokens.png')
    },
  )

  // --- tokens-mobile.png: Tokens tab at 390px -------------------------------------
  await withPage(
    browser,
    { url: '/?tab=tokens', viewport: MOBILE, prefs: { theme: 'light', credentials: ADMIN } },
    async (page) => {
      await page.waitForSelector('.tokens-panel', { timeout: 20_000 })
      await settle(page)
      console.log('tokens-mobile horizontal overflow px:', await overflowX(page))
      await shot(page, 'tokens-mobile.png', { fullPage: true })
    },
  )

  // --- token-form.png: Create token dialog with one route row ---------------------
  await withPage(
    browser,
    { url: '/?tab=tokens', prefs: { theme: 'light', credentials: ADMIN } },
    async (page) => {
      await page.waitForSelector('.create-btn', { timeout: 20_000 })
      await page.click('.create-btn')
      const dialog = page.locator('[role="dialog"][aria-label="Create token"]')
      await dialog.waitFor({ state: 'visible', timeout: 10_000 })
      await dialog.locator('.field-input').first().fill('deploy-bot')
      await dialog.getByRole('button', { name: 'Add route' }).click()
      await dialog.locator('.route-row').waitFor({ state: 'visible', timeout: 5000 })
      await page.waitForTimeout(300)
      await shot(page, 'token-form.png')
    },
  )

  // --- dark.png: artifact page in dark theme ---------------------------------------
  await withPage(
    browser,
    { url: ARTIFACT_PAGE, prefs: { theme: 'dark', tool: 'gradle-kotlin' } },
    async (page) => {
      await waitBrowser(page, { details: true })
      await shot(page, 'dark.png')
    },
  )

  console.log('done')
})
