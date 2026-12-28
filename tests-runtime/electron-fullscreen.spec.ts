import { expect, test, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { join } from 'node:path'
import { mkdirSync, readFileSync } from 'node:fs'
import { generateCoveredMp3, toBase64 } from './fixtures'

const ROOT = join(import.meta.dirname, '..')
const SCREENSHOT_DIR = join(ROOT, 'test-results', 'screenshots')
const TRACK_TITLE = 'neko-fullscreen'

async function launch(): Promise<ElectronApplication> {
  return _electron.launch({ args: [ROOT] })
}

async function dropFile(page: Page, name: string, base64: string): Promise<void> {
  await page.evaluate(([fileName, data]: [string, string]) => {
    const binary = atob(data)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index)
    }
    const transfer = new DataTransfer()
    transfer.items.add(new File([bytes], fileName, { type: 'audio/mpeg' }))
    const target = document.querySelector('.queue-panel')
    if (!target) {
      throw new Error('Kuyruk paneli bulunamadı')
    }
    target.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }))
  }, [name, base64] as [string, string])
}

async function setViewport(app: ElectronApplication, page: Page, width: number, height: number): Promise<void> {
  const windowHandle = await app.browserWindow(page)
  await windowHandle.evaluate((win: { setContentSize(width: number, height: number): void }, size) => {
    win.setContentSize(size.width, size.height)
  }, { width, height })
  await expect.poll(() => page.evaluate(() => `${window.innerWidth}x${window.innerHeight}`)).toBe(`${width}x${height}`)
}

async function box(page: Page, selector: string): Promise<{ x: number; y: number; width: number; height: number }> {
  const value = await page.locator(selector).boundingBox()
  if (!value) {
    throw new Error(`Geometri bulunamadı: ${selector}`)
  }
  return value
}

async function captureFullscreen(page: Page, width: number, height: number): Promise<void> {
  const metrics = await page.locator('.player-bar').evaluate((element) => ({
    scrollWidth: element.scrollWidth,
    clientWidth: element.clientWidth,
    scrollHeight: element.scrollHeight,
    clientHeight: element.clientHeight,
    documentWidth: document.documentElement.scrollWidth
  }))
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1)
  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1)
  expect(metrics.documentWidth).toBeLessThanOrEqual(width + 1)

  mkdirSync(SCREENSHOT_DIR, { recursive: true })
  const path = join(SCREENSHOT_DIR, `${width}x${height}-fullscreen-player.png`)
  await page.screenshot({ path, scale: 'css' })
  const png = readFileSync(path)
  expect({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) }).toEqual({ width, height })
}

async function expectFullscreenGeometry(page: Page, width: number, height: number): Promise<void> {
  await page.locator('.player-bar').evaluate(async (element) => {
    await Promise.all(element.getAnimations().map((animation) => animation.finished))
  })
  const image = page.locator('.player-bar .player-cover .track-cover-image')
  await expect(image).toBeVisible()
  await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBe(16)
  const player = await box(page, '.player-bar')
  expect(Math.abs(player.x)).toBeLessThanOrEqual(1)
  expect(Math.abs(player.y)).toBeLessThanOrEqual(1)
  expect(Math.abs(player.width - width)).toBeLessThanOrEqual(1)
  expect(Math.abs(player.height - height)).toBeLessThanOrEqual(1)
  const cover = await box(page, '.player-bar .player-cover')
  expect(cover.width).toBeGreaterThan(300)
  expect(cover.x).toBeGreaterThanOrEqual(0)
  expect(cover.y).toBeGreaterThanOrEqual(0)
  expect(cover.x + cover.width).toBeLessThanOrEqual(width + 1)
  expect(cover.y + cover.height).toBeLessThanOrEqual(height + 1)
}

test('alt player yüzeyi uygulama içi tam ekranı açar, kontroller ve kapatma yolları görünüm durumunu korur', async () => {
  test.setTimeout(240_000)
  const app = await launch()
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

    await dropFile(page, `${TRACK_TITLE}.mp3`, toBase64(generateCoveredMp3(400)))
    await expect(page.locator('.queue-item-title', { hasText: TRACK_TITLE })).toBeVisible()
    const coverImage = page.locator('.player-cover .track-cover-image')
    await expect(coverImage).toBeVisible()
    await expect.poll(() => coverImage.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBe(16)

    await setViewport(app, page, 1280, 720)
    const collapsed = await box(page, '.player-bar')
    expect(collapsed.height).toBeLessThan(140)
    expect(Math.abs(collapsed.y + collapsed.height - 720)).toBeLessThanOrEqual(2)

    const surface = page.locator('.player-track .track-meta')
    const dialog = page.getByRole('dialog', { name: 'Şimdi Çalınan' })
    const region = page.getByRole('region', { name: 'Şimdi Çalınan' })
    const openButton = page.getByRole('button', { name: 'Tam ekran oynatıcıyı aç' })
    const closeButton = page.getByRole('button', { name: 'Tam ekran oynatıcıyı kapat' })

    await surface.click()
    await expect(dialog).toBeVisible()
    await expect(closeButton).toBeFocused()
    await expectFullscreenGeometry(page, 1280, 720)
    await captureFullscreen(page, 1280, 720)

    await page.getByRole('button', { name: 'Oynat', exact: true }).click()
    await expect(page.locator('.track-status')).toHaveText('Çalıyor')
    await expect(dialog).toBeVisible()
    await page.getByRole('button', { name: 'Duraklat', exact: true }).click()
    await expect(page.locator('.track-status')).toHaveText('Duraklatıldı')
    await page.getByRole('button', { name: 'Favorilere ekle' }).click()
    await expect(page.getByRole('button', { name: 'Favorilerden çıkar' })).toHaveAttribute('aria-pressed', 'true')
    await page.locator('#seek').click()
    await page.locator('#volume').click()
    await page.locator('.statistics-summary').click()
    await expect(page.locator('.statistics-panel')).toHaveAttribute('open', '')
    await page.locator('.statistics-summary').click()
    await expect(dialog).toBeVisible()

    await surface.click()
    await expect(region).toBeVisible()
    const restored = await box(page, '.player-bar')
    expect(Math.abs(restored.y - collapsed.y)).toBeLessThanOrEqual(1)
    expect(Math.abs(restored.height - collapsed.height)).toBeLessThanOrEqual(1)

    await openButton.click()
    await expect(dialog).toBeVisible()
    await expect(closeButton).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(region).toBeVisible()
    await expect(openButton).toBeFocused()

    await openButton.click()
    await expect(dialog).toBeVisible()
    await closeButton.click()
    await expect(region).toBeVisible()
    await expect(openButton).toBeFocused()

    await setViewport(app, page, 1024, 768)
    await openButton.click()
    await expect(dialog).toBeVisible()
    await expectFullscreenGeometry(page, 1024, 768)
    await captureFullscreen(page, 1024, 768)

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect.poll(() => page.locator('.player-bar').evaluate((element) => getComputedStyle(element).animationName)).toBe('none')
    await expect(closeButton).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(region).toBeVisible()

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  } finally {
    await app.close()
  }
})
