import { expect, test, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { join } from 'node:path'
import { mkdirSync, readFileSync } from 'node:fs'

interface NekoGlobal {
  neko?: { version: string }
}

interface ContentSize {
  width: number
  height: number
}

interface RendererErrorCollector {
  pageErrors: string[]
  consoleErrors: string[]
}

interface PanelBoxes {
  nowPlaying: { x: number; y: number; width: number; height: number } | null
  queue: { x: number; y: number; width: number; height: number } | null
  gridColumns: number
  viewportWidth: number
}

const SCREENSHOT_DIR = join(import.meta.dirname, '..', 'test-results', 'screenshots')

function createRendererErrorCollector(app: ElectronApplication): RendererErrorCollector {
  const collector: RendererErrorCollector = {
    pageErrors: [],
    consoleErrors: []
  }

  // Dinleyiciler pencere oluşturulduğu anda takılır; ilk yükleme
  // sırasındaki hataları da yakalamak için launch sonrası hemen kurulur.
  // Not: _electron.launch ile pencere zaten açılmışsa bu dinleyiciler o
  // andan sonraki hataları kapsar; "sıfır hata" iddiası bu kapsamdadadır.
  app.on('window', (win: Page) => {
    win.on('pageerror', (error) => {
      collector.pageErrors.push(String(error))
    })
    win.on('console', (message) => {
      if (message.type() === 'error') {
        collector.consoleErrors.push(message.text())
      }
    })
  })

  return collector
}

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    return {
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      bodyScrollWidth: document.body.scrollWidth
    }
  })
  expect(overflow.scrollWidth, `scrollWidth (${overflow.scrollWidth}) > clientWidth (${overflow.clientWidth})`).toBeLessThanOrEqual(overflow.clientWidth)
  expect(overflow.bodyScrollWidth).toBeLessThanOrEqual(overflow.clientWidth)
}

async function setContentSize(app: ElectronApplication, page: Page, size: ContentSize): Promise<void> {
  const windowHandle = await app.browserWindow(page)
  await windowHandle.evaluate((win: { setContentSize(w: number, h: number): void }, s: ContentSize) => {
    win.setContentSize(s.width, s.height)
  }, size)

  // Electron sayfalarında page.viewportSize() tanımsızdır; gerçek içerik
  // boyutu Electron'un getContentSize() API'sinden okunur ve düzen
  // oturana kadar beklenir (sabit uyku yok).
  await expect
    .poll(async () => {
      return windowHandle.evaluate((win: { getContentSize(): [number, number] }) => {
        const [w, h] = win.getContentSize()
        return `${w}x${h}`
      })
    })
    .toBe(`${size.width}x${size.height}`)
}

async function readPanelLayout(page: Page): Promise<PanelBoxes> {
  return page.evaluate(() => {
    const nowPlaying = document.querySelector('[aria-labelledby="now-playing-heading"]')
    const queue = document.querySelector('[aria-labelledby="queue-heading"]')
    const content = document.querySelector('.content')

    const box = (el: Element | null) => {
      if (!el) return null
      const rect = el.getBoundingClientRect()
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
    }

    const columns = content ? getComputedStyle(content).gridTemplateColumns.split(' ').filter(Boolean).length : -1

    return {
      nowPlaying: box(nowPlaying),
      queue: box(queue),
      gridColumns: columns,
      viewportWidth: document.documentElement.clientWidth
    }
  })
}

function readPngSize(path: string): { width: number; height: number } {
  const buffer = readFileSync(path)
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20)
  }
}

async function captureViewportScreenshot(
  page: Page,
  fileName: string,
  expectedCss: ContentSize
): Promise<void> {
  const path = join(SCREENSHOT_DIR, fileName)
  await page.screenshot({ path })

  const devicePixelRatio = await page.evaluate(() => window.devicePixelRatio)
  const png = readPngSize(path)
  const expectedWidth = Math.round(expectedCss.width * devicePixelRatio)
  const expectedHeight = Math.round(expectedCss.height * devicePixelRatio)
  expect(png.width, `${fileName} genişliği`).toBe(expectedWidth)
  expect(png.height, `${fileName} yüksekliği`).toBe(expectedHeight)
}

test('built uygulama başlar, arayüz kabuğu ve preload API görünür', async () => {
  const app: ElectronApplication = await _electron.launch({
    args: [join(import.meta.dirname, '..')]
  })

  try {
    const errors = createRendererErrorCollector(app)
    const page = await app.firstWindow()

    await expect(page.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Şimdi Çalınan' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Çalma Kuyruğu' })).toBeVisible()
    await expect(page.getByText('Çalan şarkı yok')).toBeVisible()
    await expect(page.getByText('Henüz şarkı eklenmedi.')).toBeVisible()

    const version = await page.evaluate(() => {
      return (window as unknown as NekoGlobal).neko?.version
    })
    expect(version).toBe('stage-1')

    mkdirSync(SCREENSHOT_DIR, { recursive: true })

    // 1280x720 içerik viewport'u: iki sütunlu düzen
    await setContentSize(app, page, { width: 1280, height: 720 })
    await expect
      .poll(async () => (await readPanelLayout(page)).gridColumns)
      .toBe(2)

    const wideLayout = await readPanelLayout(page)
    expect(wideLayout.nowPlaying, 'Şimdi Çalınan paneli bulunamadı').not.toBeNull()
    expect(wideLayout.queue, 'Çalma Kuyruğu paneli bulunamadı').not.toBeNull()
    expect(Math.abs((wideLayout.nowPlaying?.y ?? -1) - (wideLayout.queue?.y ?? -2))).toBeLessThan(2)
    expect((wideLayout.queue?.x ?? 0)).toBeGreaterThan((wideLayout.nowPlaying?.x ?? 0) + (wideLayout.nowPlaying?.width ?? 0) / 2)
    await assertNoHorizontalOverflow(page)
    await captureViewportScreenshot(page, '1280x720.png', { width: 1280, height: 720 })

    // 1024x768 içerik viewport'u: tek sütun, paneller alt alta
    await setContentSize(app, page, { width: 1024, height: 768 })
    await expect
      .poll(async () => (await readPanelLayout(page)).gridColumns)
      .toBe(1)

    const tallLayout = await readPanelLayout(page)
    expect(tallLayout.nowPlaying, 'Şimdi Çalınan paneli bulunamadı').not.toBeNull()
    expect(tallLayout.queue, 'Çalma Kuyruğu paneli bulunamadı').not.toBeNull()
    expect(Math.abs((tallLayout.nowPlaying?.x ?? -1) - (tallLayout.queue?.x ?? -2))).toBeLessThan(2)
    expect((tallLayout.queue?.y ?? 0)).toBeGreaterThanOrEqual((tallLayout.nowPlaying?.y ?? 0) + (tallLayout.nowPlaying?.height ?? 0))
    await assertNoHorizontalOverflow(page)
    await captureViewportScreenshot(page, '1024x768.png', { width: 1024, height: 768 })

    // Tek sütunda kuyruk paneli görünür alanın dışında kalabileceği için
    // görsel inceleme amacıyla her iki panelin ayrı screenshot'u da alınır.
    await page.getByRole('region', { name: 'Şimdi Çalınan' }).screenshot({ path: join(SCREENSHOT_DIR, '1024x768-now-playing-panel.png') })
    await page.getByRole('region', { name: 'Çalma Kuyruğu' }).screenshot({ path: join(SCREENSHOT_DIR, '1024x768-queue-panel.png') })

    expect(errors.pageErrors, `pageerror: ${errors.pageErrors.join(' | ')}`).toEqual([])
    expect(errors.consoleErrors, `console error: ${errors.consoleErrors.join(' | ')}`).toEqual([])
  } finally {
    await app.close()
  }
})
