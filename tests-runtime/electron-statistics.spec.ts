import { expect, test, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { join } from 'node:path'
import { mkdirSync, readFileSync } from 'node:fs'
import { generateSilentMp3, toBase64 } from './fixtures'

const FIXTURE = { name: 'neko-statistik.mp3', title: 'neko-statistik' }
const SCREENSHOT_DIR = join(import.meta.dirname, '..', 'test-results', 'screenshots')

interface StoredStatistic {
  libraryId: string
  title: string
  playCount: number
  listenedMs: number
  lastPlayedAt: number
}

async function dropFile(page: Page, name: string, base64: string): Promise<void> {
  await page.evaluate(
    ([fileName, data]: [string, string]) => {
      const binary = atob(data)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i)
      }
      const file = new File([bytes], fileName, { type: 'audio/mpeg' })
      const dt = new DataTransfer()
      dt.items.add(file)
      const target = document.querySelector('.queue-panel')
      if (!target) {
        throw new Error('Kuyruk paneli bulunamadı')
      }
      target.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }))
    },
    [name, base64] as [string, string]
  )
}

function readPngSize(path: string): { width: number; height: number } {
  const buffer = readFileSync(path)
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}

test('dinleme istatistikleri gerçek Electron audio olayları ve reload ile çalışır', async () => {
  const app: ElectronApplication = await _electron.launch({
    args: [join(import.meta.dirname, '..')]
  })

  try {
    const page = await app.firstWindow()
    const pageErrors: string[] = []
    const consoleErrors: string[] = []
    page.on('pageerror', (error) => {
      pageErrors.push(String(error))
    })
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
    await expect(page.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeVisible()
    // 400 frame yaklaşık 10,4 saniye sessizlik üretir; istatistik ölçümü için yeterince uzun.
    await dropFile(page, FIXTURE.name, toBase64(generateSilentMp3(400)))
    await expect(page.locator('.queue-item-title', { hasText: FIXTURE.title })).toBeVisible()

    const play = page.getByRole('button', { name: 'Oynat', exact: true })
    const pause = page.getByRole('button', { name: 'Duraklat', exact: true })
    await expect(play).toBeEnabled()
    await page.getByRole('button', { name: 'Sessize al' }).click()
    await play.click()
    await expect(pause).toBeVisible()
    await expect.poll(async () => page.locator('#seek').inputValue().then((value) => Number(value)), { timeout: 15000 }).toBeGreaterThan(0.2)
    await pause.click()
    await expect(page.locator('.track-status')).toHaveText('Duraklatıldı')

    const readStatistics = async (): Promise<StoredStatistic[]> => page.evaluate(() => {
      return JSON.parse(window.localStorage.getItem('nekomusic.statistics.v1') ?? '[]') as StoredStatistic[]
    })
    await expect.poll(async () => (await readStatistics())[0]?.listenedMs ?? 0).toBeGreaterThan(0)
    const pausedMilliseconds = (await readStatistics())[0]?.listenedMs ?? 0
    await page.waitForTimeout(400)
    expect((await readStatistics())[0]?.listenedMs).toBe(pausedMilliseconds)

    await page.locator('.statistics-panel summary').click()
    await expect(page.locator('.statistics-item-title')).toHaveText(FIXTURE.title)
    await expect(page.getByText('1 çalma', { exact: true })).toBeVisible()
    const stored = (await readStatistics())[0]
    expect(stored?.libraryId).toMatch(/^[a-f0-9]{64}$/)
    expect(stored?.playCount).toBe(1)
    expect(stored?.lastPlayedAt).toBeGreaterThan(0)
    expect(() => new Date(stored?.lastPlayedAt ?? 0).toISOString()).not.toThrow()

    const windowHandle = await app.browserWindow(page)
    await windowHandle.evaluate((win: { setContentSize(w: number, h: number): void }) => {
      win.setContentSize(1280, 720)
    })
    await expect.poll(async () => page.evaluate(() => `${window.innerWidth}x${window.innerHeight}`)).toBe('1280x720')
    mkdirSync(SCREENSHOT_DIR, { recursive: true })
    const screenshotPath = join(SCREENSHOT_DIR, '1280x720-statistics.png')
    await page.screenshot({ path: screenshotPath, scale: 'css' })
    expect(readPngSize(screenshotPath)).toEqual({ width: 1280, height: 720 })

    await play.click()
    await expect(page.locator('.track-status')).toHaveText('Çalıyor')
    await pause.click()
    await expect(page.locator('.track-status')).toHaveText('Duraklatıldı')
    expect((await readStatistics())[0]?.playCount).toBe(1)

    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeVisible()
    await page.locator('.statistics-panel summary').click()
    await expect(page.locator('.statistics-item-title')).toHaveText(FIXTURE.title)
    await expect(page.getByText('1 çalma', { exact: true })).toBeVisible()
    expect((await readStatistics())[0]?.listenedMs).toBeGreaterThan(0)

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  } finally {
    await app.close()
  }
})
