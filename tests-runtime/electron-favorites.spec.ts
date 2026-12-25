import { expect, test, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { join } from 'node:path'
import { generateSilentMp3, toBase64 } from './fixtures'

const FIXTURE_A = { name: 'neko-fav-bir.mp3', title: 'neko-fav-bir' }
const FIXTURE_B = { name: 'neko-fav-iki.mp3', title: 'neko-fav-iki' }

async function dropFile(page: Page, name: string, base64: string): Promise<void> {
  await page.evaluate(
    ([fileName, data]: [string, string]) => {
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
    },
    [name, base64] as [string, string]
  )
}

function queueItem(page: Page, title: string) {
  return page.locator('.queue-item-title', { hasText: title })
}

test('favoriler Listeler detayında kalır; kuyruktan çıkarma byte ve üyeliği korur', async () => {
  test.setTimeout(120_000)
  const app: ElectronApplication = await _electron.launch({ args: [join(import.meta.dirname, '..')] })

  try {
    const page = await app.firstWindow()
    const pageErrors: string[] = []
    const consoleErrors: string[] = []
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
    await expect(page.getByRole('heading', { level: 2, name: 'Çalma Akışı' })).toBeVisible()

    const bytesA = generateSilentMp3(400)
    const bytesB = generateSilentMp3(400)
    bytesB[bytesB.length - 1] = 1
    await dropFile(page, FIXTURE_A.name, toBase64(bytesA))
    await expect(queueItem(page, FIXTURE_A.title)).toBeVisible()
    await dropFile(page, FIXTURE_B.name, toBase64(bytesB))
    await expect(queueItem(page, FIXTURE_B.title)).toBeVisible()

    await page.getByRole('button', { name: 'Favorilere ekle', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Favorilerden çıkar', exact: true })).toBeVisible()
    await expect(page.locator('.queue-heading-actions')).toHaveCount(0)
    await expect(page.locator('.favorites-count')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /parçasını favorilere ekle|parçasını favorilerden çıkar/ })).toHaveCount(0)

    const listsTab = page.getByRole('tab', { name: 'Listeler', exact: true })
    const queueTab = page.getByRole('tab', { name: 'Kuyruk', exact: true })
    await listsTab.click()
    await page.getByRole('button', { name: 'Favoriler, 1 şarkı', exact: true }).click()
    await expect(listsTab).toHaveAttribute('aria-selected', 'true')
    await expect(queueTab).toHaveAttribute('aria-selected', 'false')
    await expect(page.getByRole('heading', { level: 3, name: 'Favoriler', exact: true })).toBeVisible()
    await expect(page.locator('.collection-item-title', { hasText: FIXTURE_A.title })).toBeVisible()
    await expect(page.locator('.collection-item-title', { hasText: FIXTURE_B.title })).toHaveCount(0)

    await page.getByRole('button', { name: 'Listelere dön', exact: true }).click()
    await queueTab.click()
    await page.getByRole('button', { name: `${FIXTURE_A.title} parçasını kuyruktan çıkar`, exact: true }).click()
    await expect(queueItem(page, FIXTURE_A.title)).toHaveCount(0)
    await expect(queueItem(page, FIXTURE_B.title)).toHaveAttribute('aria-current', 'true')
    await expect.poll(() => page.evaluate(() => {
      const favorites = JSON.parse(window.localStorage.getItem('nekomusic.favorites.v1') ?? '[]') as unknown[]
      return favorites.length
    })).toBe(1)

    // Reload sonrası aktif kuyruk bir parçadır ama ortak kitaplık ve favori iki kaydı da korur.
    await page.reload()
    await expect(queueItem(page, FIXTURE_A.title)).toHaveCount(0)
    await expect(queueItem(page, FIXTURE_B.title)).toBeVisible()
    await listsTab.click()
    await expect(page.getByRole('button', { name: 'Tüm şarkılar, 2 şarkı', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Favoriler, 1 şarkı', exact: true }).click()
    await expect(page.locator('.collection-item-title', { hasText: FIXTURE_A.title })).toBeVisible()
    await expect(page.getByText('Ortak kitaplıkta', { exact: true })).toBeVisible()

    // Kitaplıkta kalan byte gerçekten çözümlenir ve yeniden çalınır.
    await page.getByRole('button', { name: `${FIXTURE_A.title} parçasını şimdi çal`, exact: true }).click()
    await expect(page.locator('h3.empty-title').first()).toHaveText(FIXTURE_A.title)
    await expect(page.locator('.track-status')).toHaveText('Çalıyor')
    await expect.poll(async () => Number(await page.locator('#seek').inputValue()), { timeout: 15000 }).toBeGreaterThan(0.1)
    await page.getByRole('button', { name: 'Duraklat', exact: true }).click()
    await queueTab.click()
    await expect(queueItem(page, FIXTURE_A.title)).toHaveAttribute('aria-current', 'true')
    await expect(queueItem(page, FIXTURE_B.title)).toBeVisible()

    await page.reload()
    await expect(queueItem(page, FIXTURE_A.title)).toHaveAttribute('aria-current', 'true')
    await expect(queueItem(page, FIXTURE_B.title)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Favorilerden çıkar', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Favorilerden çıkar', exact: true }).click()
    await listsTab.click()
    await expect(page.getByRole('button', { name: 'Favoriler, 0 şarkı', exact: true })).toBeVisible()

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  } finally {
    await app.close()
  }
})
