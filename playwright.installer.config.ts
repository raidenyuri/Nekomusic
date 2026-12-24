import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests-runtime',
  testMatch: '**/*.installer.ts',
  timeout: 300000,
  expect: {
    timeout: 15000,
  },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'test-results/playwright-report.json' }]],
  use: {
    headless: true,
  },
})
