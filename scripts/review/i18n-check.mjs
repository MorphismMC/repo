// i18n smoke test: en default, zh via localStorage + browser locale, live toggle.
// Usage: node scripts/review/i18n-check.mjs
import { BASE, check, runReview } from './lib.mjs'

await runReview(async (browser) => {
  async function openPage(contextOpts = {}, storage = null) {
    const ctx = await browser.newContext(contextOpts)
    const page = await ctx.newPage()
    if (storage) await page.addInitScript(storage)
    await page.goto(BASE)
    await page.waitForSelector('.index-title', { timeout: 10_000 })
    return { ctx, page, text: await page.textContent('body') }
  }

  // 1. Explicit en-US browser locale renders English.
  {
    const { ctx, text, page } = await openPage({ locale: 'en-US' })
    check('en default: "Index of"', text.includes('Index of'))
    check('en default: "Sign in"', text.includes('Sign in'))
    check('en default: powered-by latin', text.includes('Powered by'))
    check('en html lang=en', (await page.getAttribute('html', 'lang')) === 'en')
    await ctx.close()
  }

  // 2. zh browser locale renders Chinese.
  {
    const { ctx, text, page } = await openPage({ locale: 'zh-CN' })
    check('zh browser: 目录', text.includes('目录'))
    check('zh browser: 登录 button', text.includes('登录'))
    check('zh browser: 由 Haven 驱动', text.includes('由 Haven 驱动'))
    check('zh browser: 概览 tab', text.includes('概览'))
    check('zh html lang=zh-CN', (await page.getAttribute('html', 'lang')) === 'zh-CN')
    await ctx.close()
  }

  // 3. Saved locale wins over browser locale.
  {
    const { ctx, text } = await openPage({ locale: 'zh-CN' }, () => {
      localStorage.setItem('haven-locale', 'en')
    })
    check('saved en beats zh browser', text.includes('Index of'))
    await ctx.close()
  }

  // 4. Globe menu lists locales, switching is live + persisted + flips html lang.
  {
    const { ctx, page } = await openPage({ locale: 'en-US' })
    await page.click('[aria-label="Switch language"]')
    const menu = page.locator('[role="menu"], [role="listbox"], .lang-menu').first()
    await menu.waitFor({ state: 'visible', timeout: 5000 })
    const items = await menu.locator('[role="menuitemradio"], .lang-item').allTextContents()
    check(
      'menu shows both locales',
      items.join(' ').includes('English') && items.join(' ').includes('简体中文'),
      JSON.stringify(items),
    )
    await page.click('.lang-item:has-text("简体中文")')
    await page.waitForSelector('.index-title')
    const text = await page.textContent('body')
    check('switch → zh body', text.includes('目录') && text.includes('概览'))
    check('switch → html lang', (await page.getAttribute('html', 'lang')) === 'zh-CN')
    check(
      'switch → persisted',
      (await page.evaluate(() => localStorage.getItem('haven-locale'))) === 'zh-CN',
    )
    await page.click('[aria-label="切换语言"]')
    await page.click('.lang-item:has-text("English")')
    await page.waitForSelector('.index-title')
    const text2 = await page.textContent('body')
    check('switch back → en', text2.includes('Index of'))
    await ctx.close()
  }
})
