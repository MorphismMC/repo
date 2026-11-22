import { test, expect } from '@playwright/test'

import { ADMIN, ARTIFACT_DIR, ARTIFACT_JAR, ARTIFACT_POM, PRIVATE_JAR, settle } from './seed.js'

const admin = `Basic ${Buffer.from(`${ADMIN.name}:${ADMIN.secret}`).toString('base64')}`

test('anonymous overview lists public repos only', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Index of/ })).toBeVisible()
  await expect(page.locator('.row-name', { hasText: 'releases' })).toBeVisible()
  await expect(page.locator('.row-name', { hasText: 'snapshots' })).toBeVisible()
  await expect(page.locator('.row-name', { hasText: 'internal' })).toHaveCount(0)
})

test('clicking a repo row navigates into its hash route', async ({ page }) => {
  await page.goto('/')
  await settle(page)
  await page.locator('.row-name', { hasText: 'releases' }).first().click()
  await expect(page).toHaveURL(/#\/releases/)
  await expect(page.getByRole('heading', { name: /Index of \/releases/ })).toBeVisible()
  await expect(page.locator('.row-name', { hasText: 'com' })).toBeVisible()
})

test('artifact directory deep link renders files and the details card', async ({ page }) => {
  await page.goto(`/#${ARTIFACT_DIR}`)
  await expect(page.locator('.row-name', { hasText: 'app-1.0.jar' })).toBeVisible()
  await expect(page.locator('.row-name', { hasText: 'app-1.0.pom' })).toBeVisible()
  await expect(page.locator('.details-card')).toContainText('com.example')
})

test('file rows link to real Maven paths', async ({ page }) => {
  await page.goto(`/#${ARTIFACT_DIR}`)
  const jar = page.locator(`a[href$="app-1.0.jar"]`).first()
  await expect(jar).toHaveAttribute('href', ARTIFACT_JAR)
})

test('artifact paths serve bytes to Maven clients, never the SPA', async ({ request }) => {
  const res = await request.get(ARTIFACT_JAR)
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).not.toContain('html')
  expect(await res.text()).toBe('e2e-jar-bytes')

  const pom = await request.get(ARTIFACT_POM)
  expect(pom.status()).toBe(200)
  expect(await pom.text()).toContain('<artifactId>app</artifactId>')
})

test('bare directory paths are Maven responses, not the SPA', async ({ request }) => {
  const res = await request.get('/releases/com/')
  expect(res.headers()['content-type'] ?? '').not.toContain('html')
  expect([401, 404]).toContain(res.status())
})

test('private artifacts challenge anonymous clients', async ({ request }) => {
  const anon = await request.get(PRIVATE_JAR)
  expect(anon.status()).toBe(401)
  expect(anon.headers()['www-authenticate']).toContain('Basic realm=')

  const authed = await request.get(PRIVATE_JAR, { headers: { authorization: admin } })
  expect(authed.status()).toBe(200)
  expect(await authed.text()).toBe('e2e-secret-jar')
})
