import { expect, test, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { join } from 'node:path'
import { mkdirSync, readFileSync } from 'node:fs'
import { generateSilentMp3, toBase64 } from './fixtures'

const ROOT = join(import.meta.dirname, '..')
const SCREENSHOT_DIR = join(ROOT, 'test-results', 'screenshots')
const FIXTURE = { name: 'neko-dalga.mp3', title: 'neko-dalga', frames: 1200 }

async function dropFixture(page: Page): Promise<void> {
  const base64 = toBase64(generateSilentMp3(FIXTURE.frames))
  await page.evaluate(([name, data]: [string, string]) => {
    const binary = atob(data)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index)
    }
    const transfer = new DataTransfer()
    transfer.items.add(new File([bytes], name, { type: 'audio/mpeg' }))
    const target = document.querySelector('.queue-panel')
    if (!target) {
      throw new Error('Kuyruk paneli bulunamadı')
    }
    target.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }))
  }, [FIXTURE.name, base64] as [string, string])
}

async function setViewport(app: ElectronApplication, page: Page, width: number, height: number): Promise<void> {
  const windowHandle = await app.browserWindow(page)
  await windowHandle.evaluate((win: { setContentSize(width: number, height: number): void }, size) => {
    win.setContentSize(size.width, size.height)
  }, { width, height })
  await expect.poll(() => page.evaluate(() => `${window.innerWidth}x${window.innerHeight}`)).toBe(`${width}x${height}`)
}

async function readWave(page: Page) {
  return page.locator('.playback-wave').evaluate((element) => {
    const bars = Array.from(element.querySelectorAll<HTMLElement>('.playback-wave-bar'))
    return {
      playing: element.getAttribute('data-playing'),
      count: bars.length,
      bars: bars.map((bar) => {
        const style = getComputedStyle(bar)
        return {
          animationName: style.animationName,
          animationPlayState: style.animationPlayState,
          transform: style.transform
        }
      })
    }
  })
}

async function readCover(page: Page) {
  return page.locator('.cover-placeholder').evaluate((element) => {
    const icon = element.querySelector<SVGElement>(':scope > svg')
    if (!icon) {
      throw new Error('Kapak ikonu bulunamadı')
    }
    const style = getComputedStyle(icon)
    return {
      playing: element.getAttribute('data-playing'),
      animationName: style.animationName,
      transform: style.transform
    }
  })
}

async function capture(page: Page, width: number, height: number, name: string): Promise<void> {
  const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(documentWidth).toBeLessThanOrEqual(width + 1)
  mkdirSync(SCREENSHOT_DIR, { recursive: true })
  const path = join(SCREENSHOT_DIR, name)
  await page.screenshot({ path, scale: 'css' })
  const png = readFileSync(path)
  expect({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) }).toEqual({ width, height })
}

test('accent dalga gerçek playing durumunda hareket eder, durur ve reduced-motion kurallarına uyar', async () => {
  test.setTimeout(180_000)
  const app = await _electron.launch({ args: [ROOT] })
  const pageErrors: string[] = []
  const consoleErrors: string[] = []

  try {
    const page = await app.firstWindow()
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
    await dropFixture(page)
    await expect(page.locator('.queue-item-title', { hasText: FIXTURE.title })).toBeVisible()
    const addedFeedback = page.locator('.queue-feedback--added')
    await expect(addedFeedback).toContainText('1 şarkı kuyruğa eklendi')
    await expect(addedFeedback).toHaveCSS('animation-name', 'neko-feedback-in')
    await expect(page.getByLabel('Şarkı ilerlemesi')).toBeEnabled()

    const queueList = page.getByRole('list', { name: 'Kuyruktaki şarkılar' })
    const timeline = await queueList.evaluate((element) => ({
      className: element.className,
      beforeContent: getComputedStyle(element, '::before').content
    }))
    expect(timeline).toEqual({ className: 'queue-list', beforeContent: 'none' })

    const initial = await readWave(page)
    expect(initial.playing).toBe('false')
    expect(initial.count).toBe(5)
    expect(initial.bars.every((bar) => bar.animationName === 'none')).toBe(true)
    expect(await readCover(page)).toMatchObject({ playing: 'false', animationName: 'none' })

    const queueView = page.locator('.queue-view')
    await expect(queueView).toHaveCSS('animation-name', 'neko-panel-in')
    await expect(queueView).toHaveCSS('animation-duration', '0.18s')
    await expect(page.locator('.queue-item').first()).toHaveCSS('animation-name', 'neko-queue-item-in')

    await setViewport(app, page, 1280, 720)
    await page.getByRole('button', { name: 'Oynat', exact: true }).click()
    await expect(page.locator('.playback-wave')).toHaveAttribute('data-playing', 'true')
    await expect.poll(async () => {
      const state = await readWave(page)
      return state.bars.every((bar) => bar.animationName === 'neko-wave' && bar.animationPlayState === 'running')
    }).toBe(true)

    const firstTransform = (await readWave(page)).bars[0].transform
    await expect.poll(async () => (await readWave(page)).bars[0].transform).not.toBe(firstTransform)
    await expect.poll(async () => (await readCover(page)).animationName).toBe('neko-cover-float')
    const firstCoverTransform = (await readCover(page)).transform
    await expect.poll(async () => (await readCover(page)).transform).not.toBe(firstCoverTransform)
    await capture(page, 1280, 720, '1280x720-wave-playing-purple.png')

    await page.getByRole('button', { name: 'Duraklat', exact: true }).click()
    await expect(page.locator('.playback-wave')).toHaveAttribute('data-playing', 'false')
    const paused = await readWave(page)
    expect(paused.bars.every((bar) => bar.animationName === 'none')).toBe(true)
    await page.waitForTimeout(250)
    expect((await readWave(page)).bars.map((bar) => bar.transform)).toEqual(paused.bars.map((bar) => bar.transform))
    await page.waitForTimeout(200)
    const pausedCover = await readCover(page)
    expect(pausedCover).toMatchObject({ playing: 'false', animationName: 'none' })
    await page.waitForTimeout(250)
    expect((await readCover(page)).transform).toBe(pausedCover.transform)

    await page.getByLabel('Renk', { exact: true }).selectOption('blue')
    await expect(page.locator('html')).toHaveAttribute('data-accent', 'blue')
    await setViewport(app, page, 1024, 768)
    await capture(page, 1024, 768, '1024x768-wave-paused-blue.png')

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.getByRole('button', { name: 'Oynat', exact: true }).click()
    await expect(page.locator('.playback-wave')).toHaveAttribute('data-playing', 'true')
    const reduced = await readWave(page)
    expect(reduced.bars.every((bar) => bar.animationName === 'none')).toBe(true)
    expect((await readCover(page)).animationName).toBe('none')
    await expect(page.locator('.queue-view')).toHaveCSS('animation-name', 'none')
    await expect(page.locator('.queue-item').first()).toHaveCSS('animation-name', 'none')
    await capture(page, 1024, 768, '1024x768-wave-reduced-motion-blue.png')

    await page.getByRole('button', { name: `${FIXTURE.title} parçasını kuyruktan çıkar` }).click()
    await expect(page.locator('.queue-item')).toHaveCount(0)
    const removedFeedback = page.locator('.queue-feedback--removed')
    await expect(removedFeedback).toContainText('ortak kitaplıkta kaldı')
    await expect(removedFeedback).toHaveCSS('animation-name', 'none')
    await page.getByRole('tab', { name: 'Listeler', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Tüm şarkılar, 1 şarkı', exact: true })).toBeVisible()
    await expect(page.locator('.lists-view')).toHaveCSS('animation-name', 'none')

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  } finally {
    await app.close()
  }
})
