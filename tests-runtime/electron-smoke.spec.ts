import { expect, test, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { join } from 'node:path'
import { mkdirSync } from 'node:fs'

interface NekoGlobal {
  neko?: { version: string }
}

interface BrowserWindowBounds {
  width: number
  height: number
}

interface RendererErrorCollector {
  pageErrors: string[]
  consoleErrors: string[]
}

const SCREENSHOT_DIR = join(import.meta.dirname, '..', 'test-results', 'screenshots')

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

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    return {
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      bodyScrollWidth: document.body.scrollWidth
    }
  })
  expect(overflow.scrollWidth, `scrollWidth (${overflow.scrollWidth}) > clientWidth (${overflow.clientWidth})`).toBeLessThanOrEqual(overflow.clientWidth)
  expect(overflow.bodyScrollWidth).toBeLessThanOrEqual(overflow.clientWidth)
}

test('built uygulama başlar, arayüz kabuğu ve preload API görünür', async () => {
  const app: ElectronApplication = await _electron.launch({
    args: [join(import.meta.dirname, '..')]
  })

  try {
    const page = await app.firstWindow()
    const errors = collectRendererErrors(page)

    await expect(page.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Şimdi Çalınan' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Çalma Kuyruğu' })).toBeVisible()
    await expect(page.getByText('Çalan şarkı yok')).toBeVisible()
    await expect(page.getByText('Henüz şarkı eklenmedi.')).toBeVisible()

    const version = await page.evaluate(() => {
      return (window as unknown as NekoGlobal).neko?.version
    })
    expect(version).toBe('stage-1')

    mkdirSync(SCREENSHOT_DIR, { recursive: true })

    const windowHandle = await app.browserWindow(page)

    async function resizeWindow(bounds: BrowserWindowBounds): Promise<void> {
      await windowHandle.evaluate((win, b) => {
        win.setBounds(b)
      }, bounds)
    }

    // 1280x720: iki sütunlu düzen, yatay taşma yok
    await resizeWindow({ width: 1280, height: 720 })
    await page.waitForTimeout(300)
    await assertNoHorizontalOverflow(page)
    await page.screenshot({ path: join(SCREENSHOT_DIR, '1280x720.png') })

    // 1024x768: tek sütun, yatay taşma yok
    await resizeWindow({ width: 1024, height: 768 })
    await page.waitForTimeout(300)
    await assertNoHorizontalOverflow(page)
    await page.screenshot({ path: join(SCREENSHOT_DIR, '1024x768.png') })

    expect(errors.pageErrors, `pageerror: ${errors.pageErrors.join(' | ')}`).toEqual([])
    expect(errors.consoleErrors, `console error: ${errors.consoleErrors.join(' | ')}`).toEqual([])
  } finally {
    await app.close()
  }
})
