import { expect, test, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { join } from 'node:path'
import { mkdirSync, readFileSync } from 'node:fs'
import { THEME_COLOR_SCHEMES } from '../src/renderer/src/settings/settings'

const ROOT = join(import.meta.dirname, '..')
const SCREENSHOT_DIR = join(ROOT, 'test-results', 'screenshots')
// İlk seçenek varsayılan dark olduğundan farklı bir değerle başla; her
// selectOption gerçek bir değişiklik ve change olayı üretsin.
const THEMES = ['midnight', 'light', 'night', 'sakura', 'matcha', 'karamel', 'dark'] as const

type ThemeId = (typeof THEMES)[number]

async function launch(): Promise<ElectronApplication> {
  return _electron.launch({ args: [ROOT] })
}

async function setViewport(
  app: ElectronApplication,
  page: Page,
  width: number,
  height: number
): Promise<void> {
  const windowHandle = await app.browserWindow(page)
  await windowHandle.evaluate((win: { setContentSize(width: number, height: number): void }, size) => {
    win.setContentSize(size.width, size.height)
  }, { width, height })
  await expect.poll(() => page.evaluate(() => `${window.innerWidth}x${window.innerHeight}`)).toBe(`${width}x${height}`)
}

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const report = await page.evaluate(() => {
    const content = document.querySelector('.content')
    const header = document.querySelector('.header-inner')
    if (!(content instanceof HTMLElement) || !(header instanceof HTMLElement)) {
      throw new Error('Ana layout bulunamadı')
    }
    const selectors = [
      '.header-inner',
      '.header-actions',
      '.content',
      '.now-playing-panel',
      '.queue-panel',
      '.queue-controls',
      '.playlist-controls'
    ]
    const bounds = selectors.map((selector) => {
      const element = document.querySelector(selector)
      if (!(element instanceof HTMLElement)) {
        throw new Error(`Layout öğesi bulunamadı: ${selector}`)
      }
      const rect = element.getBoundingClientRect()
      return { selector, left: rect.left, right: rect.right }
    })
    return {
      viewport: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      contentWidth: content.scrollWidth,
      contentClientWidth: content.clientWidth,
      headerWidth: header.scrollWidth,
      headerClientWidth: header.clientWidth,
      bounds
    }
  })

  expect(report.documentWidth).toBeLessThanOrEqual(report.viewport + 1)
  expect(report.contentWidth).toBeLessThanOrEqual(report.contentClientWidth + 1)
  expect(report.headerWidth).toBeLessThanOrEqual(report.headerClientWidth + 1)
  for (const bound of report.bounds) {
    expect(bound.left, bound.selector).toBeGreaterThanOrEqual(-1)
    expect(bound.right, bound.selector).toBeLessThanOrEqual(report.viewport + 1)
  }
}

async function capture(
  app: ElectronApplication,
  page: Page,
  theme: ThemeId,
  width: number,
  height: number
): Promise<void> {
  await setViewport(app, page, width, height)
  await page.locator('.content').evaluate((element) => {
    element.scrollTop = 0
  })
  await expectNoHorizontalOverflow(page)
  mkdirSync(SCREENSHOT_DIR, { recursive: true })
  const screenshot = join(SCREENSHOT_DIR, `${width}x${height}-theme-${theme}.png`)
  await page.screenshot({ path: screenshot, scale: 'css' })
  const png = readFileSync(screenshot)
  expect({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) }).toEqual({ width, height })
}

async function expectTheme(page: Page, theme: ThemeId): Promise<void> {
  await expect(page.getByLabel('Tema', { exact: true })).toHaveValue(theme)
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
  const colorScheme = THEME_COLOR_SCHEMES[theme]
  await expect(page.locator('html')).toHaveCSS('color-scheme', colorScheme)
  await expect.poll(() => page.evaluate(() => {
    const settings = JSON.parse(window.localStorage.getItem('nekomusic.settings.v1') ?? '{}') as { theme?: string }
    return settings.theme
  })).toBe(theme)
}

test('yedi tema gerçek Electron’da uygulanır, taşmaz ve process restart sonrası kalır', async () => {
  test.setTimeout(420_000)
  let app = await launch()
  const pageErrors: string[] = []
  const consoleErrors: string[] = []
  const attachErrorCollectors = (page: Page): void => {
    page.on('pageerror', (error) => pageErrors.push(String(error)))
    page.on('console', (message) => {
      if (message.type() === 'error') {
        consoleErrors.push(message.text())
      }
    })
  }

  try {
    let page = await app.firstWindow()
    attachErrorCollectors(page)
    await page.evaluate(async () => {
      await window.neko.queue.clear()
      window.localStorage.clear()
    })
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeVisible()

    for (const theme of THEMES) {
      await page.getByLabel('Tema', { exact: true }).selectOption(theme)
      await expectTheme(page, theme)
      await capture(app, page, theme, 1280, 720)
      await capture(app, page, theme, 1024, 768)

      // Her koyu/açık alternatifin gerçek process restart sonrası da uygulandığını
      // doğrula; yalnızca renderer state'ine güvenme.
      if (theme !== 'dark') {
        await app.close()
        app = await launch()
        page = await app.firstWindow()
        attachErrorCollectors(page)
        await expectTheme(page, theme)
      }
    }

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  } finally {
    await app.close()
  }
})
