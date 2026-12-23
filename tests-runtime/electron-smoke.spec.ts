import { expect, test, type Page } from '@playwright/test'
import { _electron } from 'playwright'
import { join } from 'node:path'

interface NekoGlobal {
  neko?: { version: string }
}

interface RendererErrorCollector {
  pageErrors: string[]
  consoleErrors: string[]
}

function collectRendererErrors(page: Page): RendererErrorCollector {
  const collector: RendererErrorCollector = {
    pageErrors: [],
    consoleErrors: []
  }

  page.on('pageerror', (error) => {
    collector.pageErrors.push(String(error))
  })

  page.on('console', (message) => {
    if (message.type() === 'error') {
      collector.consoleErrors.push(message.text())
    }
  })

  return collector
}

test('built uygulama başlar, başlık ve preload API görünür', async () => {
  const app = await _electron.launch({
    args: [join(import.meta.dirname, '..')]
  })

  try {
    const page = await app.firstWindow()
    const errors = collectRendererErrors(page)

    await expect(page.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeVisible()
    await expect(page.getByText('Stage 1: Proje iskeleti hazır')).toBeVisible()

    const version = await page.evaluate(() => {
      return (window as unknown as NekoGlobal).neko?.version
    })
    expect(version).toBe('stage-1')

    await page.waitForTimeout(500)

    expect(errors.pageErrors, `pageerror: ${errors.pageErrors.join(' | ')}`).toEqual([])
    expect(errors.consoleErrors, `console error: ${errors.consoleErrors.join(' | ')}`).toEqual([])
  } finally {
    await app.close()
  }
})
