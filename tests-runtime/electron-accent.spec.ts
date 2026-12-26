import { expect, test, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { join } from 'node:path'
import { mkdirSync, readFileSync } from 'node:fs'
import type { AccentId } from '../src/renderer/src/settings/settings'

const ROOT = join(import.meta.dirname, '..')
const SCREENSHOT_DIR = join(ROOT, 'test-results', 'screenshots')
const ACCENTS: AccentId[] = ['blue', 'pink', 'red', 'green', 'purple']
const ACCENT_COLORS: Record<AccentId, string> = {
  purple: '#b79cff',
  blue: '#82b7ff',
  pink: '#ff8fc7',
  red: '#ff7b72',
  green: '#5ee6a8'
}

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
      '.library-tabs',
      '.queue-heading-row'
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
  accent: AccentId,
  width: number,
  height: number
): Promise<void> {
  await setViewport(app, page, width, height)
  await page.locator('.content').evaluate((element) => {
    element.scrollTop = 0
  })
  await expectNoHorizontalOverflow(page)
  mkdirSync(SCREENSHOT_DIR, { recursive: true })
  const screenshot = join(SCREENSHOT_DIR, `${width}x${height}-accent-${accent}.png`)
  await page.screenshot({ path: screenshot, scale: 'css' })
  const png = readFileSync(screenshot)
  expect({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) }).toEqual({ width, height })
}

async function expectAccent(page: Page, accent: AccentId, persisted = true): Promise<void> {
  await expect(page.getByLabel('Renk', { exact: true })).toHaveValue(accent)
  await expect(page.locator('html')).toHaveAttribute('data-accent', accent)
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(0, 0, 0)')
  for (const selector of ['.queue-panel', '.now-playing-panel']) {
    await expect(page.locator(selector)).toHaveCSS('background-color', 'rgb(0, 0, 0)')
    await expect(page.locator(selector)).toHaveCSS('background-image', 'none')
  }
  const colors = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement)
    const read = (name: string): string => style.getPropertyValue(name).trim()
    return {
      accent: read('--accent'),
      background: read('--bg'),
      surface: read('--surface'),
      surfaceRaised: read('--surface-raised'),
      control: read('--control-bg'),
      input: read('--input-bg'),
      item: read('--item-bg'),
      coverStart: read('--cover-start'),
      coverEnd: read('--cover-end')
    }
  })
  expect(colors).toEqual({
    accent: ACCENT_COLORS[accent],
    background: '#000000',
    surface: '#000000',
    surfaceRaised: '#000000',
    control: '#000000',
    input: '#000000',
    item: '#000000',
    coverStart: '#000000',
    coverEnd: '#000000'
  })
  if (persisted) {
    await expect.poll(() => page.evaluate(() => {
      const settings = JSON.parse(window.localStorage.getItem('nekomusic.settings.v1') ?? '{}') as { accent?: string }
      return settings.accent
    })).toBe(accent)
  }
}

test('tek AMOLED taban ve beş accent gerçek Electron’da uygulanır, taşmaz ve restart sonrası kalır', async () => {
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
    await expectAccent(page, 'purple', false)
    expect(await page.locator('html').getAttribute('data-theme')).toBeNull()

    for (const accent of ACCENTS) {
      await page.getByLabel('Renk', { exact: true }).selectOption(accent)
      await expectAccent(page, accent)
      await capture(app, page, accent, 1280, 720)
      await capture(app, page, accent, 1024, 768)

      if (accent !== 'purple') {
        await app.close()
        app = await launch()
        page = await app.firstWindow()
        attachErrorCollectors(page)
        await expectAccent(page, accent)
      }
    }

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  } finally {
    await app.close()
  }
})
