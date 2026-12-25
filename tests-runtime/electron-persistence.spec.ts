import { expect, test, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { join } from 'node:path'
import { mkdirSync, readFileSync } from 'node:fs'
import { generateSilentMp3, toBase64 } from './fixtures'

const ROOT = join(import.meta.dirname, '..')
const SCREENSHOT_DIR = join(ROOT, 'test-results', 'screenshots')
const FIXTURE_A = { name: 'neko-kalici-bir.mp3', title: 'neko-kalici-bir' }
const FIXTURE_B = { name: 'neko-kalici-iki.mp3', title: 'neko-kalici-iki' }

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
    const file = new File([bytes], fileName, { type: 'audio/mpeg' })
    const transfer = new DataTransfer()
    transfer.items.add(file)
    const target = document.querySelector('.queue-panel')
    if (!target) {
      throw new Error('Kuyruk paneli bulunamadı')
    }
    target.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }))
  }, [name, base64] as [string, string])
}

function queueItem(page: Page, title: string) {
  return page.locator('.queue-item-title', { hasText: title })
}

async function setVolume(page: Page, value: number): Promise<void> {
  await page.locator('#volume').evaluate((element, nextValue) => {
    const input = element as HTMLInputElement
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    setter?.call(input, String(nextValue))
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }, value)
}

async function readPersistedSummary(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const state = (await window.neko.queue.load()).state
    const active = state.items.filter((item) => item.inQueue !== false)
    const currentTitle = state.items.find((item) => item.id === state.currentId)?.title ?? 'none'
    return `${active.length}:${state.items.length}:${currentTitle}:${state.sort}`
  })
}

test('ortak kitaplık ve aktif kuyruk gerçek process restart sonrası byte\'ları ile geri yüklenir', async () => {
  test.setTimeout(180_000)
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
    await expect(page.getByText('Müziklerini buraya bırak')).toBeVisible()

    await dropFile(page, FIXTURE_A.name, toBase64(generateSilentMp3(400)))
    await expect(queueItem(page, FIXTURE_A.title)).toBeVisible()
    await dropFile(page, FIXTURE_B.name, toBase64(generateSilentMp3(401)))
    await expect(queueItem(page, FIXTURE_B.title)).toBeVisible()

    await setVolume(page, 37)
    await expect(page.locator('#volume')).toHaveValue('37')
    await page.getByRole('button', { name: 'Sessize al' }).click()
    await expect(page.getByRole('button', { name: 'Sesi aç' })).toBeVisible()
    await queueItem(page, FIXTURE_B.title).click()
    await expect(queueItem(page, FIXTURE_B.title)).toHaveAttribute('aria-current', 'true')
    await page.getByRole('button', { name: `${FIXTURE_A.title} parçasını kuyruktan çıkar`, exact: true }).click()
    await expect(queueItem(page, FIXTURE_A.title)).toHaveCount(0)
    await expect(queueItem(page, FIXTURE_B.title)).toHaveAttribute('aria-current', 'true')
    await expect(page.getByLabel('Sıralama', { exact: true })).toHaveCount(0)
    await expect.poll(() => readPersistedSummary(page)).toBe(`1:2:${FIXTURE_B.title}:added`)
    await expect.poll(() => page.evaluate(() => {
      const settings = JSON.parse(window.localStorage.getItem('nekomusic.settings.v1') ?? '{}') as { volume?: number; muted?: boolean }
      return `${settings.volume}:${settings.muted}`
    })).toBe('0.37:true')

    // Renderer reload değil: Electron process tamamen kapanır ve yeniden başlar.
    await app.close()
    app = await launch()
    page = await app.firstWindow()
    attachErrorCollectors(page)

    await expect(queueItem(page, FIXTURE_A.title)).toHaveCount(0)
    await expect(queueItem(page, FIXTURE_B.title)).toBeVisible()
    await expect(queueItem(page, FIXTURE_B.title)).toHaveAttribute('aria-current', 'true')
    await expect(page.getByLabel('Sıralama', { exact: true })).toHaveCount(0)
    await expect(page.locator('#volume')).toHaveValue('37')
    await expect(page.getByRole('button', { name: 'Sesi aç' })).toBeVisible()
    await expect(page.locator('.track-status')).toHaveText('Hazır')
    await expect(page.getByRole('button', { name: 'Oynat', exact: true })).toBeEnabled()

    await page.getByRole('button', { name: 'Oynat', exact: true }).click()
    await expect.poll(async () => Number(await page.locator('#seek').inputValue()), { timeout: 15000 }).toBeGreaterThan(0.2)
    await page.getByRole('button', { name: 'Duraklat', exact: true }).click()
    await expect(page.locator('.track-status')).toHaveText('Duraklatıldı')

    const listsTab = page.getByRole('tab', { name: 'Listeler', exact: true })
    await listsTab.click()
    await expect(page.getByRole('button', { name: 'Tüm şarkılar, 2 şarkı', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Tüm şarkılar, 2 şarkı', exact: true }).click()
    await expect(page.locator('.collection-item')).toHaveCount(2)
    await expect(page.getByText('Yalnızca ortak kitaplıkta', { exact: true })).toBeVisible()
    await expect(page.getByText('Aktif kuyrukta', { exact: true })).toBeVisible()

    // Process restart sonrası kitaplıkta kalan A kaydının byte'ı gerçekten çalar.
    await page.getByRole('button', { name: `${FIXTURE_A.title} parçasını şimdi çal`, exact: true }).click()
    await expect(page.locator('h3.empty-title').first()).toHaveText(FIXTURE_A.title)
    await expect(page.locator('.track-status')).toHaveText('Çalıyor')
    await expect.poll(async () => Number(await page.locator('#seek').inputValue()), { timeout: 15000 }).toBeGreaterThan(0.2)
    await page.getByRole('button', { name: 'Duraklat', exact: true }).click()
    await expect.poll(() => readPersistedSummary(page)).toBe(`2:2:${FIXTURE_A.title}:added`)

    const windowHandle = await app.browserWindow(page)
    await windowHandle.evaluate((win: { setContentSize(width: number, height: number): void }) => {
      win.setContentSize(1280, 720)
    })
    await expect.poll(() => page.evaluate(() => `${window.innerWidth}x${window.innerHeight}`)).toBe('1280x720')
    mkdirSync(SCREENSHOT_DIR, { recursive: true })
    const screenshot = join(SCREENSHOT_DIR, '1280x720-persistence.png')
    await page.screenshot({ path: screenshot, scale: 'css' })
    const png = readFileSync(screenshot)
    expect({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) }).toEqual({ width: 1280, height: 720 })

    // Üçüncü process: yeniden aktif edilen A ve mevcut B birlikte, current A olarak gelir.
    await app.close()
    app = await launch()
    page = await app.firstWindow()
    attachErrorCollectors(page)
    await expect(queueItem(page, FIXTURE_A.title)).toHaveAttribute('aria-current', 'true')
    await expect(queueItem(page, FIXTURE_B.title)).toBeVisible()
    await expect(page.locator('#volume')).toHaveValue('37')
    await expect(page.locator('.track-status')).toHaveText('Hazır')
    await expect.poll(() => readPersistedSummary(page)).toBe(`2:2:${FIXTURE_A.title}:added`)
    await page.getByRole('tab', { name: 'Listeler', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Tüm şarkılar, 2 şarkı', exact: true })).toBeVisible()

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  } finally {
    await app.close()
  }
})
