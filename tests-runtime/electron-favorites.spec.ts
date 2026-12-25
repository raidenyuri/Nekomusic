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
      target.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }))
    },
    [name, base64] as [string, string]
  )
}

function queueItemLocator(page: Page, title: string) {
  return page.locator('.queue-item-title', { hasText: title })
}

test('favoriler gerçek Electron yeniden yüklemesinde içerik kimliğiyle kalır', async () => {
  const app: ElectronApplication = await _electron.launch({
    args: [join(import.meta.dirname, '..')]
  })

  try {
    const page = await app.firstWindow()
    const pageErrors: string[] = []
    page.on('pageerror', (error) => {
      pageErrors.push(String(error))
    })

    // Önceki runtime testlerinden bağımsız, temiz favori ve kuyruk depoları.
    await page.evaluate(async () => {
      await window.neko.queue.clear()
      window.localStorage.clear()
    })
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeVisible()

    const bytesA = generateSilentMp3(4)
    const bytesB = generateSilentMp3(4)
    // Aynı frame üretecinin iki farklı dosya adı için aynı içerik üretmesini
    // önle: favori kimliği bilerek dosya adı değil içerik hash'idir.
    bytesB[10] = 1

    await dropFile(page, FIXTURE_A.name, toBase64(bytesA))
    await expect(queueItemLocator(page, FIXTURE_A.title)).toBeVisible()
    await dropFile(page, FIXTURE_B.name, toBase64(bytesB))
    await expect(queueItemLocator(page, FIXTURE_B.title)).toBeVisible()

    await page.getByRole('button', { name: `${FIXTURE_A.title} parçasını favorilere ekle` }).click()
    await expect(page.getByRole('button', { name: 'Favorilerden çıkar', exact: true })).toBeVisible()

    const listsTab = page.getByRole('tab', { name: 'Listeler', exact: true })
    const queueTab = page.getByRole('tab', { name: 'Kuyruk', exact: true })
    const queueHeadingActions = page.locator('.queue-heading-actions')
    await expect(queueHeadingActions.getByRole('button', { name: 'Favorileri göster', exact: true })).toHaveCount(0)
    await expect(page.locator('.favorites-count')).toHaveCount(0)

    await listsTab.click()
    await expect(page.getByRole('button', { name: 'Favoriler, 1 şarkı', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Favoriler, 1 şarkı', exact: true }).click()
    await expect(queueTab).toHaveAttribute('aria-selected', 'true')
    await expect(queueItemLocator(page, FIXTURE_A.title)).toBeVisible()
    await expect(queueItemLocator(page, FIXTURE_B.title)).toHaveCount(0)
    await page.getByRole('button', { name: 'Tüm kuyruğu göster', exact: true }).click()
    await expect(queueItemLocator(page, FIXTURE_B.title)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Tüm kuyruğu göster', exact: true })).toHaveCount(0)

    // Gerçek renderer reload'u: kuyruk, ses byte'ları ve favori deposu birlikte geri gelir.
    await page.reload()
    await expect(queueItemLocator(page, FIXTURE_A.title)).toBeVisible()
    await expect(queueItemLocator(page, FIXTURE_B.title)).toBeVisible()
    await expect(queueHeadingActions.getByRole('button', { name: 'Favorileri göster', exact: true })).toHaveCount(0)
    await listsTab.click()
    await expect(page.getByRole('button', { name: 'Favoriler, 1 şarkı', exact: true })).toBeVisible()
    await queueTab.click()
    await expect(page.getByRole('button', { name: `${FIXTURE_A.title} parçasını favorilerden çıkar` })).toBeVisible()
    await expect(page.getByRole('button', { name: `${FIXTURE_B.title} parçasını favorilere ekle` })).toBeVisible()

    await expect(page.getByRole('button', { name: 'Favorilerden çıkar', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Favorilerden çıkar', exact: true }).click()
    await expect(page.getByRole('button', { name: `${FIXTURE_A.title} parçasını favorilere ekle` })).toBeVisible()
    await listsTab.click()
    await expect(page.getByRole('button', { name: 'Favoriler, 0 şarkı', exact: true })).toBeVisible()
    expect(pageErrors).toEqual([])
  } finally {
    await app.close()
  }
})
