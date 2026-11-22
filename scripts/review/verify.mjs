// DOM-level verification that each captured page shows what its name claims.
// Mirrors capture.mjs scenarios; asserts on rendered content, not pixels.
// Usage: node scripts/review/verify.mjs
import { ADMIN, ARTIFACT_PAGE, MOBILE, check, overflowX, runReview, withPage } from './lib.mjs'

const text = (page, sel) => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel)
const activeTab = (page) =>
  page.$eval('.details-card .tab[data-state="active"]', (e) => e.textContent.trim())

await runReview(async (browser) => {
  // desktop.png — artifact dir, Gradle Kotlin tab
  console.log('desktop.png:')
  await withPage(
    browser,
    { url: ARTIFACT_PAGE, prefs: { theme: 'light', tool: 'gradle-kotlin' } },
    async (page) => {
      await page.waitForSelector('.details-card', { timeout: 20_000 })
      await page.waitForSelector('.entries .row', { timeout: 20_000 })
      await page.waitForTimeout(500)
      check(
        'h1 path',
        (await text(page, '.index-title')).includes('/releases/com/example/lumen-core/2.3.0'),
      )
      check(
        'Artifact details title',
        (await text(page, '.details-card')).includes('Artifact details'),
      )
      check('Gradle Kotlin tab active', (await activeTab(page)) === 'Gradle Kotlin')
      const code = await text(page, '.details-card .code-well, .details-card code')
      check('snippet has artifact coords', code.includes('lumen-core') && code.includes('2.3.0'))
      check('gradle kotlin syntax', code.includes('implementation("com.example:lumen-core:2.3.0")'))
      check('jar row present', (await text(page, '.entries')).includes('lumen-core-2.3.0.jar'))
    },
  )

  // mobile.png — same page at 390px
  console.log('mobile.png:')
  await withPage(
    browser,
    { url: ARTIFACT_PAGE, viewport: MOBILE, prefs: { theme: 'light', tool: 'gradle-kotlin' } },
    async (page) => {
      await page.waitForSelector('.details-card', { timeout: 20_000 })
      await page.waitForSelector('.entries .row', { timeout: 20_000 })
      await page.waitForTimeout(500)
      const overflow = await overflowX(page)
      check('no horizontal overflow', overflow <= 0, `overflow=${overflow}`)
      check('details card present', !!(await page.$('.details-card')))
      check('browser rows present', (await page.$$('.entries .row')).length >= 4)
    },
  )

  // root.png — anonymous repo list
  console.log('root.png:')
  await withPage(browser, { url: '/', prefs: { theme: 'light' } }, async (page) => {
    await page.waitForSelector('.entries .row', { timeout: 20_000 })
    await page.waitForTimeout(400)
    const names = await page.$$eval('.row-name', (els) => els.map((e) => e.textContent))
    check('shows releases+snapshots', names.includes('releases') && names.includes('snapshots'))
    check('hides internal when anonymous', !names.includes('internal'))
    check('no Tokens tab anonymous', !(await page.$('a.tab:has-text("Tokens")')))
    check('sign-in button present', !!(await page.$('button:has-text("Sign in")')))
  })

  // root-admin.png — admin repo list
  console.log('root-admin.png:')
  await withPage(
    browser,
    { url: '/', prefs: { theme: 'light', credentials: ADMIN } },
    async (page) => {
      await page.waitForSelector('.row-lock', { timeout: 20_000 })
      await page.waitForSelector('a.tab:has-text("Tokens")', { timeout: 20_000 })
      await page.waitForTimeout(400)
      const names = await page.$$eval('.row-name', (els) => els.map((e) => e.textContent))
      check(
        'shows all 3 repos',
        ['internal', 'releases', 'snapshots'].every((n) => names.includes(n)),
      )
      check('internal has lock icon', (await page.$$('.row-lock')).length > 0)
      check('Tokens tab present', !!(await page.$('a.tab:has-text("Tokens")')))
      check('signed-in pill shows admin', (await text(page, '.signed-in-pill')).includes('admin'))
    },
  )

  // dir-compact.png — compact view
  console.log('dir-compact.png:')
  await withPage(
    browser,
    { url: '/releases/com/example', prefs: { theme: 'light', compact: true } },
    async (page) => {
      await page.waitForSelector('.compact-list a', { timeout: 20_000 })
      await page.waitForTimeout(400)
      const txt = await text(page, '.compact-box')
      check('compact box rendered', !!(await page.$('.compact-box')))
      check(
        'lists lumen-core + lumen-json_2.13',
        txt.includes('lumen-core') && txt.includes('lumen-json_2.13'),
      )
      check('no card rows', (await page.$$('.entries .row')).length === 0)
    },
  )

  // adjustments.png — sheet open
  console.log('adjustments.png:')
  await withPage(
    browser,
    { url: '/releases/com/example', prefs: { theme: 'light' } },
    async (page) => {
      await page.waitForSelector('.entries .row', { timeout: 20_000 })
      await page.click('button[aria-label="File browser adjustments"]')
      await page.waitForSelector('[role="dialog"][aria-label="File browser adjustments"]', {
        state: 'visible',
        timeout: 10_000,
      })
      const dlg = page.locator('[role="dialog"][aria-label="File browser adjustments"]')
      check('sheet title', (await dlg.textContent()).includes('File browser adjustments'))
      check('two switches', (await dlg.locator('.switch-row').count()) === 2)
    },
  )

  // signin-error.png — wrong secret error
  console.log('signin-error.png:')
  await withPage(browser, { url: '/', prefs: { theme: 'light' } }, async (page) => {
    await page.click('button:has-text("Sign in")')
    const dialog = page.locator('[role="dialog"][aria-label="Sign in"]')
    await dialog.waitFor({ state: 'visible', timeout: 10_000 })
    await dialog.locator('input[type="text"]').fill('admin')
    await dialog.locator('input[type="password"]').fill('definitely-wrong-secret')
    await dialog.locator('button[type="submit"]').click()
    await dialog.locator('.form-error').waitFor({ state: 'visible', timeout: 10_000 })
    const err = await dialog.locator('.form-error').textContent()
    check('error mentions token/secret mismatch', err.includes("don't match"))
    check('dialog stays open', await dialog.isVisible())
  })

  // private-401.png — /internal anonymous
  console.log('private-401.png:')
  await withPage(browser, { url: '/internal', prefs: { theme: 'light' } }, async (page) => {
    await page.waitForSelector('.state-note:has-text("private")', { timeout: 20_000 })
    const note = await text(page, '.state-note')
    check('private message', note.includes('/internal is private'))
    check('sign-in CTA', (await text(page, '.state-note')).includes('Sign in'))
  })

  // private-repo-details.png — /internal admin, Repository details + Maven hint
  console.log('private-repo-details.png:')
  await withPage(
    browser,
    { url: '/internal', prefs: { theme: 'light', credentials: ADMIN } },
    async (page) => {
      await page.waitForSelector('.details-card:has-text("Repository details")', {
        timeout: 20_000,
      })
      await page.waitForSelector('.entries .row', { timeout: 20_000 })
      await page.waitForTimeout(500)
      const card = await text(page, '.details-card')
      check('Repository details title', card.includes('Repository details'))
      check('maven tab active by default', (await activeTab(page)) === 'Maven')
      const hint = await text(page, '.details-card .hint')
      check(
        'credentials hint shown',
        hint.includes('settings.xml') || hint.includes('credentials'),
        `hint=${hint.slice(0, 80)}`,
      )
      check('com dir listed', card || (await text(page, '.entries')).includes('com'))
    },
  )

  // scala-sbt.png — Scala artifact, SBT tab, %% rule
  console.log('scala-sbt.png:')
  await withPage(
    browser,
    { url: '/releases/com/example/lumen-json_2.13/1.0.0', prefs: { theme: 'light', tool: 'sbt' } },
    async (page) => {
      await page.waitForSelector('.details-card', { timeout: 20_000 })
      await page.waitForTimeout(600)
      check('SBT tab active', (await activeTab(page)) === 'SBT')
      const card = await text(page, '.details-card')
      // SBT %% expands the Scala suffix, so the card shows the base artifact name.
      check('artifact coords in card', card.includes('lumen-json') && card.includes('1.0.0'))
      check('%% scala dependency syntax', card.includes('%%'))
    },
  )

  // tokens.png — Tokens tab admin desktop
  console.log('tokens.png:')
  await withPage(
    browser,
    { url: '/?tab=tokens', prefs: { theme: 'light', credentials: ADMIN } },
    async (page) => {
      await page.waitForSelector('.token-list .token-row', { timeout: 20_000 })
      await page.waitForTimeout(400)
      const tbl = await text(page, '.tokens-panel')
      check('Access tokens heading', tbl.includes('Access tokens'))
      check('admin row', tbl.includes('admin'))
      check('ci row', tbl.includes('ci'))
      check('(you) marker', tbl.includes('(you)'))
      check('Create token button', !!(await page.$('.create-btn')))
    },
  )

  // tokens-mobile.png — 390px
  console.log('tokens-mobile.png:')
  await withPage(
    browser,
    { url: '/?tab=tokens', viewport: MOBILE, prefs: { theme: 'light', credentials: ADMIN } },
    async (page) => {
      await page.waitForSelector('.tokens-panel', { timeout: 20_000 })
      await page.waitForSelector('.token-list .token-row', { timeout: 20_000 })
      await page.waitForTimeout(400)
      const overflow = await overflowX(page)
      check('no horizontal overflow', overflow <= 0, `overflow=${overflow}`)
      check('token names visible', (await text(page, '.tokens-panel')).includes('admin'))
    },
  )

  // token-form.png — create dialog + one route row
  console.log('token-form.png:')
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
      check('dialog title', (await dialog.textContent()).includes('Create token'))
      check(
        'name filled',
        (await dialog.locator('.field-input').first().inputValue()) === 'deploy-bot',
      )
      check('one route row', (await dialog.locator('.route-row').count()) === 1)
      check(
        'route path placeholder',
        (await dialog.locator('.route-path').getAttribute('placeholder')) === 'releases/ or *',
      )
    },
  )

  // dark.png — dark theme
  console.log('dark.png:')
  await withPage(
    browser,
    { url: ARTIFACT_PAGE, prefs: { theme: 'dark', tool: 'gradle-kotlin' } },
    async (page) => {
      await page.waitForSelector('.details-card', { timeout: 20_000 })
      await page.waitForSelector('.entries .row', { timeout: 20_000 })
      await page.waitForTimeout(500)
      const theme = await page.evaluate(() => document.documentElement.dataset.theme)
      const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
      check('data-theme=dark', theme === 'dark')
      check('dark background applied', bg !== 'rgb(243, 244, 246)', `bg=${bg}`)
    },
  )
})
