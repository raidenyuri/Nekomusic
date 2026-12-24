import { expect, test, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { generateSilentMp3, toBase64 } from './fixtures'

const ROOT = join(import.meta.dirname, '..')
const SCREENSHOT_DIR = join(ROOT, 'test-results', 'portable-screenshots')
const MINIMUM_EXE_BYTES = 25 * 1024 * 1024
const FIXTURE = { name: 'neko-portable.mp3', title: 'neko-portable', frames: 1200 }

interface PackagedFacts {
  isPackaged: boolean
  appPath: string
  appData: string
  userData: string
  sessionData: string
  execPath: string
  portableFile: string | null
  portableDir: string | null
}

interface StoredFavorite {
  libraryId: string
}

interface StoredSettings {
  shuffle?: boolean
  repeat?: string
}

interface StoredStatistic {
  title: string
  playCount: number
  listenedMs: number
}

function canonical(path: string): string {
  return resolve(path).toLowerCase()
}

function isWithin(parent: string, child: string): boolean {
  const pathFromParent = relative(parent, child)
  return pathFromParent === '' || (
    pathFromParent !== '..' &&
    !pathFromParent.startsWith(`..${sep}`) &&
    !isAbsolute(pathFromParent)
  )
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

async function dropFile(page: Page): Promise<void> {
  const base64 = toBase64(generateSilentMp3(FIXTURE.frames))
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
  }, [FIXTURE.name, base64] as [string, string])
}

function queueItem(page: Page) {
  return page.locator('.queue-item-title', { hasText: FIXTURE.title })
}

async function readTimeLabel(page: Page): Promise<string> {
  return page.evaluate(() => {
    const labels = Array.from(document.querySelectorAll('.progress-times span'))
    return labels.length >= 2 ? `${labels[0]?.textContent ?? ''} / ${labels[1]?.textContent ?? ''}` : ''
  })
}

function parseTimeToSeconds(text: string): number | null {
  const match = /^(\d+):(\d{2})$/.exec(text.trim())
  if (!match) {
    return null
  }
  return Number(match[1]) * 60 + Number(match[2])
}

async function readFavorites(page: Page): Promise<StoredFavorite[]> {
  return page.evaluate(() => JSON.parse(window.localStorage.getItem('nekomusic.favorites.v1') ?? '[]') as StoredFavorite[])
}

async function readSettings(page: Page): Promise<string> {
  return page.evaluate(() => {
    const settings = JSON.parse(window.localStorage.getItem('nekomusic.settings.v1') ?? '{}') as StoredSettings
    return `${String(settings.shuffle)}:${String(settings.repeat)}`
  })
}

async function readStatistics(page: Page): Promise<StoredStatistic[]> {
  return page.evaluate(() => JSON.parse(window.localStorage.getItem('nekomusic.statistics.v1') ?? '[]') as StoredStatistic[])
}

async function readPersistedSummary(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const state = (await window.neko.queue.load()).state
    const currentTitle = state.items.find((item) => item.id === state.currentId)?.title ?? 'none'
    return `${state.items.length}:${currentTitle}`
  })
}

test('Windows portable exe gerçek paketlenmiş uygulamayı izole veriyle çalıştırır', async () => {
  test.setTimeout(240_000)
  if (process.env.CI !== 'true') {
    throw new Error('Portable smoke testi yalnızca temiz CI runner üzerinde çalışabilir')
  }
  const configuredExecutable = process.env.NEKOMUSIC_PORTABLE_EXE
  if (!configuredExecutable) {
    throw new Error('NEKOMUSIC_PORTABLE_EXE zorunludur')
  }

  const executablePath = resolve(configuredExecutable)
  expect(existsSync(executablePath), `Portable exe bulunamadı: ${executablePath}`).toBe(true)
  expect(statSync(executablePath).size, 'Portable exe beklenenden küçük').toBeGreaterThanOrEqual(MINIMUM_EXE_BYTES)

  const testRoot = mkdtempSync(join(tmpdir(), 'nekomusic-portable-'))
  const appData = join(testRoot, 'appdata')
  const localAppData = join(testRoot, 'local-appdata')
  const tempData = join(testRoot, 'temp')
  for (const directory of [appData, localAppData, tempData]) {
    mkdirSync(directory, { recursive: true })
  }

  const env: Record<string, string> = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      env[key] = value
    }
  }
  for (const key of Object.keys(env)) {
    const upperKey = key.toUpperCase()
    if (['APPDATA', 'LOCALAPPDATA', 'TEMP', 'TMP', 'TMPDIR'].includes(upperKey) || upperKey.startsWith('PORTABLE_EXECUTABLE_')) {
      delete env[key]
    }
  }
  env.APPDATA = appData
  env.LOCALAPPDATA = localAppData
  env.TEMP = tempData
  env.TMP = tempData
  env.TMPDIR = tempData

  let app: ElectronApplication | undefined
  try {
    app = await _electron.launch({ executablePath, args: [], cwd: testRoot, env })
    const facts = await app.evaluate(({ app: electronApp }): PackagedFacts => ({
      isPackaged: electronApp.isPackaged,
      appPath: electronApp.getAppPath(),
      appData: electronApp.getPath('appData'),
      userData: electronApp.getPath('userData'),
      sessionData: electronApp.getPath('sessionData'),
      execPath: process.execPath,
      portableFile: process.env.PORTABLE_EXECUTABLE_FILE ?? null,
      portableDir: process.env.PORTABLE_EXECUTABLE_DIR ?? null
    }))

    expect(facts.isPackaged, 'Uygulama packaged modda değil').toBe(true)
    expect(facts.appPath.toLowerCase(), 'Uygulama ASAR içinden açılmadı').toContain('app.asar')
    expect(canonical(facts.appData), 'APPDATA yalıtımı uygulanmadı').toBe(canonical(appData))
    expect(isWithin(canonical(appData), canonical(facts.userData)), 'userData test kökünün dışına kaçtı').toBe(true)
    expect(isWithin(canonical(testRoot), canonical(facts.sessionData)), 'sessionData test kökünün dışına kaçtı').toBe(true)
    expect(canonical(facts.execPath), 'Playwright doğrudan NSIS wrapper yerine iç Electron işlemine bağlanmadı').not.toBe(canonical(executablePath))
    if (!facts.portableFile || !facts.portableDir) {
      throw new Error('NSIS portable çevre değişkenleri doğrulanamadı; unpacked uygulama portable sayılmayacak')
    }
    expect(canonical(facts.portableFile), 'Farklı bir portable exe çalıştırıldı').toBe(canonical(executablePath))
    expect(canonical(facts.portableDir), 'PORTABLE_EXECUTABLE_DIR hatalı').toBe(canonical(dirname(executablePath)))

    const page = await app.firstWindow()
    const errors = collectErrors(page)
    await page.evaluate(async () => {
      await window.neko.queue.clear()
      window.localStorage.clear()
    })
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeVisible()
    expect(await page.evaluate(() => window.neko.version)).toBe('stage-5')

    await dropFile(page)
    await expect(queueItem(page)).toBeVisible()
    await expect(queueItem(page)).toHaveAttribute('aria-current', 'true')
    await expect(page.locator('h3.track-title')).toHaveText(FIXTURE.title)
    await expect.poll(async () => (await readTimeLabel(page)).split(' / ')[1] ?? '', { timeout: 15_000 }).toMatch(/^0:(?!00)\d+$/)

    await page.getByRole('button', { name: 'Sessize al' }).click()
    await page.getByRole('button', { name: 'Oynat', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Duraklat', exact: true })).toBeVisible()
    await expect.poll(async () => {
      const current = (await readTimeLabel(page)).split(' / ')[0] ?? ''
      return parseTimeToSeconds(current)
    }, { timeout: 15_000 }).toBeGreaterThan(0)

    const wave = page.locator('.playback-wave')
    await expect(wave).toHaveAttribute('data-playing', 'true')
    await expect.poll(() => wave.locator('.playback-wave-bar').first().evaluate((element) => getComputedStyle(element).animationName)).not.toBe('none')

    const windowHandle = await app.browserWindow(page)
    await windowHandle.evaluate((win: { setContentSize(width: number, height: number): void }) => {
      win.setContentSize(1280, 720)
    })
    await expect.poll(() => page.evaluate(() => `${window.innerWidth}x${window.innerHeight}`)).toBe('1280x720')
    const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }))
    expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1)
    mkdirSync(SCREENSHOT_DIR, { recursive: true })
    const screenshotPath = join(SCREENSHOT_DIR, '1280x720-portable-playing.png')
    await page.screenshot({ path: screenshotPath, scale: 'css' })
    const png = readFileSync(screenshotPath)
    expect({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) }).toEqual({ width: 1280, height: 720 })

    await page.getByRole('button', { name: 'Duraklat', exact: true }).click()
    await expect(page.locator('.track-status')).toHaveText('Duraklatıldı')
    await expect(wave).toHaveAttribute('data-playing', 'false')
    await expect.poll(async () => {
      const records = await readStatistics(page)
      return records.find((record) => record.title === FIXTURE.title)?.playCount ?? 0
    }).toBe(1)
    const statistics = await readStatistics(page)
    expect(statistics.find((record) => record.title === FIXTURE.title)?.listenedMs).toBeGreaterThan(0)

    await page.getByRole('button', { name: 'Favorilere ekle' }).click()
    await expect(page.getByRole('button', { name: 'Favorilerden çıkar' })).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(async () => (await readFavorites(page)).length).toBe(1)
    expect((await readFavorites(page))[0]?.libraryId).toMatch(/^[a-f0-9]{64}$/)

    await page.getByRole('button', { name: 'Karışık çalma' }).click()
    await expect(page.getByRole('button', { name: 'Karışık çalma' })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'Tekrar modu: Kapalı' }).click()
    await expect(page.getByRole('button', { name: 'Tekrar modu: Tümü' })).toHaveAttribute('data-repeat', 'all')
    await expect.poll(() => readSettings(page)).toBe('true:all')
    await expect.poll(() => readPersistedSummary(page)).toBe(`1:${FIXTURE.title}`)

    await page.reload()
    await expect(queueItem(page)).toBeVisible()
    await expect(queueItem(page)).toHaveAttribute('aria-current', 'true')
    await expect(page.locator('h3.track-title')).toHaveText(FIXTURE.title)
    await expect(page.getByRole('button', { name: 'Favorilerden çıkar' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'Karışık çalma' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'Tekrar modu: Tümü' })).toHaveAttribute('data-repeat', 'all')
    await expect(page.getByRole('button', { name: 'Oynat', exact: true })).toBeEnabled()
    await expect(page.locator('.track-status')).toHaveText('Hazır')
    await expect(wave).toHaveAttribute('data-playing', 'false')

    expect(errors.pageErrors, `pageerror: ${errors.pageErrors.join(' | ')}`).toEqual([])
    expect(errors.consoleErrors, `console error: ${errors.consoleErrors.join(' | ')}`).toEqual([])
  } finally {
    try {
      if (app) {
        await app.close()
      }
    } finally {
      rmSync(testRoot, { recursive: true, force: true })
    }
  }
})
