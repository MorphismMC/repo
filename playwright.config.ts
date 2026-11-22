import process from 'node:process'
import { defineConfig, devices } from '@playwright/test'

// Smoke specs in apps/e2e/src/ — run against `pnpm dev` locally, `pnpm preview` on CI.
const port = process.env.CI ? 4173 : 5173

export default defineConfig({
  testDir: './apps/e2e/src',
  // Seeds the local D1 (e2e tokens) + repos/artifacts via the API before any test.
  globalSetup: './apps/e2e/src/global-setup.ts',
  timeout: 30_000,
  expect: { timeout: 5000 },
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: `http://localhost:${port}`,
    // Specs assert English copy — pin the browser locale so zh-CN dev
    // machines don't render 中文 and fail the assertions.
    locale: 'en-US',
    // Entrance transitions become instant so Playwright's stability check
    // doesn't wait on animation frames (headed local runs stall otherwise).
    reducedMotion: 'reduce',
    trace: 'on-first-retry',
    // Headed local runs stall Playwright's stability checks on Windows (three
    // windows fighting for frames); `--headed` still forces headed when needed.
    headless: true,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: process.env.CI ? 'pnpm preview' : 'pnpm dev',
    port,
    reuseExistingServer: !process.env.CI,
  },
})
