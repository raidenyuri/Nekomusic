import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests-runtime',
  testMatch: '**/*.portable.ts',
  timeout: 300_000,
  workers: 1,
  reporter: [['list'], ['json', { outputFile: 'test-results/playwright-report.json' }]],
  use: {
    trace: 'off'
  }
})
