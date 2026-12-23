import { expect, test, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { join } from 'node:path'
import { mkdirSync, readFileSync } from 'node:fs'
import { generateSilentMp3, toBase64 } from './fixtures'

interface NekoGlobal {
  neko?: { version: string }
}

interface RendererErrorCollector {
  pageErrors: string[]
  consoleErrors: string[]
}

const SCREENSHOT_DIR = join(import.meta.dirname, '..', 'test-results', 'screenshots')

// ~10.4 saniyelik sentetik sessiz MP3 (400 frame).
const FIXTURE_FRAMES = 400
const FIXTURE_A = { name: 'neko-sentetik-bir.mp3', title: 'neko-sentetik-bir' }
const FIXTURE_B = { name: 'neko-sentetik-iki.mp3', title: 'neko-sentetik-iki' }

function collectRendererErrors(page: Page): RendererErrorCollector {
  const collector: RendererErrorCollector = {
    pageErrors: [],
    consoleErrors: []
  }

  page.on('pageerror', (error) => {
    collector.pageErrors.push(String(error))
  })

  page.on('console', (message) => {
    if (message.type() === 'error') {
      collector.consoleErrors.push(message.text())
    }
  })

  return collector
}

function parseTimeToSeconds(text: string): number | null {
  const match = /^(\d+):(\d{2})$/.exec(text.trim())
  if (!match) {
    return null
  }
  const minutes = Number(match[1])
  const seconds = Number(match[2])
  return minutes * 60 + seconds
}

async function readTimeLabel(page: Page): Promise<string> {
  return page.evaluate(() => {
    const labels = Array.from(document.querySelectorAll('.progress-times span'))
    if (labels.length < 2) {
      return ''
    }
    const current = labels[0]?.textContent ?? ''
    const duration = labels[1]?.textContent ?? ''
    return current + ' / ' + duration
  })
}

function readPngSize(path: string): { width: number; height: number } {
  const buffer = readFileSync(path)
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20)
  }
}

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const measure = (el: Element | null): { scrollWidth: number; clientWidth: number } | null =>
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

  const targets: [string, { scrollWidth: number; clientWidth: number } | null][] = [
    ['documentElement', overflow.documentElement],
    ['body', overflow.body],
    ['.content', overflow.content],
    ['Şimdi Çalınan paneli', overflow.nowPlaying],
    ['Çalma Kuyruğu paneli', overflow.queue]
  ]
  for (const [name, metrics] of targets) {
    if (!metrics) {
      throw new Error(`${name} için taşma ölçümü alınamadı`)
    }
    expect(metrics.scrollWidth, `${name}: yatay taşma`).toBeLessThanOrEqual(metrics.clientWidth)
  }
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
      const event = new DragEvent('drop', {
        dataTransfer: dt,
        bubbles: true,
        cancelable: true
      })
      target.dispatchEvent(event)
    },
    [name, base64] as [string, string]
  )
}

function queueItemLocator(page: Page, title: string) {
  return page.locator('.queue-item-title', { hasText: title })
}

test('sentetik MP3 ile gerçek oynatma, kuyruk ve navigasyon', async () => {
  const app: ElectronApplication = await _electron.launch({
    args: [join(import.meta.dirname, '..')]
  })

  try {
    const page = await app.firstWindow()
    const errors = collectRendererErrors(page)
    await page.evaluate(async () => {
      await window.neko.queue.clear()
      window.localStorage.clear()
    })
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeVisible()

    const version = await page.evaluate(() => {
      return (window as unknown as NekoGlobal).neko?.version
    })
    expect(version).toBe('stage-5')

    mkdirSync(SCREENSHOT_DIR, { recursive: true })

    const bytesA = generateSilentMp3(FIXTURE_FRAMES)
    const bytesB = generateSilentMp3(FIXTURE_FRAMES)
    const base64A = toBase64(bytesA)
    const base64B = toBase64(bytesB)

    // İki sentetik MP3 dosyası sürükle-bırak ile kuyruğa eklenir.
    // Her ekleme sırayla tamamlanır (ardışık drop işlemleri).
    await dropFile(page, FIXTURE_A.name, base64A)
    await expect(queueItemLocator(page, FIXTURE_A.title)).toBeVisible()
    await expect(queueItemLocator(page, FIXTURE_A.title)).toHaveAttribute('aria-current', 'true')

    await dropFile(page, FIXTURE_B.name, base64B)
    await expect(queueItemLocator(page, FIXTURE_B.title)).toBeVisible()

    // Kuyrukta her iki parça görünür; ilk ekleme current olur.
    await expect(queueItemLocator(page, FIXTURE_A.title)).toBeVisible()
    await expect(queueItemLocator(page, FIXTURE_B.title)).toBeVisible()
    await expect(queueItemLocator(page, FIXTURE_A.title)).toHaveAttribute('aria-current', 'true')

    // NowPlayingPanel gerçek track başlığını gösterir.
    await expect(page.locator('h3.empty-title').first()).toHaveText(FIXTURE_A.title)

    // Gerçek HTMLAudioElement: finite ve pozitif metadata duration.
    // (CSP media-src blob: engellenmiş olsaydı metadata hiç gelmezdi.)
    await expect
      .poll(async () => {
        return readTimeLabel(page)
      }, { timeout: 15000 })
      // Süre etiketi: currentTime / duration; duration finite ve pozitif.
      .toMatch(/^0:00 \/ 0:(?!00)\d+$/)

    // Zaman etiketi formatı: currentTime / duration.
    const timeBeforePlay = await readTimeLabel(page)
    expect(timeBeforePlay, 'Süre etiketi bulunamadı').toMatch(/^0:00 \/ 0:(?!00)\d+$/)

    // Ses sessize alınır (duyulabilir çıktı doğrulaması kapsam dışı).
    await page.getByRole('button', { name: 'Sessize al' }).click()

    // Play: currentTime ilerler (gerçek oynatma, mock yok).
    await page.getByRole('button', { name: 'Oynat' }).click()
    await expect
      .poll(async () => {
        const text = await readTimeLabel(page)
        const currentText = text.split(' / ')[0] ?? ''
        return parseTimeToSeconds(currentText)
      }, { timeout: 15000 })
      .toBeGreaterThan(0)

    // Pause çalışır: düğme Duraklat → Oynat'a döner.
    await page.getByRole('button', { name: 'Duraklat' }).click()
    await expect(page.getByRole('button', { name: 'Oynat' })).toBeVisible()

    // İki fixture ile önceki/sonraki akışı.
    await page.getByRole('button', { name: 'Sonraki şarkı' }).click()
    await expect(queueItemLocator(page, FIXTURE_B.title)).toHaveAttribute('aria-current', 'true')
    await expect(page.locator('h3.empty-title').first()).toHaveText(FIXTURE_B.title)

    // Boundary: son parçada sonraki disabled.
    await expect(page.getByRole('button', { name: 'Sonraki şarkı' })).toBeDisabled()

    await page.getByRole('button', { name: 'Önceki şarkı' }).click()
    await expect(queueItemLocator(page, FIXTURE_A.title)).toHaveAttribute('aria-current', 'true')

    // Dolu kuyruk/oynatıcı ekran görüntüleri + taşma kontrolleri.
    const windowHandle = await app.browserWindow(page)

    await windowHandle.evaluate((win: { setContentSize(w: number, h: number): void }) => {
      win.setContentSize(1280, 720)
    })
    await expect
      .poll(async () => {
        return windowHandle.evaluate((win: { getContentSize(): [number, number] }) => {
          const [w, h] = win.getContentSize()
          return `${w}x${h}`
        })
      })
      .toBe('1280x720')
    await assertNoHorizontalOverflow(page)
    await page.screenshot({ path: join(SCREENSHOT_DIR, '1280x720-populated.png'), scale: 'css' })
    const pngWide = readPngSize(join(SCREENSHOT_DIR, '1280x720-populated.png'))
    expect(pngWide.width).toBe(1280)
    expect(pngWide.height).toBe(720)

    await windowHandle.evaluate((win: { setContentSize(w: number, h: number): void }) => {
      win.setContentSize(1024, 768)
    })
    await expect
      .poll(async () => {
        return windowHandle.evaluate((win: { getContentSize(): [number, number] }) => {
          const [w, h] = win.getContentSize()
          return `${w}x${h}`
        })
      })
      .toBe('1024x768')
    await assertNoHorizontalOverflow(page)
    await page.screenshot({ path: join(SCREENSHOT_DIR, '1024x768-populated.png'), scale: 'css' })
    const pngTall = readPngSize(join(SCREENSHOT_DIR, '1024x768-populated.png'))
    expect(pngTall.width).toBe(1024)
    expect(pngTall.height).toBe(768)

    // Renderer hatası yok (izlenen kapsam: collector kurulumundan itibaren).
    expect(errors.pageErrors, `pageerror: ${errors.pageErrors.join(' | ')}`).toEqual([])
    expect(errors.consoleErrors, `console error: ${errors.consoleErrors.join(' | ')}`).toEqual([])
  } finally {
    await app.close()
  }
})
