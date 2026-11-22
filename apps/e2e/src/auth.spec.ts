import { test, expect, type Page } from '@playwright/test'

import { ADMIN, settle } from './seed.js'

async function signIn(page: Page, name: string, secret: string): Promise<void> {
  await settle(page)
  await page.getByRole('button', { name: 'Sign in' }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await settle(page)
  await dialog.locator('input[autocomplete="username"]').fill(name)
  await dialog.locator('input[autocomplete="current-password"]').fill(secret)
  await dialog.getByRole('button', { name: 'Sign in' }).click()
}

test('rejects wrong credentials with an inline error', async ({ page }) => {
  await page.goto('/')
  await signIn(page, ADMIN.name, 'wrong-secret')
  await expect(page.locator('.form-error')).toContainText("don't match")
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('sign-in reveals admin tabs, private repos and the token list', async ({ page }) => {
  await page.goto('/')
  await signIn(page, ADMIN.name, ADMIN.secret)
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await expect(page.getByRole('link', { name: 'Tokens' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Repositories' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Audit log' })).toBeVisible()
  await expect(page.locator('.row-name', { hasText: 'internal' })).toBeVisible()

  await page.getByRole('link', { name: 'Tokens' }).click()
  await expect(page).toHaveURL(/#\/\?tab=tokens/)
  const panel = page.getByRole('region', { name: 'Access tokens' })
  await expect(panel.getByText('e2e-admin')).toBeVisible()
  await expect(panel.getByText('e2e-ci')).toBeVisible()
})

test('sign out returns to the anonymous view', async ({ page }) => {
  await page.goto('/')
  await signIn(page, ADMIN.name, ADMIN.secret)
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('link', { name: 'Tokens' })).toHaveCount(0)
  await expect(page.locator('.row-name', { hasText: 'internal' })).toHaveCount(0)
})
