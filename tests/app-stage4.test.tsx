import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '@renderer/App'
import type { PlaybackEngine } from '@renderer/playback/engine'
import { createPlaybackEngine, type AudioAdapter } from '@renderer/playback/engine'
import type { NekoFileSelection, NekoFilesApi } from '@renderer/env'
import { createObjectUrlStub, restoreObjectUrl, getObjectUrlSpies } from './helpers/object-url-stub'

class FakeAudioAdapter implements AudioAdapter {
  readonly element = document.createElement('audio')
  duration = 100
  currentTime = 0
  volume = 1
  muted = false
  playCount = 0
  pauseCount = 0
  resetCount = 0
  lastSrc: string | null = null

  setSource(src: string): void {
    this.lastSrc = src
  }
  load(): void {}
  async play(): Promise<void> {
    this.playCount += 1
    this.element.dispatchEvent(new Event('play'))
  }
  pause(): void {
    this.pauseCount += 1
    this.element.dispatchEvent(new Event('pause'))
  }
  reset(): void {
    this.resetCount += 1
    this.lastSrc = null
  }
}

function makeEngine(): { engine: PlaybackEngine; adapter: FakeAudioAdapter } {
  const adapter = new FakeAudioAdapter()
  const engine = createPlaybackEngine(() => adapter)
  return { engine, adapter }
}

function fakeSelection(files: { id: string; name: string }[], rejected: string[] = []): NekoFileSelection {
  return { id: 'sel-1', files, rejected }
}

function bytesFor(name: string): Uint8Array {
  return new TextEncoder().encode(`mp3-bytes:${name}`)
}

interface NekoMocks {
  selectFiles: ReturnType<typeof vi.fn>
  selectFolder: ReturnType<typeof vi.fn>
  readFile: ReturnType<typeof vi.fn>
  releaseSelection: ReturnType<typeof vi.fn>
}

function installNeko(overrides: Partial<NekoFilesApi> = {}): NekoMocks {
  const selectFiles = vi.fn(async (): Promise<NekoFileSelection | null> => null)
  const selectFolder = vi.fn(async (): Promise<NekoFileSelection | null> => null)
  const readFile = vi.fn(async (_selectionId: string, fileId: string): Promise<Uint8Array | null> => {
    return bytesFor(fileId.replace('file-', ''))
  })
  const releaseSelection = vi.fn(async (): Promise<boolean> => true)

  if (overrides.selectFiles) {
    selectFiles.mockImplementation(overrides.selectFiles as () => Promise<NekoFileSelection | null>)
  }
  if (overrides.selectFolder) {
    selectFolder.mockImplementation(overrides.selectFolder as () => Promise<NekoFileSelection | null>)
  }
  if (overrides.readFile) {
    readFile.mockImplementation(overrides.readFile as (selectionId: string, fileId: string) => Promise<Uint8Array | null>)
  }

  const files: NekoFilesApi = { selectFiles, selectFolder, readFile, releaseSelection }
  window.neko = { version: 'stage-4', files }
  return { selectFiles, selectFolder, readFile, releaseSelection }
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
    const { engine } = makeEngine()
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-ahmet', name: 'ahmet.mp3' }, { id: 'file-burak', name: 'burak.mp3' }])
    })
    render(<App engine={engine} />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))

    await waitForQueueItem('ahmet')
    expect(queueItem('burak')).toBeDefined()
    expect(queueItem('ahmet').getAttribute('aria-current')).toBe('true')
    // Otomatik çalmaz: play hiç çağrılmadı, Duraklat düğmesi yok.
    expect(engine.state.status).not.toBe('playing')
    expect(screen.queryByRole('button', { name: 'Duraklat' })).toBeNull()
  })

  it('MP3 dışı dosya reddedilir (gerçekçi DTO); kuyrukta görünmez', async () => {
    installNeko({
      // Gerçekçi main DTO'su: rejected dosya files listesinde YOK.
      selectFiles: async () => fakeSelection([{ id: 'file-ahmet', name: 'ahmet.mp3' }], ['notlar.txt'])
    })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))

    await waitForQueueItem('ahmet')
    expect(within(queueList()).queryByText('notlar')).toBeNull()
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

  it('kısmi okuma hatasında mevcut kuyruk korunur; okunamayanlar ayrı mesajla raporlanır', async () => {
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-ilk', name: 'ilk.mp3' }])
    })
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('ilk')

    // Kuyruk doluyken kısmi hatalı ekleme:
    const readFile = vi.fn(async (_s: string, fileId: string): Promise<Uint8Array | null> => {
      if (fileId === 'file-bozuk') {
        return null
      }
      return bytesFor(fileId.replace('file-', ''))
    })
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-yeni', name: 'yeni.mp3' }, { id: 'file-bozuk', name: 'bozuk.mp3' }]),
      readFile
    })
    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))

    await waitForQueueItem('yeni')
    // Önceki kuyruk korundu:
    expect(queueItem('ilk')).toBeDefined()
    // Başarısız dosya kuyruğa girmedi:
    expect(within(queueList()).queryByText('bozuk')).toBeNull()
    // Mesaj format reddi DEĞİL, okunamayan dosya mesajı:
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('Okunamayan dosyalar')
    expect(alert.textContent).toContain('bozuk.mp3')
    expect(alert.textContent).not.toContain('yalnızca MP3')
  })

  it('okuma tamamlandığında selection release edilir (hata durumlarında da)', async () => {
    const readFile = vi.fn(async (_s: string, fileId: string): Promise<Uint8Array | null> => {
      if (fileId === 'file-bozuk') {
        return null
      }
      return bytesFor('ok')
    })
    const { releaseSelection } = installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-ok', name: 'ok.mp3' }, { id: 'file-bozuk', name: 'bozuk.mp3' }]),
      readFile
    })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('ok')

    await waitFor(() => {
      expect(releaseSelection).toHaveBeenCalledTimes(1)
      expect(releaseSelection).toHaveBeenCalledWith('sel-1')
    })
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

    expect(queueItem('zeynep').getAttribute('aria-current')).toBe('true')

    fireEvent.change(screen.getByLabelText('Sıralama'), { target: { value: 'title-asc' } })

    const titles = [...queueList().querySelectorAll('.queue-item-title')].map((el) => el.textContent)
    expect(titles).toEqual(['ahmet', 'zeynep'])
    expect(queueItem('zeynep').getAttribute('aria-current')).toBe('true')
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

  it('elle seçimde playing durumu korunur; çalmıyorsa yalnızca yüklenir', async () => {
    const { engine, adapter } = makeEngine()
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-a', name: 'ahmet.mp3' }, { id: 'file-b', name: 'burak.mp3' }])
    })
    render(<App engine={engine} />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('burak')
    expect(engine.state.status).toBe('ready')
    expect(engine.state.status).not.toBe('playing')

    // Çalmıyorken elle seçim: yeni parça yüklenir ama çalmaz.
    fireEvent.click(queueItem('burak'))
    await waitFor(() => {
      expect(queueItem('burak').getAttribute('aria-current')).toBe('true')
    })
    expect(adapter.playCount).toBe(0)
    expect(engine.state.status).not.toBe('playing')

    // Oynat ve sonra başka parçaya geç: yeni parça da çalar.
    fireEvent.click(screen.getByRole('button', { name: 'Oynat' }))
    await waitFor(() => {
      expect(engine.state.status).toBe('playing')
    })

    fireEvent.click(queueItem('ahmet'))
    await waitFor(() => {
      expect(queueItem('ahmet').getAttribute('aria-current')).toBe('true')
    })
    expect(engine.state.status).toBe('playing')
  })

  it('ended sonrası sıradaki parça otomatik yüklenir ve çalar; son parçada loop olmaz', async () => {
    const { engine, adapter } = makeEngine()
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-a', name: 'ahmet.mp3' }, { id: 'file-b', name: 'burak.mp3' }])
    })
    render(<App engine={engine} />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('burak')

    fireEvent.click(screen.getByRole('button', { name: 'Oynat' }))
    await waitFor(() => {
      expect(engine.state.status).toBe('playing')
    })
    const playsBeforeEnded = adapter.playCount

    // Parça biter:
    adapter.element.dispatchEvent(new Event('ended'))
    await waitFor(() => {
      expect(queueItem('burak').getAttribute('aria-current')).toBe('true')
    })
    // Otomatik geçiş autoplay ile çalar:
    expect(adapter.playCount).toBeGreaterThan(playsBeforeEnded)
    expect(engine.state.status).toBe('playing')

    // Son parçada ended: kalır, loop yok.
    const playsAtLast = adapter.playCount
    adapter.element.dispatchEvent(new Event('ended'))
    await waitFor(() => {
      expect(engine.state.status).toBe('ended')
    })
    expect(adapter.playCount).toBe(playsAtLast)
    expect(queueItem('burak').getAttribute('aria-current')).toBe('true')
  })

  it('current çıkarma: engine.clear eski src den ayrıldıktan sonra URL revoke edilir', async () => {
    const { engine } = makeEngine()
    const clearSpy = vi.spyOn(engine, 'clear')
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-a', name: 'ahmet.mp3' }, { id: 'file-b', name: 'burak.mp3' }])
    })
    render(<App engine={engine} />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('burak')
    expect(queueItem('ahmet').getAttribute('aria-current')).toBe('true')

    const spies = getObjectUrlSpies()
    expect(spies).not.toBeNull()
    if (!spies) {
      return
    }

    fireEvent.click(screen.getByRole('button', { name: 'ahmet parçasını çıkar' }))
    await waitFor(() => {
      expect(clearSpy).toHaveBeenCalled()
      expect(spies.revokeSpy).toHaveBeenCalled()
    })

    // Sıralama: clear, revoke'dan önce çağrıldı.
    const clearCalls = clearSpy.mock.invocationCallOrder[0] ?? -1
    const revokeCalls = spies.revokeSpy.mock.invocationCallOrder[0] ?? -1
    expect(clearCalls).toBeLessThan(revokeCalls)

    // Current sonrası aynı indexedeki sonraki parça current olur.
    await waitFor(() => {
      expect(queueItem('burak').getAttribute('aria-current')).toBe('true')
    })
  })

  it('non-current çıkarma oynatmayı etkilemez', async () => {
    const { engine } = makeEngine()
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-a', name: 'ahmet.mp3' }, { id: 'file-b', name: 'burak.mp3' }])
    })
    render(<App engine={engine} />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('burak')

    fireEvent.click(screen.getByRole('button', { name: 'Oynat' }))
    await waitFor(() => {
      expect(engine.state.status).toBe('playing')
    })

    fireEvent.click(screen.getByRole('button', { name: 'burak parçasını çıkar' }))
    await waitFor(() => {
      expect(within(queueList()).queryByText('burak')).toBeNull()
    })

    // Current (ahmet) çalmaya devam eder.
    expect(queueItem('ahmet').getAttribute('aria-current')).toBe('true')
    expect(engine.state.status).toBe('playing')
  })

  it('unmount: engine temizliği sonrası revokeAll; her URL tam bir kez revoke edilir', async () => {
    const { engine } = makeEngine()
    const clearSpy = vi.spyOn(engine, 'clear')
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-a', name: 'ahmet.mp3' }, { id: 'file-b', name: 'burak.mp3' }])
    })
    const { unmount } = render(<App engine={engine} />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('burak')

    // Non-current çıkarma: 1 revoke.
    fireEvent.click(screen.getByRole('button', { name: 'burak parçasını çıkar' }))
    await waitFor(() => {
      expect(within(queueList()).queryByText('burak')).toBeNull()
    })

    const spies = getObjectUrlSpies()
    if (!spies) {
      throw new Error('URL spies bulunamadı')
    }
    const revokesAfterRemove = spies.revokeSpy.mock.calls.length
    expect(revokesAfterRemove).toBe(1)

    unmount()
    await waitFor(() => {
      expect(clearSpy).toHaveBeenCalled()
    })

    // Unmount: kalan 1 URL revoke edilir; toplam tam 2 (exactly-once).
    expect(spies.revokeSpy.mock.calls.length).toBe(2)
    // Sıralama: son clear çağrısı unmount revokelarından önce.
    const lastClear = clearSpy.mock.invocationCallOrder.at(-1) ?? -1
    const lastRevoke = spies.revokeSpy.mock.invocationCallOrder.at(-1) ?? -1
    expect(lastClear).toBeLessThan(lastRevoke)
  })

  it('eşzamanlı eklemeler kaybolmaz; yetim object URL oluşmaz (deferred promises)', async () => {
    installNeko()
    render(<App />)

    const queuePanel = screen.getByRole('region', { name: 'Çalma Kuyruğu' })

    const deferredA = createDeferred<Uint8Array>()
    const deferredB = createDeferred<Uint8Array>()

    const fileA = { name: 'a.mp3', arrayBuffer: () => deferredA.promise } as unknown as File
    const fileB = { name: 'b.mp3', arrayBuffer: () => deferredB.promise } as unknown as File

    // İki drop işlemi neredeyse eşzamanlı başlatılır.
    fireEvent.drop(queuePanel, { dataTransfer: { items: [], files: [fileA] } })
    fireEvent.drop(queuePanel, { dataTransfer: { items: [], files: [fileB] } })

    deferredA.resolve(bytesFor('a'))
    deferredB.resolve(bytesFor('b'))

    await waitForQueueItem('a')
    await waitForQueueItem('b')

    // İki ekleme de tamamlandı; hiçbir ekleme kaybolmadı.
    const spies = getObjectUrlSpies()
    if (!spies) {
      throw new Error('URL spies bulunamadı')
    }
    expect(spies.createSpy).toHaveBeenCalledTimes(2)
    expect(spies.revokeSpy).not.toHaveBeenCalled()
  })

  it('drop: top-level MP3 dışı dosya reddedilir, MP3 eklenir', async () => {
    installNeko()
    render(<App />)

    const queuePanel = screen.getByRole('region', { name: 'Çalma Kuyruğu' })
    const mp3 = new File([new Uint8Array([1])], 'klasik.mp3', { type: 'audio/mpeg' })
    const txt = new File([new Uint8Array([1])], 'notlar.txt', { type: 'text/plain' })
    fireEvent.drop(queuePanel, { dataTransfer: { items: [], files: [mp3, txt] } })

    await waitForQueueItem('klasik')
    expect(within(queueList()).queryByText('notlar')).toBeNull()
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('notlar.txt')
    expect(alert.textContent).toContain('yalnızca MP3')
  })

  it('drop: birden fazla dosyada kısmi okuma hatası — başarılı dosyalar eklenir', async () => {
    installNeko()
    render(<App />)

    const queuePanel = screen.getByRole('region', { name: 'Çalma Kuyruğu' })
    const ok = new File([new Uint8Array([1])], 'iyi.mp3', { type: 'audio/mpeg' })
    const broken = {
      name: 'bozuk2.mp3',
      arrayBuffer: () => Promise.reject(new Error('okunamadı'))
    } as unknown as File
    fireEvent.drop(queuePanel, { dataTransfer: { items: [], files: [ok, broken] } })

    await waitForQueueItem('iyi')
    expect(within(queueList()).queryByText('bozuk2')).toBeNull()
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('Okunamayan dosyalar')
    expect(alert.textContent).toContain('bozuk2.mp3')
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
    render(<App />)
    expect(window.neko.version).toBe('stage-4')
  })
})

function createDeferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (reason?: unknown) => void } {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}
