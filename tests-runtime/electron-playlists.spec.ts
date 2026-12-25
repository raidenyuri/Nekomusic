import { expect, test, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { join } from 'node:path'
import { mkdirSync, readFileSync } from 'node:fs'
import { generateSilentMp3, toBase64 } from './fixtures'

const FIXTURE_A = { name: 'neko-list-bir.mp3', title: 'neko-list-bir' }
const FIXTURE_B = { name: 'neko-list-iki.mp3', title: 'neko-list-iki' }
const PLAYLIST_NAME = 'Gece sürüşü'
const SCREENSHOT_DIR = join(import.meta.dirname, '..', 'test-results', 'screenshots')

async function dropFile(page: Page, name: string, base64: string): Promise<void> {
  await page.evaluate(
    ([fileName, data]: [string, string]) => {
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
      target.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }))
    },
    [name, base64] as [string, string]
  )
}

function queueItem(page: Page, title: string) {
  return page.locator('.queue-item-title', { hasText: title })
}

async function addTrack(page: Page, title: string): Promise<void> {
  const select = page.getByLabel('Ortak kitaplıktan şarkı seç', { exact: true })
  if (!(await select.isVisible())) {
    await page.getByRole('button', { name: 'Şarkı ekle', exact: true }).click()
  }
  await select.selectOption({ label: title })
  await page.getByRole('button', { name: 'Koleksiyona ekle', exact: true }).click()
}

async function readPlaybackState(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const state = (await window.neko.queue.load()).state
    const active = state.items.filter((item) => item.inQueue !== false)
    const current = state.items.find((item) => item.id === state.currentId)?.title ?? 'none'
    return `${active.map((item) => item.title).join(',')}|${state.items.length}|${current}`
  })
}

function readPngSize(path: string): { width: number; height: number } {
  const buffer = readFileSync(path)
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}

test('çalma listesi üyeliği, kuyruğa ekle ve tümünü çal gerçek Electron’da bağımsız çalışır', async () => {
  test.setTimeout(120_000)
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

    const bytesA = generateSilentMp3(400)
    const bytesB = generateSilentMp3(400)
    bytesB[bytesB.length - 1] = 1
    await dropFile(page, FIXTURE_A.name, toBase64(bytesA))
    await expect(queueItem(page, FIXTURE_A.title)).toBeVisible()
    await dropFile(page, FIXTURE_B.name, toBase64(bytesB))
    await expect(queueItem(page, FIXTURE_B.title)).toBeVisible()

    const listsTab = page.getByRole('tab', { name: 'Listeler', exact: true })
    const queueTab = page.getByRole('tab', { name: 'Kuyruk', exact: true })
    await listsTab.click()
    await page.getByRole('button', { name: 'Yeni liste', exact: true }).click()
    await page.getByRole('textbox', { name: 'Çalma listesi adı', exact: true }).fill(PLAYLIST_NAME)
    await page.getByRole('button', { name: 'Oluştur', exact: true }).click()
    await expect(page.getByRole('heading', { level: 3, name: PLAYLIST_NAME, exact: true })).toBeVisible()

    await addTrack(page, FIXTURE_B.title)
    await addTrack(page, FIXTURE_A.title)
    await expect(page.locator('.collection-item')).toHaveCount(2)
    await expect.poll(() => page.evaluate(() => {
      const playlists = JSON.parse(window.localStorage.getItem('nekomusic.playlists.v1') ?? '[]') as { tracks: unknown[] }[]
      return playlists[0]?.tracks.length ?? 0
    })).toBe(2)

    mkdirSync(SCREENSHOT_DIR, { recursive: true })
    const windowHandle = await app.browserWindow(page)
    await windowHandle.evaluate((win: { setContentSize(w: number, h: number): void }) => {
      win.setContentSize(1280, 720)
    })
    await expect.poll(() => page.evaluate(() => `${window.innerWidth}x${window.innerHeight}`)).toBe('1280x720')
    const screenshotPath = join(SCREENSHOT_DIR, '1280x720-playlists.png')
    await page.screenshot({ path: screenshotPath, scale: 'css' })
    expect(readPngSize(screenshotPath)).toEqual({ width: 1280, height: 720 })

    await page.getByRole('button', { name: 'Listelere dön', exact: true }).click()
    await queueTab.click()
    await page.getByRole('button', { name: `${FIXTURE_B.title} parçasını kuyruktan çıkar`, exact: true }).click()
    await expect(queueItem(page, FIXTURE_B.title)).toHaveCount(0)
    await expect(queueItem(page, FIXTURE_A.title)).toHaveAttribute('aria-current', 'true')
    await expect.poll(() => page.evaluate(() => {
      const playlists = JSON.parse(window.localStorage.getItem('nekomusic.playlists.v1') ?? '[]') as { tracks: unknown[] }[]
      return playlists[0]?.tracks.length ?? 0
    })).toBe(2)

    await listsTab.click()
    await page.getByRole('button', { name: `${PLAYLIST_NAME}, 2 şarkı`, exact: true }).click()
    await page.getByRole('button', { name: 'Kuyruğa ekle', exact: true }).click()
    await expect.poll(() => readPlaybackState(page)).toBe(`${FIXTURE_A.title},${FIXTURE_B.title}|2|${FIXTURE_A.title}`)

    await page.getByRole('button', { name: 'Tümünü çal', exact: true }).click()
    await expect.poll(() => readPlaybackState(page)).toBe(`${FIXTURE_B.title},${FIXTURE_A.title}|2|${FIXTURE_B.title}`)
    await expect(page.locator('h3.empty-title').first()).toHaveText(FIXTURE_B.title)
    await expect(page.locator('.track-status')).toHaveText('Çalıyor')
    await expect.poll(async () => Number(await page.locator('#seek').inputValue()), { timeout: 15000 }).toBeGreaterThan(0.1)
    await page.getByRole('button', { name: 'Duraklat', exact: true }).click()

    await page.getByRole('button', { name: `${FIXTURE_A.title} parçasını ${PLAYLIST_NAME} koleksiyonundan çıkar`, exact: true }).click()
    await expect(page.locator('.collection-item')).toHaveCount(1)
    await expect.poll(() => readPlaybackState(page)).toBe(`${FIXTURE_B.title},${FIXTURE_A.title}|2|${FIXTURE_B.title}`)
    await expect(page.getByRole('button', { name: 'Listeyi Filtrele', exact: true })).toHaveCount(0)

    await page.reload()
    await expect(queueItem(page, FIXTURE_A.title)).toBeVisible()
    await expect(queueItem(page, FIXTURE_B.title)).toHaveAttribute('aria-current', 'true')
    await listsTab.click()
    await page.getByRole('button', { name: `${PLAYLIST_NAME}, 1 şarkı`, exact: true }).click()
    await expect(page.locator('.collection-item')).toHaveCount(1)
    await expect(page.locator('.collection-item-title', { hasText: FIXTURE_B.title })).toBeVisible()
    await expect(page.locator('.collection-item-title', { hasText: FIXTURE_A.title })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Tüm şarkılar, 2 şarkı', exact: true })).toHaveCount(0)

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  } finally {
    await app.close()
  }
})
