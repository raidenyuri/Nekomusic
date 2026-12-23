import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '@renderer/App'
import type { NekoFileSelection, NekoFilesApi } from '@renderer/env'
import { createObjectUrlStub, restoreObjectUrl } from './helpers/object-url-stub'

function fakeSelection(files: { id: string; name: string }[], rejected: string[] = []): NekoFileSelection {
  return { id: 'sel-1', files, rejected }
}

function bytesFor(name: string): Uint8Array {
  const encoded = new TextEncoder().encode(`mp3-bytes:${name}`)
  return encoded
}

function installNeko(overrides: Partial<NekoFilesApi> = {}): { selectFiles: ReturnType<typeof vi.fn>; selectFolder: ReturnType<typeof vi.fn>; readFile: ReturnType<typeof vi.fn> } {
  const selectFiles = vi.fn(async (): Promise<NekoFileSelection | null> => null)
  const selectFolder = vi.fn(async (): Promise<NekoFileSelection | null> => null)
  const readFile = vi.fn(async (_selectionId: string, fileId: string): Promise<Uint8Array | null> => {
    const name = fileId.replace('file-', '')
    return bytesFor(name)
  })

  Object.assign(selectFiles, {})
  if (overrides.selectFiles) {
    selectFiles.mockImplementation(overrides.selectFiles)
  }
  if (overrides.selectFolder) {
    selectFolder.mockImplementation(overrides.selectFolder)
  }
  if (overrides.readFile) {
    readFile.mockImplementation(overrides.readFile)
  }

  const files: NekoFilesApi = { selectFiles, selectFolder, readFile }
  window.neko = { version: 'stage-4', files }
  return { selectFiles, selectFolder, readFile }
}

function queueList(): HTMLElement {
  return screen.getByRole('list', { name: 'Kuyruktaki şarkılar' })
}

function queueItem(title: string): HTMLElement {
  return within(queueList()).getByText(title)
}

async function waitForQueueItem(title: string): Promise<void> {
  await waitFor(() => {
    expect(within(screen.getByRole('list', { name: 'Kuyruktaki şarkılar' })).getByText(title)).toBeDefined()
  })
}

afterEach(() => {
  cleanup()
  restoreObjectUrl()
  delete (window as { neko?: unknown }).neko
})

describe('App: dosya erişimi ve kuyruk akışları', () => {
  beforeEach(() => {
    createObjectUrlStub()
  })

  it('Dosya Aç etkin, Tema/Yardım disabled (regresyon)', () => {
    installNeko()
    render(<App />)

    expect((screen.getByRole('button', { name: 'Dosya Aç' }) as HTMLButtonElement).disabled).toBe(false)
    expect((screen.getByRole('button', { name: 'Klasör Aç' }) as HTMLButtonElement).disabled).toBe(false)
    expect((screen.getByRole('button', { name: 'Tema' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Yardım' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('Dosya Aç ile dosyalar kuyruğa eklenir; ilk ekleme current olur ama otomatik çalmaz', async () => {
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-a', name: 'ahmet.mp3' }, { id: 'file-b', name: 'burak.mp3' }])
    })
    render(<App />)

    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Dosya Aç' }) as HTMLButtonElement).disabled).toBe(false)
    })
    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))

    await waitForQueueItem('ahmet')
    expect(queueItem('burak')).toBeDefined()

    // İlk ekleme current olur:
    expect(queueItem('ahmet').getAttribute('aria-current')).toBe('true')
    // Otomatik çalmaz: Oynat düğmesi 'Oynat' durumundadır (engine loading/ready,
    // playing değil) ve Duraklat etiketi yoktur.
    expect(screen.queryByRole('button', { name: 'Duraklat' })).toBeNull()
  })

  it('MP3 dışı dosyalar reddedilir ve Türkçe özet hata gösterilir; başarılı dosyalar eklenir', async () => {
    installNeko({
      selectFiles: async () =>
        fakeSelection([{ id: 'file-a', name: 'ahmet.mp3' }, { id: 'file-b', name: 'notlar.txt' }], ['notlar.txt'])
    })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))

    await waitForQueueItem('ahmet')
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('notlar.txt')
    expect(alert.textContent).toContain('yalnızca MP3')
  })

  it('dialog iptali (null) no-op: kuyruk değişmez, hata üretilmez', async () => {
    const { selectFiles } = installNeko({ selectFiles: async () => null })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))

    await waitFor(() => {
      expect(selectFiles).toHaveBeenCalledTimes(1)
    })
    expect(screen.getByText('Henüz şarkı eklenmedi.')).toBeDefined()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('kısmi okuma hatasında başarılı dosyalar eklenir ve mevcut kuyruk korunur', async () => {
    const readFile = vi.fn(async (_selectionId: string, fileId: string): Promise<Uint8Array | null> => {
      if (fileId === 'file-broken') {
        return null
      }
      return bytesFor(fileId.replace('file-', ''))
    })
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-ok', name: 'ok.mp3' }, { id: 'file-broken', name: 'bozuk.mp3' }]),
      readFile
    })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))

    await waitForQueueItem('ok')
    expect(within(queueList()).queryByText('bozuk')).toBeNull()
    expect(screen.getByRole('alert').textContent).toContain('bozuk.mp3')
  })

  it('kuyrukta arama yalnızca görünümü filtreler; current korunur', async () => {
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-ahmet', name: 'ahmet.mp3' }, { id: 'file-burak', name: 'burak.mp3' }])
    })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('burak')

    fireEvent.change(screen.getByLabelText('Kuyrukta ara'), { target: { value: 'burak' } })

    expect(screen.queryByText('Aramaya uygun şarkı yok.')).toBeNull()
    expect(queueItem('burak')).toBeDefined()
    expect(within(queueList()).queryByText('ahmet')).toBeNull()
    // Ahmet current olarak korunur (görünmez ama listeden çıkmadı):
    fireEvent.change(screen.getByLabelText('Kuyrukta ara'), { target: { value: '' } })
    expect(queueItem('ahmet').getAttribute('aria-current')).toBe('true')
  })

  it('sıralama değişimi kuyruğu yeniden sıralar ve current ID korunur', async () => {
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-z', name: 'zeynep.mp3' }, { id: 'file-a', name: 'ahmet.mp3' }])
    })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('ahmet')

    // Current zeynep (ilk ekleme):
    expect(queueItem('zeynep').getAttribute('aria-current')).toBe('true')

    fireEvent.change(screen.getByLabelText('Sıralama'), { target: { value: 'title-asc' } })

    const list = queueList()
    const titles = [...list.querySelectorAll('.queue-item-title')].map((el) => el.textContent)
    expect(titles).toEqual(['ahmet', 'zeynep'])
    expect(queueItem('zeynep').getAttribute('aria-current')).toBe('true')
  })

  it('kuyruk item seçimi current yapar; çıkarma current değişince yeni current yüklenir', async () => {
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-a', name: 'ahmet.mp3' }, { id: 'file-b', name: 'burak.mp3' }, { id: 'file-c', name: 'ceylan.mp3' }])
    })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('ceylan')

    // Elle seçim:
    fireEvent.click(queueItem('burak'))
    expect(queueItem('burak').getAttribute('aria-current')).toBe('true')

    // Current çıkarma: aynı indexedeki sonraki (ceylan) current olur.
    fireEvent.click(screen.getByRole('button', { name: 'burak parçasını çıkar' }))
    await waitFor(() => {
      expect(queueItem('ceylan').getAttribute('aria-current')).toBe('true')
    })
    expect(within(queueList()).queryByText('burak')).toBeNull()
  })

  it('non-current çıkarma currentı korur', async () => {
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-a', name: 'ahmet.mp3' }, { id: 'file-b', name: 'burak.mp3' }])
    })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('burak')

    fireEvent.click(screen.getByRole('button', { name: 'burak parçasını çıkar' }))
    await waitFor(() => {
      expect(within(queueList()).queryByText('burak')).toBeNull()
    })
    expect(queueItem('ahmet').getAttribute('aria-current')).toBe('true')
  })

  it('son parça çıkarıldığında kuyruk boşalır ve boş durum döner', async () => {
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-a', name: 'ahmet.mp3' }])
    })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('ahmet')

    fireEvent.click(screen.getByRole('button', { name: 'ahmet parçasını çıkar' }))
    await waitFor(() => {
      expect(screen.getByText('Henüz şarkı eklenmedi.')).toBeDefined()
    })
    expect(screen.getByText('Çalan şarkı yok')).toBeDefined()
  })

  it('önceki/sonraki boundary: tek parçada her iki düğme disabled', async () => {
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-a', name: 'ahmet.mp3' }])
    })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('ahmet')

    expect((screen.getByRole('button', { name: 'Önceki şarkı' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Sonraki şarkı' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('önceki/sonraki ile parçalar arası geçiş currentı taşır', async () => {
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-a', name: 'ahmet.mp3' }, { id: 'file-b', name: 'burak.mp3' }])
    })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('burak')

    fireEvent.click(screen.getByRole('button', { name: 'Sonraki şarkı' }))
    await waitFor(() => {
      expect(queueItem('burak').getAttribute('aria-current')).toBe('true')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Önceki şarkı' }))
    await waitFor(() => {
      expect(queueItem('ahmet').getAttribute('aria-current')).toBe('true')
    })
  })

  it('Klasör Aç akışı dosyaları ekler', async () => {
    installNeko({
      selectFolder: async () => fakeSelection([{ id: 'file-x', name: 'klasor.mp3' }])
    })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Klasör Aç' }))
    await waitForQueueItem('klasor')
  })

  it('window.neko.version stage-4 olur', () => {
    installNeko()
    expect(window.neko.version).toBe('stage-4')
    render(<App />)
    expect(window.neko.version).toBe('stage-4')
  })
})
