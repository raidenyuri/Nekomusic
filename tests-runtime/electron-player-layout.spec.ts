import { expect, test, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { join } from 'node:path'
import { mkdirSync, readFileSync } from 'node:fs'
import { generateSilentMp3, toBase64 } from './fixtures'

const ROOT = join(import.meta.dirname, '..')
const SCREENSHOT_DIR = join(ROOT, 'test-results', 'screenshots')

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

async function dropFile(page: Page, name: string, base64: string): Promise<void> {
  await page.evaluate(([fileName, data]: [string, string]) => {
    const binary = atob(data)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index)
    }
    const file = new File([bytes], fileName, { type: 'audio/mpeg' })
    const transfer = new DataTransfer()
    transfer.items.add(file)
    const target = document.querySelector('.queue-panel')
    if (!target) {
      throw new Error('Kuyruk paneli bulunamadı')
    }
    target.dispatchEvent(new DragEvent('drop', {
      dataTransfer: transfer,
      bubbles: true,
      cancelable: true
    }))
  }, [name, base64] as [string, string])
}

async function playerBox(page: Page): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await page.locator('.player-bar').boundingBox()
  if (!box) {
    throw new Error('Alt çalma çubuğu bulunamadı')
  }
  return box
}

async function capture(page: Page, width: number, height: number, name: string): Promise<void> {
  mkdirSync(SCREENSHOT_DIR, { recursive: true })
  const path = join(SCREENSHOT_DIR, name)
  await page.screenshot({ path, scale: 'css' })
  const png = readFileSync(path)
  expect({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) }).toEqual({ width, height })
}

test('üç sekme, ortada kayan şarkılar ve en altta kalıcı çalma çubuğu gerçek Electron’da çalışır', async () => {
  test.setTimeout(240_000)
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

    for (let index = 0; index < 10; index += 1) {
      const base64 = toBase64(generateSilentMp3(40 + index))
      await dropFile(page, `layout-${String(index + 1).padStart(2, '0')}.mp3`, base64)
      await expect(page.locator('.queue-item')).toHaveCount(index + 1)
    }

    await expect(page.getByRole('tab')).toHaveCount(3)
    expect((await page.getByRole('tab').allTextContents()).map((label) => label.trim())).toEqual(['Kuyruk', 'Listeler', 'Favoriler'])

    for (const size of [{ width: 1280, height: 720 }, { width: 1024, height: 768 }] as const) {
      await setViewport(app, page, size.width, size.height)
      const before = await playerBox(page)
      expect(Math.abs(before.y + before.height - size.height)).toBeLessThanOrEqual(2)
      expect(before.x).toBe(0)
      expect(Math.abs(before.width - size.width)).toBeLessThanOrEqual(1)

      const scroll = await page.locator('.queue-list').evaluate((element) => ({
        scrollHeight: element.scrollHeight,
        clientHeight: element.clientHeight
      }))
      expect(scroll.scrollHeight).toBeGreaterThan(scroll.clientHeight)
      await page.locator('.queue-list').evaluate((element) => {
        element.scrollTop = element.scrollHeight
      })
      await expect.poll(() => page.locator('.queue-list').evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
      expect(await playerBox(page)).toEqual(before)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width + 1)

      await page.locator('.queue-list').evaluate((element) => {
        element.scrollTop = 0
      })
      await capture(page, size.width, size.height, `${size.width}x${size.height}-player-layout.png`)
    }

    const beforeTabChange = await playerBox(page)
    await page.getByRole('tab', { name: 'Favoriler', exact: true }).click()
    await expect(page.getByRole('tab', { name: 'Favoriler', exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('tabpanel', { name: 'Favoriler', exact: true })).toBeVisible()
    expect(await playerBox(page)).toEqual(beforeTabChange)

    await page.locator('.statistics-panel summary').click()
    await expect(page.locator('.statistics-panel')).toHaveAttribute('open', '')
    await expect(page.locator('.statistics-content')).toBeVisible()
    const popup = await page.locator('.statistics-content').boundingBox()
    const player = await playerBox(page)
    expect(popup).not.toBeNull()
    expect(popup?.y).toBeGreaterThanOrEqual(0)
    expect((popup?.y ?? 0) + (popup?.height ?? 0)).toBeLessThanOrEqual(player.y + 1)
    await capture(page, 1024, 768, '1024x768-player-statistics.png')

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  } finally {
    await app.close()
  }
})
