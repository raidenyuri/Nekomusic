import { expect, test, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { join } from 'node:path'
import { mkdirSync, readFileSync } from 'node:fs'

const PLAYLIST_NAME = 'Kart listesi'
const SCREENSHOT_DIR = join(import.meta.dirname, '..', 'test-results', 'screenshots')

async function setViewport(app: ElectronApplication, page: Page, width: number, height: number): Promise<void> {
  const windowHandle = await app.browserWindow(page)
  await windowHandle.evaluate((win: { setContentSize(w: number, h: number): void }, size: [number, number]) => {
    win.setContentSize(size[0], size[1])
  }, [width, height] as [number, number])
  await expect.poll(async () => windowHandle.evaluate((win: { getContentSize(): [number, number] }) => {
    const [currentWidth, currentHeight] = win.getContentSize()
    return `${currentWidth}x${currentHeight}`
  })).toBe(`${width}x${height}`)
  await expect.poll(async () => page.evaluate(() => `${window.innerWidth}x${window.innerHeight}`)).toBe(`${width}x${height}`)
}

function readPngSize(path: string): { width: number; height: number } {
  const buffer = readFileSync(path)
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}

async function capture(page: Page, name: string, width: number, height: number): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  expect(await page.locator('.queue-panel').evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
  const path = join(SCREENSHOT_DIR, name)
  await page.screenshot({ path, scale: 'css' })
  expect(readPngSize(path)).toEqual({ width, height })
}

test('Tüm şarkılar, Favoriler ve liste kartları gerçek Electron’da Listeler içinde açılır', async () => {
  const app: ElectronApplication = await _electron.launch({ args: [join(import.meta.dirname, '..')] })

  try {
    const page = await app.firstWindow()
    const pageErrors: string[] = []
    const consoleErrors: string[] = []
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
    await expect(page.getByRole('heading', { level: 2, name: 'Çalma Akışı' })).toBeVisible()

    const listsTab = page.getByRole('tab', { name: 'Listeler', exact: true })
    const queueTab = page.getByRole('tab', { name: 'Kuyruk', exact: true })
    await expect(page.locator('.queue-heading-actions')).toHaveCount(0)
    await expect(page.locator('.favorites-count')).toHaveCount(0)
    await expect(page.getByPlaceholder('Şarkı adına göre ara…')).toHaveCount(0)
    await expect(page.getByLabel('Sıralama', { exact: true })).toHaveCount(0)

    await listsTab.click()
    await expect(listsTab).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('button', { name: 'Tüm şarkılar, 0 şarkı', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Favoriler, 0 şarkı', exact: true })).toBeVisible()
    await expect(page.getByText('Henüz çalma listen yok. Yeni liste düğmesiyle ilk listeni oluştur.', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Yeni liste', exact: true }).click()
    await page.getByRole('textbox', { name: 'Çalma listesi adı', exact: true }).fill(PLAYLIST_NAME)
    await page.getByRole('button', { name: 'Oluştur', exact: true }).click()
    await expect(page.getByRole('heading', { level: 3, name: PLAYLIST_NAME, exact: true })).toBeVisible()
    await expect(page.getByText('Bu koleksiyon henüz boş', { exact: true })).toBeVisible()
    await expect(listsTab).toHaveAttribute('aria-selected', 'true')
    await expect(queueTab).toHaveAttribute('aria-selected', 'false')
    await expect(page.getByRole('button', { name: 'Tüm şarkılar, 0 şarkı', exact: true })).toHaveCount(0)

    await page.getByRole('button', { name: 'Listelere dön', exact: true }).click()
    const playlistCard = page.getByRole('button', { name: `${PLAYLIST_NAME}, 0 şarkı`, exact: true })
    await expect(playlistCard).toBeVisible()
    const iconBox = await playlistCard.locator('.library-card-icon').boundingBox()
    expect(iconBox?.width).toBe(44)
    expect(iconBox?.height).toBe(44)

    mkdirSync(SCREENSHOT_DIR, { recursive: true })
    await setViewport(app, page, 1280, 720)
    await capture(page, '1280x720-library-cards.png', 1280, 720)
    await setViewport(app, page, 1024, 768)
    await capture(page, '1024x768-library-cards.png', 1024, 768)

    await page.reload()
    await listsTab.click()
    await expect(playlistCard).toBeVisible()
    await playlistCard.click()
    await expect(listsTab).toHaveAttribute('aria-selected', 'true')
    await expect(queueTab).toHaveAttribute('aria-selected', 'false')
    await expect(page.getByRole('heading', { level: 3, name: PLAYLIST_NAME, exact: true })).toBeVisible()
    await expect(page.getByText('Bu koleksiyon henüz boş', { exact: true })).toBeVisible()
    await setViewport(app, page, 1280, 720)
    await capture(page, '1280x720-collection-detail.png', 1280, 720)

    await page.getByRole('button', { name: 'Listelere dön', exact: true }).click()
    await page.getByRole('button', { name: 'Favoriler, 0 şarkı', exact: true }).click()
    await expect(listsTab).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('heading', { level: 3, name: 'Favoriler', exact: true })).toBeVisible()
    await expect(page.getByText('Bu koleksiyon henüz boş', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Tüm kuyruğu göster', exact: true })).toHaveCount(0)

    await page.getByRole('button', { name: 'Listelere dön', exact: true }).click()
    await queueTab.click()
    await expect(page.getByText('Müziklerini buraya bırak', { exact: true })).toBeVisible()
    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  } finally {
    await app.close()
  }
})
