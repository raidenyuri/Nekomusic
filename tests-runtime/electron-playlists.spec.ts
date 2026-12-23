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

function queueItemLocator(page: Page, title: string) {
  return page.locator('.queue-item-title', { hasText: title })
}

function readPngSize(path: string): { width: number; height: number } {
  const buffer = readFileSync(path)
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}

test('çalma listeleri gerçek Electron reload ve içerik kimliğiyle çalışır', async () => {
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

    await page.evaluate(() => window.localStorage.clear())
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeVisible()

    const bytesA = generateSilentMp3(4)
    const bytesB = generateSilentMp3(4)
    bytesB[10] = 1
    await dropFile(page, FIXTURE_A.name, toBase64(bytesA))
    await expect(queueItemLocator(page, FIXTURE_A.title)).toBeVisible()
    await dropFile(page, FIXTURE_B.name, toBase64(bytesB))
    await expect(queueItemLocator(page, FIXTURE_B.title)).toBeVisible()

    await page.getByRole('button', { name: 'Yeni Liste', exact: true }).click()
    await page.getByRole('textbox', { name: 'Çalma listesi adı', exact: true }).fill(PLAYLIST_NAME)
    await page.getByRole('button', { name: 'Oluştur', exact: true }).click()
    const playlistSelect = page.getByRole('combobox', { name: 'Çalma listesi', exact: true })
    const playlistId = await playlistSelect.inputValue()
    expect(playlistId).not.toBe('')
    await expect(playlistSelect.locator('option:checked')).toHaveText(`${PLAYLIST_NAME} (0)`)

    await page.getByRole('button', { name: `${FIXTURE_A.title} parçasını ${PLAYLIST_NAME} listesine ekle`, exact: true }).click()
    await expect(page.getByRole('button', { name: `${FIXTURE_A.title} parçasını ${PLAYLIST_NAME} listesinden çıkar`, exact: true })).toBeVisible()
    await expect(playlistSelect.locator('option:checked')).toHaveText(`${PLAYLIST_NAME} (1)`)

    await page.getByRole('button', { name: 'Listeyi Filtrele', exact: true }).click()
    await expect(queueItemLocator(page, FIXTURE_A.title)).toBeVisible()
    await expect(queueItemLocator(page, FIXTURE_B.title)).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 3, name: FIXTURE_A.title, exact: true })).toBeVisible()

    mkdirSync(SCREENSHOT_DIR, { recursive: true })
    const windowHandle = await app.browserWindow(page)
    await windowHandle.evaluate((win: { setContentSize(w: number, h: number): void }) => {
      win.setContentSize(1280, 720)
    })
    await expect.poll(async () => windowHandle.evaluate((win: { getContentSize(): [number, number] }) => {
      const [width, height] = win.getContentSize()
      return `${width}x${height}`
    })).toBe('1280x720')
    await expect.poll(async () => page.evaluate(() => `${window.innerWidth}x${window.innerHeight}`)).toBe('1280x720')
    const screenshotPath = join(SCREENSHOT_DIR, '1280x720-playlists.png')
    await page.screenshot({ path: screenshotPath, scale: 'css' })
    expect(readPngSize(screenshotPath)).toEqual({ width: 1280, height: 720 })

    // Renderer reload: kuyruk sıfırlanır, liste ve üyelik kaydı kalır.
    await page.reload()
    await expect(page.getByText('Müziklerini buraya bırak')).toBeVisible()
    await expect(playlistSelect).toHaveValue('')
    await expect(page.getByRole('option', { name: `${PLAYLIST_NAME} (1)`, exact: true })).toHaveCount(1)
    await playlistSelect.selectOption(playlistId)
    await page.getByRole('button', { name: 'Listeyi Filtrele', exact: true }).click()
    await expect(page.getByText('Kayıtlı çalma listen burada')).toBeVisible()
    await page.getByRole('button', { name: 'Liste Filtresini Kapat', exact: true }).click()

    await dropFile(page, FIXTURE_A.name, toBase64(bytesA))
    await expect(queueItemLocator(page, FIXTURE_A.title)).toBeVisible()
    await dropFile(page, FIXTURE_B.name, toBase64(bytesB))
    await expect(queueItemLocator(page, FIXTURE_B.title)).toBeVisible()
    await expect(page.getByRole('button', { name: `${FIXTURE_A.title} parçasını ${PLAYLIST_NAME} listesinden çıkar`, exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: `${FIXTURE_B.title} parçasını ${PLAYLIST_NAME} listesine ekle`, exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Listeyi Filtrele', exact: true }).click()
    await page.getByRole('button', { name: `${FIXTURE_A.title} parçasını ${PLAYLIST_NAME} listesinden çıkar`, exact: true }).click()
    await expect(playlistSelect.locator('option:checked')).toHaveText(`${PLAYLIST_NAME} (0)`)
    await expect(page.getByText('Çalma listesinde kuyrukta eşleşen şarkı yok.')).toBeVisible()
    await expect(page.getByRole('heading', { level: 3, name: FIXTURE_A.title, exact: true })).toBeVisible()
    await expect(page.getByText('2 şarkı', { exact: true })).toBeVisible()

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  } finally {
    await app.close()
  }
})
