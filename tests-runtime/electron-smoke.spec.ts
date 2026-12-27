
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
  attachedPageCount: number
  attach(page: Page): void
}

interface LayoutBox {
  x: number
  y: number
  width: number
  height: number
}

interface PanelLayout {
  nowPlaying: LayoutBox | null
  queue: LayoutBox | null
  content: LayoutBox | null
  viewportWidth: number
  viewportHeight: number
}

const SCREENSHOT_DIR = join(import.meta.dirname, '..', 'test-results', 'screenshots')

function createRendererErrorCollector(app: ElectronApplication): RendererErrorCollector {
  const attachedPages = new WeakSet<Page>()

  const collector: RendererErrorCollector = {
    pageErrors: [],
    consoleErrors: [],
    attachedPageCount: 0,
    attach(page: Page): void {
      if (attachedPages.has(page)) {
        return
      }
      attachedPages.add(page)
      collector.attachedPageCount += 1

      page.on('pageerror', (error) => {
        collector.pageErrors.push(String(error))
      })
      page.on('console', (message) => {
        if (message.type() === 'error') {
          collector.consoleErrors.push(message.text())
        }
      })
    }
  }

  // Yeni pencere oluştuğunda dinleyiciler hemen bağlanır.
  app.on('window', (win: Page) => {
    collector.attach(win)
  })

  return collector
}

interface OverflowMetrics {
  scrollWidth: number
  clientWidth: number
}

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const measure = (el: Element | null): OverflowMetrics | null =>
      el ? { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth } : null

    const nowPlaying = document.querySelector('[aria-labelledby="now-playing-heading"]')
    const queue = document.querySelector('[aria-labelledby="queue-heading"]')

    return {
      documentElement: measure(document.documentElement),
      body: measure(document.body),
      content: measure(document.querySelector('.content')),
      nowPlaying: measure(nowPlaying),
      queue: measure(queue)
    }
  })

  const targets: [string, OverflowMetrics | null][] = [
    ['documentElement', overflow.documentElement],
    ['body', overflow.body],
    ['.content', overflow.content],
    ['Şimdi Çalınan paneli', overflow.nowPlaying],
    ['Çalma Akışı paneli', overflow.queue]
  ]

  for (const [name, metrics] of targets) {
    if (!metrics) {
      throw new Error(`${name} için taşma ölçümü alınamadı`)
    }
    expect(metrics.scrollWidth, `${name}: scrollWidth (${metrics.scrollWidth}) > clientWidth (${metrics.clientWidth})`).toBeLessThanOrEqual(metrics.clientWidth)
  }
}

async function setContentSize(app: ElectronApplication, page: Page, size: ContentSize): Promise<void> {
  const windowHandle = await app.browserWindow(page)
  await windowHandle.evaluate((win: { setContentSize(w: number, h: number): void }, s: ContentSize) => {
    win.setContentSize(s.width, s.height)
  }, size)

  // Playwright 1.66.1'de viewportSize(): Size | null döndürür; Electron
  // launch noDefaultViewport: true ile çalıştığından bu değer Electron
  // sayfalarında null'dır. Bu yüzden gerçek içerik boyutu iki kaynaktan
  // doğrulanır: Electron'un getContentSize() API'si ve renderer'ın
  // window.innerWidth/innerHeight değerleri.
  await expect
    .poll(async () => {
      return windowHandle.evaluate((win: { getContentSize(): [number, number] }) => {
        const [w, h] = win.getContentSize()
        return `${w}x${h}`
      })
    })
    .toBe(`${size.width}x${size.height}`)

  await expect
    .poll(async () => {
      return page.evaluate(() => {
        return `${window.innerWidth}x${window.innerHeight}`
      })
    })
    .toBe(`${size.width}x${size.height}`)
}

async function readPanelLayout(page: Page): Promise<PanelLayout> {
  return page.evaluate(() => {
    const nowPlaying = document.querySelector('[aria-labelledby="now-playing-heading"]')
    const queue = document.querySelector('[aria-labelledby="queue-heading"]')
    const content = document.querySelector('.content')

    const box = (el: Element | null) => {
      if (!el) return null
      const rect = el.getBoundingClientRect()
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
    }

    return {
      nowPlaying: box(nowPlaying),
      queue: box(queue),
      content: box(content),
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight
    }
  })
}

async function assertBottomPlayerLayout(page: Page): Promise<void> {
  const layout = await readPanelLayout(page)
  if (!layout.nowPlaying || !layout.queue || !layout.content) {
    throw new Error('Alt çalma çubuğu geometrisi için layout öğeleri bulunamadı')
  }
  const player = layout.nowPlaying
  const queue = layout.queue
  const content = layout.content

  expect(player.x).toBe(0)
  expect(Math.abs(player.width - layout.viewportWidth)).toBeLessThanOrEqual(1)
  expect(Math.abs(player.y + player.height - layout.viewportHeight)).toBeLessThanOrEqual(2)
  expect(Math.abs(content.y + content.height - player.y)).toBeLessThanOrEqual(2)
  expect(player.y).toBeGreaterThanOrEqual(queue.y + queue.height - 2)
}

function readPngSize(path: string): { width: number; height: number } {
  const buffer = readFileSync(path)
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20)
  }
}

async function assertAccessibleRangeLabels(page: Page): Promise<void> {
  for (const name of ['Şarkı ilerlemesi', 'Ses düzeyi']) {
    await expect(page.getByRole('slider', { name, exact: true })).toBeVisible()
  }

  const labels = await page.evaluate(() => {
    return ['seek', 'volume'].map((id) => {
      const input = document.getElementById(id)
      const label = document.querySelector(`label[for="${id}"]`)
      if (!(input instanceof HTMLInputElement) || !(label instanceof HTMLLabelElement)) {
        throw new Error(`${id} için input veya label bulunamadı`)
      }
      const style = getComputedStyle(label)
      const rect = label.getBoundingClientRect()
      return {
        id,
        className: label.className,
        position: style.position,
        width: rect.width,
        height: rect.height,
        accessibleName: input.getAttribute('aria-label')
      }
    })
  })

  for (const label of labels) {
    expect(label.className, `${label.id} etiketi ekran okuyucu sınıfını korumalı`).toContain('sr-only')
    expect(label.position).toBe('absolute')
    expect(label.width).toBe(1)
    expect(label.height).toBe(1)
    expect(label.accessibleName).toBe(label.id === 'seek' ? 'Şarkı ilerlemesi' : 'Ses düzeyi')
  }
}

async function assertNoPixelDecorations(page: Page): Promise<void> {
  await expect(page.locator('.pixel-decor')).toHaveCount(0)

  const icon = page.locator('.queue-empty-icon')
  await expect(icon).toBeVisible()
  const box = await icon.boundingBox()
  expect(box?.width).toBe(64)
  expect(box?.height).toBe(64)
}

async function assertFluidLayout(page: Page, expectedWidth: number): Promise<void> {
  const metrics = await page.evaluate(() => {
    const box = (selector: string) => {
      const element = document.querySelector(selector)
      if (!element) {
        throw new Error(`${selector} bulunamadı`)
      }
      const rect = element.getBoundingClientRect()
      return { x: rect.x, width: rect.width, right: rect.right }
    }
    const content = document.querySelector('.content')
    const header = document.querySelector('.header-inner')
    if (!content || !header) {
      throw new Error('Yerleşim kapsayıcıları bulunamadı')
    }

    return {
      viewportWidth: window.innerWidth,
      content: box('.content'),
      header: box('.header-inner'),
      nowPlaying: box('[aria-labelledby="now-playing-heading"]'),
      queue: box('[aria-labelledby="queue-heading"]'),
      brand: box('.header-brand'),
      actions: box('.header-actions'),
      contentMaxWidth: getComputedStyle(content).maxWidth,
      headerMaxWidth: getComputedStyle(header).maxWidth,
      pageGutter: getComputedStyle(document.documentElement).getPropertyValue('--page-gutter').trim()
    }
  })

  const expectGap = (value: number, label: string): void => {
    expect(Math.abs(value - 16), label).toBeLessThanOrEqual(1)
  }

  expect(metrics.viewportWidth).toBe(expectedWidth)
  expect(metrics.contentMaxWidth).toBe('none')
  expect(metrics.headerMaxWidth).toBe('none')
  expect(metrics.pageGutter).toBe('16px')
  expect(metrics.content.x).toBe(0)
  expect(metrics.content.width).toBe(expectedWidth)
  expect(metrics.nowPlaying.x).toBe(0)
  expect(metrics.nowPlaying.width).toBe(expectedWidth)
  expectGap(metrics.queue.x, 'İçerik sol boşluğu')
  expectGap(expectedWidth - metrics.queue.right, 'İçerik sağ boşluğu')
  expectGap(metrics.brand.x, 'Header sol boşluğu')
  expectGap(expectedWidth - metrics.actions.right, 'Header sağ boşluğu')
  expectGap(metrics.header.x, 'Header kapsayıcı sol boşluğu')
  expect(metrics.header.width).toBeCloseTo(expectedWidth - 32, 0)
}

async function captureViewportScreenshot(page: Page, fileName: string, expectedCss: ContentSize): Promise<void> {
  const path = join(SCREENSHOT_DIR, fileName)
  // scale: 'css' ile CSS piksel boyutu korunur.
  await page.screenshot({ path, scale: 'css' })

  const png = readPngSize(path)
  expect(png.width, `${fileName} genişliği`).toBe(expectedCss.width)
  expect(png.height, `${fileName} yüksekliği`).toBe(expectedCss.height)
}

async function capturePanelScreenshot(page: Page, regionName: string, fileName: string): Promise<void> {
  const locator = page.getByRole('region', { name: regionName })
  const boundingBox = await locator.boundingBox()
  if (!boundingBox) {
    throw new Error(`${regionName} paneli için boundingBox alınamadı`)
  }

  const path = join(SCREENSHOT_DIR, fileName)
  await locator.screenshot({ path, scale: 'css' })

  const png = readPngSize(path)
  expect(png.width, `${fileName} genişliği`).toBeLessThanOrEqual(boundingBox.width + 2)
  expect(png.width).toBeGreaterThanOrEqual(boundingBox.width - 2)
  expect(png.height, `${fileName} yüksekliği`).toBeLessThanOrEqual(boundingBox.height + 2)
  expect(png.height).toBeGreaterThanOrEqual(boundingBox.height - 2)
}

test('built uygulama başlar, arayüz kabuğu ve preload API görünür', async () => {
  const app: ElectronApplication = await _electron.launch({
    args: [join(import.meta.dirname, '..')]
  })

  try {
    const errors = createRendererErrorCollector(app)
    const page = await app.firstWindow()
    // firstWindow() mevcut page'i yeni bir 'window' event'i tetiklemeden
    // döndürmüş olabilir; dinleyicilerin bağlı olduğundan emin olunur.
    errors.attach(page)
    expect(errors.attachedPageCount).toBeGreaterThanOrEqual(1)

    await page.evaluate(async () => {
      await window.neko.queue.clear()
      window.localStorage.clear()
    })
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Şimdi Çalınan' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Çalma Akışı' })).toBeVisible()
    await expect(page.getByText('Çalan şarkı yok')).toBeVisible()
    await expect(page.getByText('Müziklerini buraya bırak')).toBeVisible()

    const brandLogo = page.locator('img.header-logo')
    await expect(brandLogo).toBeVisible()
    await expect(brandLogo).toHaveAttribute('width', '40')
    await expect(brandLogo).toHaveAttribute('height', '40')
    await expect.poll(() => brandLogo.evaluate((element) => {
      const image = element as HTMLImageElement
      return image.complete && image.naturalWidth === 256 && image.naturalHeight === 256
    })).toBe(true)

    const version = await page.evaluate(() => {
      return (window as unknown as NekoGlobal).neko?.version
    })
    expect(version).toBe('stage-5')

    mkdirSync(SCREENSHOT_DIR, { recursive: true })

    for (const size of [
      { width: 1280, height: 720 },
      { width: 1600, height: 900 },
      { width: 1024, height: 768 }
    ] as const) {
      await setContentSize(app, page, size)
      await assertBottomPlayerLayout(page)
      if (size.width === 1600) {
        await assertFluidLayout(page, size.width)
      }
      await assertNoHorizontalOverflow(page)
      await assertAccessibleRangeLabels(page)
      await assertNoPixelDecorations(page)
      await captureViewportScreenshot(page, `${size.width}x${size.height}.png`, size)
    }

    // Panel screenshot'ları viewport bağlamını dosya adında, PNG boyutunu kendi
    // boundingBox değerinde korur. Çalma çubuğu artık main dışında en altta durur.
    await capturePanelScreenshot(page, 'Şimdi Çalınan', '1024x768-now-playing-panel.png')
    await capturePanelScreenshot(page, 'Çalma Akışı', '1024x768-queue-panel.png')

    expect(errors.pageErrors, `pageerror: ${errors.pageErrors.join(' | ')}`).toEqual([])
    expect(errors.consoleErrors, `console error: ${errors.consoleErrors.join(' | ')}`).toEqual([])
  } finally {
    await app.close()
  }
})
