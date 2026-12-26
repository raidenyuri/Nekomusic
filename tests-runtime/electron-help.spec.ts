import { expect, test, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { join } from 'node:path'
import { mkdirSync, readFileSync } from 'node:fs'
import { generateSilentMp3, toBase64 } from './fixtures'

const ROOT = join(import.meta.dirname, '..')
const SCREENSHOT_DIR = join(ROOT, 'test-results', 'screenshots')
const FIXTURE = { name: 'neko-yardim.mp3', title: 'neko-yardim', frames: 1200 }

async function dropFixture(page: Page): Promise<void> {
  const base64 = toBase64(generateSilentMp3(FIXTURE.frames))
  await page.evaluate(([name, data]: [string, string]) => {
    const binary = atob(data)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index)
    }
    const transfer = new DataTransfer()
    transfer.items.add(new File([bytes], name, { type: 'audio/mpeg' }))
    const target = document.querySelector('.queue-panel')
    if (!target) {
      throw new Error('Kuyruk paneli bulunamadı')
    }
    target.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }))
  }, [FIXTURE.name, base64] as [string, string])
}

async function blurActiveElement(page: Page): Promise<void> {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
  })
}

async function setViewport(app: ElectronApplication, page: Page, width: number, height: number): Promise<void> {
  const windowHandle = await app.browserWindow(page)
  await windowHandle.evaluate((win: { setContentSize(width: number, height: number): void }, size) => {
    win.setContentSize(size.width, size.height)
  }, { width, height })
  await expect.poll(() => page.evaluate(() => `${window.innerWidth}x${window.innerHeight}`)).toBe(`${width}x${height}`)
}

async function expectDialogFits(page: Page, width: number, height: number): Promise<void> {
  const metrics = await page.evaluate(() => {
    const dialog = document.querySelector('.help-dialog')
    if (!(dialog instanceof HTMLElement)) {
      throw new Error('Yardım diyaloğu bulunamadı')
    }
    const rect = dialog.getBoundingClientRect()
    return {
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      documentWidth: document.documentElement.scrollWidth,
      scrollWidth: dialog.scrollWidth,
      clientWidth: dialog.clientWidth,
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom
    }
  })

  expect(metrics.viewportWidth).toBe(width)
  expect(metrics.viewportHeight).toBe(height)
  expect(metrics.documentWidth).toBeLessThanOrEqual(width + 1)
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1)
  expect(metrics.left).toBeGreaterThanOrEqual(-1)
  expect(metrics.right).toBeLessThanOrEqual(width + 1)
  expect(metrics.top).toBeGreaterThanOrEqual(-1)
  expect(metrics.bottom).toBeLessThanOrEqual(height + 1)
}

async function capture(page: Page, width: number, height: number, accent: 'purple' | 'blue'): Promise<void> {
  await expectDialogFits(page, width, height)
  mkdirSync(SCREENSHOT_DIR, { recursive: true })
  const path = join(SCREENSHOT_DIR, `${width}x${height}-help-${accent}.png`)
  await page.screenshot({ path, scale: 'css' })
  const png = readFileSync(path)
  expect({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) }).toEqual({ width, height })
}

test('Yardım gerçek Electron’da erişilebilir, responsive ve global kısayolları izole eder', async () => {
  test.setTimeout(180_000)
  const app = await _electron.launch({ args: [ROOT] })
  const pageErrors: string[] = []
  const consoleErrors: string[] = []

  try {
    const page = await app.firstWindow()
    page.on('pageerror', (error) => pageErrors.push(String(error)))
    page.on('console', (message) => {
      if (message.type() === 'error') {
        consoleErrors.push(message.text())
      }
    })
    await page.evaluate(async () => {
      await window.neko.queue.clear()
      window.localStorage.clear()
    })
    await page.reload()
    await dropFixture(page)
    await expect(page.locator('.queue-item-title', { hasText: FIXTURE.title })).toBeVisible()
    await expect(page.getByLabel('Şarkı ilerlemesi')).toBeEnabled()

    await blurActiveElement(page)
    await page.keyboard.press('Space')
    await expect(page.locator('.transport-button--primary')).toHaveAttribute('aria-label', 'Duraklat')

    const help = page.getByRole('button', { name: 'Yardım', exact: true })
    await help.click()
    await expect(page.getByRole('dialog', { name: 'NekoMusic Yardımı' })).toBeVisible()
    await expect(help).toHaveAttribute('aria-expanded', 'true')
    const close = page.getByRole('button', { name: 'Yardımı kapat', exact: true })
    await expect(close).toBeFocused()
    await expect(page.locator('.transport-button--primary')).toHaveAttribute('aria-label', 'Duraklat')

    // Diyalog açıkken Space arkadaki oynatmayı duraklatmamalı; çalma sürer.
    await blurActiveElement(page)
    await page.keyboard.press('Space')
    await expect(page.getByRole('dialog', { name: 'NekoMusic Yardımı' })).toBeVisible()
    await expect(page.locator('.transport-button--primary')).toHaveAttribute('aria-label', 'Duraklat')

    // Odak dışarıdaysa Tab ilk kontrolü getirir; tek kontrol üzerinde de tuzak sürer.
    await page.keyboard.press('Tab')
    await expect(close).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(close).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(close).toBeFocused()

    await setViewport(app, page, 1280, 720)
    await capture(page, 1280, 720, 'purple')

    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(help).toHaveAttribute('aria-expanded', 'false')
    await expect(help).toBeFocused()
    await expect(page.locator('.transport-button--primary')).toHaveAttribute('aria-label', 'Duraklat')

    await page.getByLabel('Renk', { exact: true }).selectOption('blue')
    await expect(page.locator('html')).toHaveAttribute('data-accent', 'blue')
    await setViewport(app, page, 1024, 768)
    await help.click()
    await expect(page.getByRole('dialog', { name: 'NekoMusic Yardımı' })).toBeVisible()
    await capture(page, 1024, 768, 'blue')
    await page.getByRole('button', { name: 'Yardımı kapat', exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(help).toBeFocused()

    // Kapanıştan sonra aynı global kısayol yeniden oynatıcıyı kontrol eder.
    await blurActiveElement(page)
    await page.keyboard.press('Space')
    await expect(page.locator('.transport-button--primary')).toHaveAttribute('aria-label', 'Oynat')

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  } finally {
    await app.close()
  }
})
