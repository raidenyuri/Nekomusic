import { expect, test, type Locator, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { join } from 'node:path'
import { mkdirSync, readFileSync } from 'node:fs'
import { generateCoveredMp3, generateSilentMp3, toBase64 } from './fixtures'

const ROOT = join(import.meta.dirname, '..')
const SCREENSHOT_DIR = join(ROOT, 'test-results', 'screenshots')
const COVERED = { name: 'neko-kapak.mp3', title: 'neko-kapak' }
const PLAIN = { name: 'neko-notasiz.mp3', title: 'neko-notasiz' }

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

function queueItem(page: Page, title: string): Locator {
  return page.locator('.queue-item-title', { hasText: title })
}

async function expectDecodedCover(image: Locator): Promise<void> {
  await expect(image).toBeVisible()
  await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBe(16)
  expect(await image.evaluate((element) => (element as HTMLImageElement).naturalHeight)).toBe(16)
  expect((await image.getAttribute('src'))?.startsWith('blob:')).toBe(true)
}

async function readPersistedSummary(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const state = (await window.neko.queue.load()).state
    const active = state.items.filter((item) => item.inQueue !== false)
    const currentTitle = state.items.find((item) => item.id === state.currentId)?.title ?? 'none'
    const serialized = JSON.stringify(state)
    return [
      active.length,
      state.items.length,
      currentTitle,
      state.sort,
      serialized.includes('coverUrl'),
      serialized.includes('blob:')
    ].join(':')
  })
}

async function setViewport(app: ElectronApplication, page: Page, width: number, height: number): Promise<void> {
  const windowHandle = await app.browserWindow(page)
  await windowHandle.evaluate((win: { setContentSize(width: number, height: number): void }, size) => {
    win.setContentSize(size.width, size.height)
  }, { width, height })
  await expect.poll(() => page.evaluate(() => `${window.innerWidth}x${window.innerHeight}`)).toBe(`${width}x${height}`)
}

async function capture(page: Page, width: number, height: number, name: string): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1)
  mkdirSync(SCREENSHOT_DIR, { recursive: true })
  const path = join(SCREENSHOT_DIR, name)
  await page.screenshot({ path, scale: 'css' })
  const png = readFileSync(path)
  expect({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) }).toEqual({ width, height })
}

test('MP3 kapakları çevrimdışı decode edilir, kalıcı DTO temiz kalır ve restart sonrası yeniden oluşur', async () => {
  test.setTimeout(240_000)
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

    await dropFile(page, COVERED.name, toBase64(generateCoveredMp3(400)))
    await expect(queueItem(page, COVERED.title)).toBeVisible()
    await dropFile(page, PLAIN.name, toBase64(generateSilentMp3(401)))
    await expect(queueItem(page, PLAIN.title)).toBeVisible()

    await expectDecodedCover(page.locator('.player-cover .track-cover-image'))
    const coveredRow = page.locator('.queue-item', { hasText: COVERED.title })
    const plainRow = page.locator('.queue-item', { hasText: PLAIN.title })
    await expectDecodedCover(coveredRow.locator('.track-cover-image'))
    await expect(plainRow.locator('.track-cover-image')).toHaveCount(0)
    await expect(plainRow.locator('.queue-item-index')).toHaveText('2')
    await expect.poll(() => readPersistedSummary(page)).toBe('2:2:neko-kapak:added:false:false')

    await page.getByRole('button', { name: 'Oynat', exact: true }).click()
    await expect(page.locator('.track-status')).toHaveText('Çalıyor')
    await expect.poll(async () => Number(await page.locator('#seek').inputValue()), { timeout: 15000 }).toBeGreaterThan(0.2)
    await page.getByRole('button', { name: 'Duraklat', exact: true }).click()
    await expect(page.locator('.track-status')).toHaveText('Duraklatıldı')

    await page.getByRole('tab', { name: 'Listeler', exact: true }).click()
    await page.getByRole('button', { name: 'Tüm şarkılar, 2 şarkı', exact: true }).click()
    await expect(page.locator('.collection-item')).toHaveCount(2)
    await expectDecodedCover(page.locator('.collection-item', { hasText: COVERED.title }).locator('.track-cover-image'))
    await expect(page.locator('.collection-item', { hasText: PLAIN.title }).locator('.track-cover-image')).toHaveCount(0)
    await page.getByRole('button', { name: 'Listelere dön', exact: true }).click()
    await page.getByRole('tab', { name: 'Kuyruk', exact: true }).click()

    for (const size of [{ width: 1280, height: 720 }, { width: 1024, height: 768 }] as const) {
      await setViewport(app, page, size.width, size.height)
      await capture(page, size.width, size.height, `${size.width}x${size.height}-cover-art.png`)
    }

    await app.close()
    app = await launch()
    page = await app.firstWindow()
    attachErrorCollectors(page)
    await expect(queueItem(page, COVERED.title)).toBeVisible()
    await expect(queueItem(page, PLAIN.title)).toBeVisible()
    await expectDecodedCover(page.locator('.player-cover .track-cover-image'))
    await expectDecodedCover(page.locator('.queue-item', { hasText: COVERED.title }).locator('.track-cover-image'))
    await expect(page.locator('.track-status')).toHaveText('Hazır')
    await expect.poll(() => readPersistedSummary(page)).toBe('2:2:neko-kapak:added:false:false')

    await queueItem(page, PLAIN.title).click()
    await expect(page.locator('.player-cover .track-cover-image')).toHaveCount(0)
    await expect(page.locator('.player-cover > svg')).toBeVisible()
    await expect(queueItem(page, PLAIN.title)).toHaveAttribute('aria-current', 'true')

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  } finally {
    await app.close()
  }
})
