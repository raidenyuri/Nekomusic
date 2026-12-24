import { expect, test, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { join } from 'node:path'
import { mkdirSync, readFileSync } from 'node:fs'
import { generateSilentMp3, toBase64 } from './fixtures'

const ROOT = join(import.meta.dirname, '..')
const SCREENSHOT_DIR = join(ROOT, 'test-results', 'screenshots')
const FIXTURES = [
  { name: 'neko-mod-bir.mp3', title: 'neko-mod-bir', frames: 400 },
  { name: 'neko-mod-iki.mp3', title: 'neko-mod-iki', frames: 401 },
  { name: 'neko-mod-uc.mp3', title: 'neko-mod-uc', frames: 402 }
] as const
const REPEAT_FIXTURE = { name: 'neko-tekrar-one.mp3', title: 'neko-tekrar-one', frames: 240 }

interface StoredStatistic {
  libraryId: string
  title: string
  playCount: number
  listenedMs: number
  lastPlayedAt: number
}

async function launch(): Promise<ElectronApplication> {
  return _electron.launch({ args: [ROOT] })
}

function collectErrors(page: Page): { pageErrors: string[]; consoleErrors: string[] } {
  const errors = { pageErrors: [] as string[], consoleErrors: [] as string[] }
  page.on('pageerror', (error) => errors.pageErrors.push(String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.consoleErrors.push(message.text())
    }
  })
  return errors
}

async function clearAndReload(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await window.neko.queue.clear()
    window.localStorage.clear()
  })
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeVisible()
  await expect(page.getByText('Müziklerini buraya bırak')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Dosya Aç' })).toBeEnabled()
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

function queueItem(page: Page, title: string) {
  return page.locator('.queue-item-title', { hasText: title })
}

async function expectCurrent(page: Page, title: string): Promise<void> {
  await expect(queueItem(page, title)).toHaveAttribute('aria-current', 'true')
  await expect(page.locator('h3.track-title')).toHaveText(title)
}

async function expectVisibleOrder(page: Page): Promise<void> {
  await expect(page.locator('.queue-item-title')).toHaveText(FIXTURES.map((fixture) => fixture.title))
}

async function readSettingsSummary(page: Page): Promise<string> {
  return page.evaluate(() => {
    const settings = JSON.parse(window.localStorage.getItem('nekomusic.settings.v1') ?? '{}') as {
      shuffle?: boolean
      repeat?: string
    }
    return `${String(settings.shuffle)}:${String(settings.repeat)}`
  })
}

async function readPersistedSummary(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const state = (await window.neko.queue.load()).state
    const currentTitle = state.items.find((item) => item.id === state.currentId)?.title ?? 'none'
    return `${state.items.length}:${currentTitle}`
  })
}

async function readStatistics(page: Page): Promise<StoredStatistic[]> {
  return page.evaluate(() => {
    return JSON.parse(window.localStorage.getItem('nekomusic.statistics.v1') ?? '[]') as StoredStatistic[]
  })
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

async function capture(page: Page, width: number, height: number, name: string): Promise<void> {
  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    panel: document.querySelector('.now-playing-panel')?.scrollWidth ?? 0,
    panelClient: document.querySelector('.now-playing-panel')?.clientWidth ?? 0
  }))
  expect(dimensions.viewport).toBe(width)
  expect(dimensions.document).toBeLessThanOrEqual(width + 1)
  expect(dimensions.body).toBeLessThanOrEqual(width + 1)
  expect(dimensions.panel).toBeLessThanOrEqual(dimensions.panelClient + 1)
  mkdirSync(SCREENSHOT_DIR, { recursive: true })
  const path = join(SCREENSHOT_DIR, name)
  await page.screenshot({ path, scale: 'css' })
  const png = readFileSync(path)
  expect({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) }).toEqual({ width, height })
}

test('shuffle ve repeat all gerçek Electron kontrolleriyle çalışır, modlar reload sonrası korunur', async () => {
  test.setTimeout(180_000)
  const app = await launch()
  const page = await app.firstWindow()
  const errors = collectErrors(page)

  try {
    await clearAndReload(page)
    // Yalnızca testin beklediği sırayı deterministik yapar; üretim Math.random kullanır.
    await page.addInitScript(() => {
      Math.random = () => 0
    })
    await page.reload()
    await expect(page.getByText('Müziklerini buraya bırak')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Dosya Aç' })).toBeEnabled()

    for (const fixture of FIXTURES) {
      await dropFile(page, fixture.name, toBase64(generateSilentMp3(fixture.frames)))
      await expect(queueItem(page, fixture.title)).toBeVisible()
    }
    await expect(page.getByRole('button', { name: 'Oynat', exact: true })).toBeEnabled()
    await expectVisibleOrder(page)
    await expectCurrent(page, FIXTURES[0].title)

    const shuffle = page.getByRole('button', { name: 'Karışık çalma' })
    await shuffle.click()
    await expect(shuffle).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => readSettingsSummary(page)).toBe('true:off')

    // random=0 ile [bir, iki, üç] iç sırası [bir, üç, iki] olur.
    await page.getByRole('button', { name: 'Sonraki şarkı' }).click()
    await expectCurrent(page, FIXTURES[2].title)
    await page.getByRole('button', { name: 'Önceki şarkı' }).click()
    await expectCurrent(page, FIXTURES[0].title)
    await expectVisibleOrder(page)

    await shuffle.click()
    await expect(shuffle).toHaveAttribute('aria-pressed', 'false')
    await page.getByRole('button', { name: 'Tekrar modu: Kapalı' }).click()
    await expect(page.getByRole('button', { name: 'Tekrar modu: Tümü' })).toHaveAttribute('data-repeat', 'all')

    await queueItem(page, FIXTURES[2].title).click()
    await expectCurrent(page, FIXTURES[2].title)
    await page.getByRole('button', { name: 'Sonraki şarkı' }).click()
    await expectCurrent(page, FIXTURES[0].title)
    await page.getByRole('button', { name: 'Önceki şarkı' }).click()
    await expectCurrent(page, FIXTURES[2].title)
    await expectVisibleOrder(page)

    await shuffle.click()
    await page.getByRole('button', { name: 'Tekrar modu: Tümü' }).click()
    const repeatOne = page.getByRole('button', { name: 'Tekrar modu: Tek' })
    await expect(repeatOne).toHaveAttribute('data-repeat', 'one')
    await expect.poll(() => repeatOne.evaluate((button) => getComputedStyle(button, '::after').content)).toBe('"1"')
    await expect.poll(() => readSettingsSummary(page)).toBe('true:one')
    await expect.poll(() => readPersistedSummary(page)).toBe(`3:${FIXTURES[2].title}`)

    await page.reload()
    await expectVisibleOrder(page)
    await expectCurrent(page, FIXTURES[2].title)
    await expect(page.getByRole('button', { name: 'Oynat', exact: true })).toBeEnabled()
    await expect(page.getByRole('button', { name: 'Karışık çalma' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'Tekrar modu: Tek' })).toHaveAttribute('data-repeat', 'one')

    await setViewport(app, page, 1280, 720)
    await capture(page, 1280, 720, '1280x720-playback-modes-dark.png')
    await page.getByLabel('Tema', { exact: true }).selectOption('light')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await setViewport(app, page, 1024, 768)
    await capture(page, 1024, 768, '1024x768-playback-modes-light.png')
    await expect.poll(() => readSettingsSummary(page)).toBe('true:one')

    expect(errors.pageErrors).toEqual([])
    expect(errors.consoleErrors).toEqual([])
  } finally {
    await app.close()
  }
})

test('repeat one gerçek ended olayında aynı şarkıyı otomatik olarak yeniden çalar', async () => {
  test.setTimeout(180_000)
  const app = await launch()
  const page = await app.firstWindow()
  const errors = collectErrors(page)

  try {
    await clearAndReload(page)
    await dropFile(page, REPEAT_FIXTURE.name, toBase64(generateSilentMp3(REPEAT_FIXTURE.frames)))
    await expect(queueItem(page, REPEAT_FIXTURE.title)).toBeVisible()
    const play = page.getByRole('button', { name: 'Oynat', exact: true })
    await expect(play).toBeEnabled()
    await page.getByRole('button', { name: 'Sessize al' }).click()

    await page.getByRole('button', { name: 'Tekrar modu: Kapalı' }).click()
    await page.getByRole('button', { name: 'Tekrar modu: Tümü' }).click()
    await expect(page.getByRole('button', { name: 'Tekrar modu: Tek' })).toHaveAttribute('data-repeat', 'one')

    // Yalnızca ilk çalma manuel başlatılır. İkinci playCount gerçek ended +
    // autoplay akışından gelmeli; next/previous veya ikinci play tıklaması yok.
    await play.click()
    await expect(page.getByRole('button', { name: 'Duraklat', exact: true })).toBeVisible()
    await expect.poll(async () => {
      const records = await readStatistics(page)
      return records.find((record) => record.title === REPEAT_FIXTURE.title)?.playCount ?? 0
    }, { timeout: 20_000 }).toBe(2)

    await expectCurrent(page, REPEAT_FIXTURE.title)
    await page.getByRole('button', { name: 'Tekrar modu: Tek' }).click()
    await expect(page.getByRole('button', { name: 'Tekrar modu: Kapalı' })).toHaveAttribute('data-repeat', 'off')
    const pause = page.getByRole('button', { name: 'Duraklat', exact: true })
    await expect(pause).toBeVisible({ timeout: 10_000 })
    await pause.click()
    await expect(page.locator('.track-status')).toHaveText('Duraklatıldı')

    const records = await readStatistics(page)
    const matching = records.filter((record) => record.title === REPEAT_FIXTURE.title)
    expect(matching).toHaveLength(1)
    expect(matching[0]?.playCount).toBeGreaterThanOrEqual(2)
    expect(matching[0]?.libraryId).toMatch(/^[a-f0-9]{64}$/)
    expect(errors.pageErrors).toEqual([])
    expect(errors.consoleErrors).toEqual([])
  } finally {
    await app.close()
  }
})
