import { expect, test, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { join } from 'node:path'
import { generateSilentMp3, toBase64 } from './fixtures'

const ROOT = join(import.meta.dirname, '..')
const FIXTURE_A = { name: 'neko-kisa-yol-bir.mp3', title: 'neko-kisa-yol-bir', frames: 400 }
const FIXTURE_B = { name: 'neko-kisa-yol-iki.mp3', title: 'neko-kisa-yol-iki', frames: 420 }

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
    target.dispatchEvent(new DragEvent('drop', {
      dataTransfer: transfer,
      bubbles: true,
      cancelable: true
    }))
  }, [name, base64] as [string, string])
}

function queueItem(page: Page, title: string) {
  return page.locator('.queue-item-title', { hasText: title })
}

async function blurActiveElement(page: Page): Promise<void> {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
  })
}

async function storedSettings(page: Page): Promise<{ volume: number; muted: boolean }> {
  return page.evaluate(() => {
    return JSON.parse(window.localStorage.getItem('nekomusic.settings.v1') ?? '{}') as { volume: number; muted: boolean }
  })
}

async function storedFavoriteCount(page: Page): Promise<number> {
  return page.evaluate(() => {
    const value = JSON.parse(window.localStorage.getItem('nekomusic.favorites.v1') ?? '[]') as unknown
    return Array.isArray(value) ? value.length : -1
  })
}

test('klavye kısayolları gerçek Electron ve HTMLAudioElement ile çalışır', async () => {
  test.setTimeout(180_000)
  const app: ElectronApplication = await _electron.launch({ args: [ROOT] })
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
    await expect(page.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeVisible()

    await dropFile(page, FIXTURE_A.name, toBase64(generateSilentMp3(FIXTURE_A.frames)))
    await expect(queueItem(page, FIXTURE_A.title)).toBeVisible()
    await dropFile(page, FIXTURE_B.name, toBase64(generateSilentMp3(FIXTURE_B.frames)))
    await expect(queueItem(page, FIXTURE_B.title)).toBeVisible()
    await expect(page.locator('h3.empty-title').first()).toHaveText(FIXTURE_A.title)
    await expect(page.getByLabel('Şarkı ilerlemesi')).toBeEnabled()

    // Odaklı düğmede Space yalnızca native click üretmelidir; global dinleyici
    // ikinci bir toggle uygulamamalıdır.
    await page.getByRole('button', { name: 'Oynat' }).focus()
    await page.keyboard.press('Space')
    await expect(page.getByRole('button', { name: 'Duraklat' })).toBeVisible()
    await page.keyboard.press('Space')
    await expect(page.getByRole('button', { name: 'Oynat' })).toBeVisible()

    // Odak düğmede değilken Space gerçek oynatmayı başlatır ve duraklatır.
    await blurActiveElement(page)
    await page.keyboard.press('Space')
    await expect(page.getByRole('button', { name: 'Duraklat' })).toBeVisible()
    await expect.poll(async () => Number(await page.getByLabel('Şarkı ilerlemesi').inputValue())).toBeGreaterThan(0)
    await page.keyboard.press('Space')
    await expect(page.getByRole('button', { name: 'Oynat' })).toBeVisible()

    const seek = page.getByLabel('Şarkı ilerlemesi')
    const beforeSeek = Number(await seek.inputValue())
    await page.keyboard.press('ArrowRight')
    await expect.poll(async () => Number(await seek.inputValue())).toBeCloseTo(beforeSeek + 5, 1)
    await page.keyboard.press('ArrowLeft')
    await expect.poll(async () => Number(await seek.inputValue())).toBeCloseTo(beforeSeek, 1)

    const volume = page.getByLabel('Ses düzeyi')
    await page.keyboard.press('ArrowDown')
    await expect(volume).toHaveValue('95')
    await expect.poll(async () => (await storedSettings(page)).volume).toBe(0.95)
    await page.keyboard.press('ArrowUp')
    await expect(volume).toHaveValue('100')
    await expect.poll(async () => (await storedSettings(page)).volume).toBe(1)

    await page.keyboard.press('m')
    await expect(page.getByRole('button', { name: 'Sesi aç' })).toBeVisible()
    await expect.poll(async () => (await storedSettings(page)).muted).toBe(true)
    await page.keyboard.press('m')
    await expect(page.getByRole('button', { name: 'Sessize al' })).toBeVisible()
    await expect.poll(async () => (await storedSettings(page)).muted).toBe(false)

    await page.keyboard.press('f')
    await expect(page.getByRole('button', { name: 'Favorilerden çıkar', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => storedFavoriteCount(page)).toBe(1)
    await page.keyboard.press('f')
    await expect(page.getByRole('button', { name: 'Favorilere ekle', exact: true })).toHaveAttribute('aria-pressed', 'false')
    await expect.poll(() => storedFavoriteCount(page)).toBe(0)

    await page.keyboard.press('n')
    await expect(page.locator('h3.empty-title').first()).toHaveText(FIXTURE_B.title)
    await expect(queueItem(page, FIXTURE_B.title)).toHaveAttribute('aria-current', 'true')
    await expect(page.getByRole('button', { name: 'Sonraki şarkı' })).toBeDisabled()
    await page.keyboard.press('p')
    await expect(page.locator('h3.empty-title').first()).toHaveText(FIXTURE_A.title)
    await expect(queueItem(page, FIXTURE_A.title)).toHaveAttribute('aria-current', 'true')
    await expect(page.getByRole('button', { name: 'Önceki şarkı' })).toBeDisabled()

    // Metin girişi ve modifier'li tuşlar global kısayolları tetiklememeli.
    await page.getByRole('tab', { name: 'Listeler', exact: true }).click()
    await page.getByRole('button', { name: 'Yeni liste', exact: true }).click()
    const playlistName = page.getByRole('textbox', { name: 'Çalma listesi adı', exact: true })
    await playlistName.focus()
    await page.keyboard.press('m')
    await expect(playlistName).toHaveValue('m')
    await expect(page.getByRole('button', { name: 'Sessize al' })).toBeVisible()
    await page.keyboard.press('Space')
    await expect(playlistName).toHaveValue('m ')
    await expect(page.getByRole('button', { name: 'Oynat' })).toBeVisible()
    await blurActiveElement(page)
    await page.keyboard.press('Control+m')
    await expect(page.getByRole('button', { name: 'Sessize al' })).toBeVisible()

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  } finally {
    await app.close()
  }
})
