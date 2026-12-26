import { expect, test, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { join } from 'node:path'
import { mkdirSync, readFileSync } from 'node:fs'

const ROOT = join(import.meta.dirname, '..')
const SCREENSHOT_DIR = join(ROOT, 'test-results', 'screenshots')

async function launch(): Promise<ElectronApplication> {
  return _electron.launch({ args: [ROOT] })
}

async function setViewport(app: ElectronApplication, page: Page, width: number, height: number): Promise<void> {
  const windowHandle = await app.browserWindow(page)
  await windowHandle.evaluate((win: { setContentSize(width: number, height: number): void }, size) => {
    win.setContentSize(size.width, size.height)
  }, { width, height })
  await expect.poll(() => page.evaluate(() => `${window.innerWidth}x${window.innerHeight}`)).toBe(`${width}x${height}`)
}

async function openSettings(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Ayarlar', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'NekoMusic Ayarları' })).toBeVisible()
}

async function expectDialogFits(page: Page, width: number, height: number): Promise<void> {
  const metrics = await page.evaluate(() => {
    const dialog = document.querySelector('.settings-dialog')
    if (!(dialog instanceof HTMLElement)) {
      throw new Error('Ayarlar diyaloğu bulunamadı')
    }
    const rect = dialog.getBoundingClientRect()
    return {
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      documentWidth: document.documentElement.scrollWidth,
      scrollWidth: dialog.scrollWidth,
      clientWidth: dialog.clientWidth,
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom
    }
  })

  expect(metrics.viewportWidth).toBe(width)
  expect(metrics.viewportHeight).toBe(height)
  expect(metrics.documentWidth).toBeLessThanOrEqual(width + 1)
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1)
  expect(metrics.left).toBeGreaterThanOrEqual(-1)
  expect(metrics.right).toBeLessThanOrEqual(width + 1)
  expect(metrics.top).toBeGreaterThanOrEqual(-1)
  expect(metrics.bottom).toBeLessThanOrEqual(height + 1)
}

async function capture(page: Page, width: number, height: number, name: string): Promise<void> {
  await expectDialogFits(page, width, height)
  mkdirSync(SCREENSHOT_DIR, { recursive: true })
  const path = join(SCREENSHOT_DIR, name)
  await page.screenshot({ path, scale: 'css' })
  const png = readFileSync(path)
  expect({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) }).toEqual({ width, height })
}

async function readAppearanceCss(page: Page): Promise<{
  contentMax: string
  headerMax: string
  gutter: string
  gap: string
  panelPadding: string
  contentX: number
  contentWidth: number
}> {
  return page.evaluate(() => {
    const content = document.querySelector('.content')
    const header = document.querySelector('.header-inner')
    const queue = document.querySelector('.queue-panel')
    if (!(content instanceof HTMLElement) || !(header instanceof HTMLElement) || !(queue instanceof HTMLElement)) {
      throw new Error('Görünüm ölçümü için layout öğeleri bulunamadı')
    }
    const rootStyle = getComputedStyle(document.documentElement)
    const contentStyle = getComputedStyle(content)
    const rect = content.getBoundingClientRect()
    return {
      contentMax: contentStyle.maxWidth,
      headerMax: getComputedStyle(header).maxWidth,
      gutter: rootStyle.getPropertyValue('--page-gutter').trim(),
      gap: contentStyle.columnGap,
      panelPadding: getComputedStyle(queue).paddingTop,
      contentX: rect.x,
      contentWidth: rect.width
    }
  })
}

test('Ayarlar gerçek Electron’da erişilebilir, responsive, kalıcı ve görünümü gerçekten değiştirir', async () => {
  test.setTimeout(240_000)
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
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.evaluate(async () => {
      await window.neko.queue.clear()
      window.localStorage.clear()
    })
    await page.reload()
    await setViewport(app, page, 1600, 900)

    await expect(page.locator('html')).toHaveAttribute('data-density', 'comfortable')
    await expect(page.locator('html')).toHaveAttribute('data-layout', 'fluid')
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'system')
    const defaults = await readAppearanceCss(page)
    expect(defaults).toMatchObject({
      contentMax: 'none',
      headerMax: 'none',
      gutter: '16px',
      gap: '20px',
      panelPadding: '28px',
      contentX: 0,
      contentWidth: 1600
    })

    // Boş kuyrukta playback wave render edilmez; CSS davranışı için geçici ve
    // aynı sınıfları taşıyan bir ölçüm öğesi kullan. Öğe ekran görüntüsünden önce kaldırılır.
    await page.evaluate(() => {
      const wave = document.createElement('div')
      wave.id = 'settings-motion-probe'
      wave.className = 'playback-wave playback-wave--active'
      const bar = document.createElement('span')
      bar.className = 'playback-wave-bar'
      wave.appendChild(bar)
      document.body.appendChild(wave)
    })
    const motionProbe = page.locator('#settings-motion-probe .playback-wave-bar')
    await expect(motionProbe).toHaveCSS('animation-name', 'neko-wave')

    const settingsButton = page.getByRole('button', { name: 'Ayarlar', exact: true })
    await settingsButton.click()
    const dialog = page.getByRole('dialog', { name: 'NekoMusic Ayarları' })
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveCSS('animation-name', 'neko-dialog-in')
    await expect(dialog).toHaveCSS('animation-duration', '0.18s')
    await expect(page.locator('.settings-backdrop')).toHaveCSS('animation-name', 'neko-backdrop-in')
    await expect(settingsButton).toHaveAttribute('aria-expanded', 'true')
    const close = page.getByRole('button', { name: 'Ayarları kapat', exact: true })
    await expect(close).toBeFocused()

    const updateState = await page.evaluate(() => window.neko.update?.getState())
    expect(updateState?.mode).toBe('disabled')
    await expect(page.getByRole('button', { name: 'Güncellemeleri kontrol et', exact: true })).toBeDisabled()
    await expect(page.getByText(/Bu paket otomatik güncellemeyi desteklemiyor/)).toBeVisible()

    await page.getByRole('combobox', { name: 'Vurgu rengi', exact: true }).selectOption('blue')
    await page.getByRole('combobox', { name: 'Yoğunluk', exact: true }).selectOption('compact')
    await page.getByRole('combobox', { name: 'Yerleşim genişliği', exact: true }).selectOption('centered')
    await page.getByRole('combobox', { name: 'Hareket', exact: true }).selectOption('reduce')

    await expect(page.locator('html')).toHaveAttribute('data-accent', 'blue')
    await expect(page.locator('html')).toHaveAttribute('data-density', 'compact')
    await expect(page.locator('html')).toHaveAttribute('data-layout', 'centered')
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduce')
    await expect(page.getByLabel('Renk', { exact: true })).toHaveValue('blue')
    await expect.poll(() => page.evaluate(() => {
      const settings = JSON.parse(window.localStorage.getItem('nekomusic.settings.v1') ?? '{}') as Record<string, unknown>
      return [settings.accent, settings.density, settings.layout, settings.motion].join(',')
    })).toBe('blue,compact,centered,reduce')

    const centered = await readAppearanceCss(page)
    expect(centered).toMatchObject({
      contentMax: '1320px',
      headerMax: '1264px',
      gutter: '28px',
      gap: '12px',
      panelPadding: '18px',
      contentX: 140,
      contentWidth: 1320
    })

    // Açık sistem tercihine rağmen uygulamanın kendi reduce seçimi animasyonu kapatır.
    await expect(motionProbe).toHaveCSS('animation-name', 'none')
    await expect(dialog).toHaveCSS('animation-name', 'none')
    await expect(page.locator('.queue-view')).toHaveCSS('animation-name', 'none')
    const transitionSeconds = await close.evaluate((element) => Number.parseFloat(getComputedStyle(element).transitionDuration))
    expect(transitionSeconds).toBeLessThan(0.001)
    await page.locator('#settings-motion-probe').evaluate((element) => element.remove())

    await capture(page, 1600, 900, '1600x900-settings-centered-compact.png')
    await setViewport(app, page, 1280, 720)
    await capture(page, 1280, 720, '1280x720-settings-dialog.png')
    await setViewport(app, page, 1024, 768)
    await capture(page, 1024, 768, '1024x768-settings-dialog.png')

    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(settingsButton).toHaveAttribute('aria-expanded', 'false')
    await expect(settingsButton).toBeFocused()

    // Gerçek process restart sonrası yalnızca state değil CSS ve kontroller de geri yüklenir.
    await app.close()
    app = await launch()
    page = await app.firstWindow()
    attachErrorCollectors(page)
    await setViewport(app, page, 1600, 900)
    await expect(page.locator('html')).toHaveAttribute('data-accent', 'blue')
    await expect(page.locator('html')).toHaveAttribute('data-density', 'compact')
    await expect(page.locator('html')).toHaveAttribute('data-layout', 'centered')
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduce')
    expect(await readAppearanceCss(page)).toMatchObject({
      contentMax: '1320px',
      headerMax: '1264px',
      gutter: '28px',
      gap: '12px',
      panelPadding: '18px'
    })

    await openSettings(page)
    await expect(page.getByRole('combobox', { name: 'Vurgu rengi', exact: true })).toHaveValue('blue')
    await expect(page.getByRole('combobox', { name: 'Yoğunluk', exact: true })).toHaveValue('compact')
    await expect(page.getByRole('combobox', { name: 'Yerleşim genişliği', exact: true })).toHaveValue('centered')
    await expect(page.getByRole('combobox', { name: 'Hareket', exact: true })).toHaveValue('reduce')
    await page.getByRole('button', { name: 'Ayarları kapat', exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Ayarlar', exact: true })).toBeFocused()

    // Sonraki runtime testleri varsayılan akışkan görünümü alsın.
    await page.evaluate(async () => {
      await window.neko.queue.clear()
      window.localStorage.clear()
    })
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-layout', 'fluid')
    await expect(page.locator('html')).toHaveAttribute('data-density', 'comfortable')
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'system')

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  } finally {
    await app.close()
  }
})
