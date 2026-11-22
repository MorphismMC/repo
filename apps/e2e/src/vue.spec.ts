import { test, expect } from '@playwright/test'

import { SITE_TITLE } from './seed.js'

// Static assets answer "/" (index.html) before the Worker runs; every other
// bare path reaches the Worker and is always Maven — the SPA itself only
// occupies hash routes (/#/...).
test('serves the SPA at /', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle(SITE_TITLE)
  await expect(page.getByRole('link', { name: SITE_TITLE })).toBeVisible()
  await expect(page.getByText('Powered by Haven')).toBeVisible()
  await expect(page.getByRole('heading', { name: /Index of/ })).toBeVisible()
})

test('challenges /api requests with a JSON 401', async ({ request }) => {
  const res = await request.get('/api/tokens')
  expect(res.status()).toBe(401)
  expect(res.headers()['www-authenticate']).toContain('Basic realm=')
  expect(await res.json()).toEqual({ errors: ['Unauthorized'] })
})

test('unmatched /api paths return a JSON 404', async ({ request }) => {
  const res = await request.get('/api/no-such-route')
  expect(res.status()).toBe(404)
  expect(await res.json()).toEqual({ errors: ['Not Found'] })
})
