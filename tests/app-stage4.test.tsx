import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '@renderer/App'
import type { Playlist } from '@renderer/playlists/playlists'
import type { ListeningStatistic } from '@renderer/statistics/statistics'
import type { PlaybackEngine } from '@renderer/playback/engine'
import { createPlaybackEngine, type AudioAdapter } from '@renderer/playback/engine'
import type { NekoFileSelection, NekoFilesApi } from '@renderer/env'
import { createObjectUrlStub, restoreObjectUrl, getObjectUrlSpies } from './helpers/object-url-stub'
import { createQueueApiMock, type QueueApiMock } from './helpers/queue-api-mock'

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
  queue: QueueApiMock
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
  if (overrides.releaseSelection) {
    releaseSelection.mockImplementation(overrides.releaseSelection as () => Promise<boolean>)
  }

  const files: NekoFilesApi = { selectFiles, selectFolder, readFile, releaseSelection }
  const queue = createQueueApiMock()
  window.neko = { version: 'stage-5', files, queue: queue.api }
  return { selectFiles, selectFolder, readFile, releaseSelection, queue }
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

  it('Dosya Aç, Tema ve Yardım etkin (regresyon)', async () => {
    installNeko()
    render(<App />)

    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Dosya Aç' }) as HTMLButtonElement).disabled).toBe(false)
      expect((screen.getByRole('button', { name: 'Klasör Aç' }) as HTMLButtonElement).disabled).toBe(false)
      expect((screen.getByRole('combobox', { name: 'Tema' }) as HTMLSelectElement).disabled).toBe(false)
      expect((screen.getByRole('button', { name: 'Yardım' }) as HTMLButtonElement).disabled).toBe(false)
    })
  })

  it('Dosya Aç ile dosyalar kuyruğa eklenir; ilk ekleme current olur ama otomatik çalmaz', async () => {
    const { engine } = makeEngine()
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-ahmet', name: 'ahmet.mp3' }, { id: 'file-burak', name: 'burak.mp3' }])
    })
    render(<App engine={engine} />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))

    await waitForQueueItem('ahmet')
    await waitForQueueItem('burak')
    expect(queueItem('burak')).toBeDefined()
    expect(queueItem('ahmet').getAttribute('aria-current')).toBe('true')
    // Otomatik çalmaz: play hiç çağrılmadı, Duraklat düğmesi yok.
    expect(engine.state.status).not.toBe('playing')
    expect(screen.queryByRole('button', { name: 'Duraklat' })).toBeNull()
  })

  it('kuyruk ekleme ve silmeyen çıkarma geri bildirimini anında gösterir', async () => {
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-a', name: 'ahmet.mp3' }])
    })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('ahmet')
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('1 şarkı kuyruğa eklendi')
    })
    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Dosya Aç' }) as HTMLButtonElement).disabled).toBe(false)
    })

    fireEvent.click(screen.getByRole('button', { name: 'ahmet parçasını kuyruktan çıkar' }))
    expect(screen.queryByRole('button', { name: 'ahmet parçasını kuyruktan çıkar' })).toBeNull()
    expect(screen.getByRole('status').textContent).toContain('kuyruktan çıkarıldı')
    expect(screen.getByRole('status').textContent).toContain('ortak kitaplıkta kaldı')

    fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tüm şarkılar, 1 şarkı' }))
    expect(screen.getByText('Yalnızca ortak kitaplıkta')).toBeDefined()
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
    await waitFor(() => {
      const alert = screen.getByRole('alert')
      expect(alert.textContent).toContain('notlar.txt')
      expect(alert.textContent).toContain('yalnızca MP3')
    })
  })

  it('dialog iptali (null) no-op: kuyruk değişmez, hata üretilmez', async () => {
    const { selectFiles } = installNeko({ selectFiles: async () => null })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))

    await waitFor(() => {
      expect(selectFiles).toHaveBeenCalledTimes(1)
    })
    expect(screen.getByText('Müziklerini buraya bırak')).toBeDefined()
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
    await waitFor(() => {
      const alert = screen.getByRole('alert')
      expect(alert.textContent).toContain('Okunamayan dosyalar')
      expect(alert.textContent).toContain('bozuk.mp3')
      expect(alert.textContent).not.toContain('yalnızca MP3')
    })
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

  it('Çalma Akışı eski arama ve sıralama kontrolleri yerine manuel ok sıralaması sunar', async () => {
    const { queue } = installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-z', name: 'zeynep.mp3' }, { id: 'file-a', name: 'ahmet.mp3' }])
    })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('ahmet')
    expect(queueItem('zeynep').getAttribute('aria-current')).toBe('true')
    expect(screen.queryByLabelText('Kuyrukta ara')).toBeNull()
    expect(screen.queryByPlaceholderText('Şarkı adına göre ara…')).toBeNull()
    expect(screen.queryByLabelText('Sıralama')).toBeNull()

    await waitFor(() => {
      expect(queue.getState().currentId).not.toBeNull()
    })
    const currentId = queue.getState().currentId
    fireEvent.click(screen.getByRole('button', { name: 'zeynep parçasını aşağı taşı' }))
    await waitFor(() => {
      expect(queue.getState().items.map((item) => item.title)).toEqual(['ahmet', 'zeynep'])
    })
    const titles = [...queueList().querySelectorAll('.queue-item-title')].map((element) => element.textContent)
    expect(titles).toEqual(['ahmet', 'zeynep'])
    expect(queue.getState().currentId).toBe(currentId)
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

  it('current çıkarma engineı değiştirir, URL ve byteı korur; Tüm şarkılar yeniden çalabilir', async () => {
    const { engine } = makeEngine()
    const clearSpy = vi.spyOn(engine, 'clear')
    const { queue } = installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-a', name: 'ahmet.mp3' }, { id: 'file-b', name: 'burak.mp3' }])
    })
    render(<App engine={engine} />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('burak')
    await waitFor(() => {
      expect(queue.getState().items).toHaveLength(2)
      expect(queue.getState().currentId).not.toBeNull()
    })
    expect(queueItem('ahmet').getAttribute('aria-current')).toBe('true')
    const originalAhmet = queue.getState().items.find((item) => item.title === 'ahmet')
    const originalBytes = originalAhmet ? queue.getBytes(originalAhmet.id) : null
    expect(originalBytes).not.toBeNull()
    if (!originalAhmet || !originalBytes) {
      return
    }

    const spies = getObjectUrlSpies()
    expect(spies).not.toBeNull()
    if (!spies) {
      return
    }
    fireEvent.click(screen.getByRole('button', { name: 'ahmet parçasını kuyruktan çıkar' }))
    await waitFor(() => {
      expect(clearSpy).toHaveBeenCalled()
      expect(queueItem('burak').getAttribute('aria-current')).toBe('true')
    })
    expect(spies.revokeSpy).not.toHaveBeenCalled()

    await waitFor(() => {
      expect(queue.getState().items.find((item) => item.title === 'ahmet')?.inQueue).toBe(false)
    })
    const storedAhmet = queue.getState().items.find((item) => item.title === 'ahmet')
    expect(storedAhmet).toBeDefined()
    if (!storedAhmet) {
      return
    }
    expect(storedAhmet.id).toBe(originalAhmet.id)
    expect([...(queue.getBytes(storedAhmet.id) ?? [])]).toEqual([...originalBytes])

    fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tüm şarkılar, 2 şarkı' }))
    expect(screen.getByText('Yalnızca ortak kitaplıkta')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'ahmet parçasını şimdi çal' }))
    await waitFor(() => {
      expect(queue.getState().currentId).toBe(storedAhmet.id)
      expect(engine.state.status).toBe('playing')
    })
    expect(storedAhmet.inQueue).toBe(false)
    expect(queue.getState().items.find((item) => item.id === storedAhmet.id)?.inQueue).toBe(true)
    expect(spies.revokeSpy).not.toHaveBeenCalled()
  })

  it('non-current çıkarma oynatmayı etkilemez ve kitaplık kaydını silmez', async () => {
    const { engine } = makeEngine()
    const { queue } = installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-a', name: 'ahmet.mp3' }, { id: 'file-b', name: 'burak.mp3' }])
    })
    render(<App engine={engine} />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('burak')
    fireEvent.click(screen.getByRole('button', { name: 'Oynat' }))
    await waitFor(() => {
      expect(engine.state.status).toBe('playing')
    })

    fireEvent.click(screen.getByRole('button', { name: 'burak parçasını kuyruktan çıkar' }))
    await waitFor(() => {
      expect(within(queueList()).queryByText('burak')).toBeNull()
      expect(queue.getState().items.find((item) => item.title === 'burak')?.inQueue).toBe(false)
    })

    expect(queueItem('ahmet').getAttribute('aria-current')).toBe('true')
    expect(engine.state.status).toBe('playing')
    expect(queue.getState().items).toHaveLength(2)
    const spies = getObjectUrlSpies()
    expect(spies?.revokeSpy).not.toHaveBeenCalled()
  })

  it('unmount: engine temizliği sonrası kitaplıkta kalan tüm URL\'ler tam bir kez revoke edilir', async () => {
    const { engine } = makeEngine()
    const clearSpy = vi.spyOn(engine, 'clear')
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-a', name: 'ahmet.mp3' }, { id: 'file-b', name: 'burak.mp3' }])
    })
    const { unmount } = render(<App engine={engine} />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('burak')
    fireEvent.click(screen.getByRole('button', { name: 'burak parçasını kuyruktan çıkar' }))
    await waitFor(() => {
      expect(within(queueList()).queryByText('burak')).toBeNull()
    })

    const spies = getObjectUrlSpies()
    if (!spies) {
      throw new Error('URL spies bulunamadı')
    }
    expect(spies.revokeSpy).not.toHaveBeenCalled()

    unmount()
    await waitFor(() => {
      expect(clearSpy).toHaveBeenCalled()
    })
    expect(spies.revokeSpy).toHaveBeenCalledTimes(2)
    const lastClear = clearSpy.mock.invocationCallOrder.at(-1) ?? -1
    const lastRevoke = spies.revokeSpy.mock.invocationCallOrder.at(-1) ?? -1
    expect(lastClear).toBeLessThan(lastRevoke)
  })

  it('üç deferred işlem serileştirilir: maxActive === 1 ve sıra korunur (b rejection dosya bazlı catch içinde yakalanır)', async () => {
    installNeko()
    render(<App />)

    const queuePanel = screen.getByRole('region', { name: 'Çalma Akışı' })

    // Aktif işlem sayacı: arrayBuffer çağrıldığında işlem başlamış sayılır;
    // deferred çözülmeden önce çağrı sayısı 1'in üzerinde olamaz.
    const started: string[] = []
    const completed: string[] = []
    const deferreds = new Map<string, ReturnType<typeof createDeferred<ArrayBuffer>>>()

    const makeFile = (name: string): File => {
      const deferred = createDeferred<ArrayBuffer>()
      deferreds.set(name, deferred)
      return {
        name,
        arrayBuffer: () => {
          started.push(name)
          return deferred.promise
        }
      } as unknown as File
    }

    const fileA = makeFile('a.mp3')
    const fileB = makeFile('b.mp3')
    const fileC = makeFile('c.mp3')

    // Üç drop işlemi neredeyse eşzamanlı başlatılır.
    fireEvent.drop(queuePanel, { dataTransfer: { items: [], files: [fileA] } })
    fireEvent.drop(queuePanel, { dataTransfer: { items: [], files: [fileB] } })
    fireEvent.drop(queuePanel, { dataTransfer: { items: [], files: [fileC] } })

    // Serileştirme: yalnız ilk işlem aktif (maxActive === 1).
    await waitFor(() => {
      expect(started).toEqual(['a.mp3'])
    })

    // a tamamlanır → b başlar (sıra korunur).
    deferreds.get('a.mp3')?.resolve(new ArrayBuffer(4))
    await waitFor(() => {
      expect(started).toEqual(['a.mp3', 'b.mp3'])
    })
    completed.push('a')

    // b'nin arrayBuffer reddi processDrop'un dosya bazlı try/catch'inde
    // yakalanır; task (drop işlemi) redsetmez. Görev sırası yine de korunur.
    deferreds.get('b.mp3')?.reject(new Error('okunamadı'))
    await waitFor(() => {
      expect(started).toEqual(['a.mp3', 'b.mp3', 'c.mp3'])
    })
    deferreds.get('c.mp3')?.resolve(new ArrayBuffer(4))

    await waitForQueueItem('a')
    await waitForQueueItem('c')
    // Reddedilen dosya kuyruğa girmedi:
    expect(within(queueList()).queryByText('b')).toBeNull()

    const spies = getObjectUrlSpies()
    if (!spies) {
      throw new Error('URL spies bulunamadı')
    }
    // Ölçülen gerçek: yalnız başarılı iki ekleme URL oluşturdu ve hiçbir
    // URL revoke edilmedi (başarısız ekleme URL üretmedi). Exactly-once
    // revoke davranışı object-urls.test.ts ve unmount testlerinde ayrıca
    // doğrulanır.
    expect(spies.createSpy).toHaveBeenCalledTimes(2)
    expect(spies.revokeSpy).not.toHaveBeenCalled()
    void completed
  })

  it('task-level zincir rejection: ilk görev reddedilse de sonraki drop eklenir', async () => {
    installNeko()
    render(<App />)

    const queuePanel = screen.getByRole('region', { name: 'Çalma Akışı' })

    // İlk drop'un KENDİSİ (koleksiyon aşaması) reddeder: entry.file hata verir
    // ve collectDroppedFiles task'ı redseder. Bu, dosya bazlı catch'in
    // kapsamı DIŞINDADIR (task-level rejection).
    const brokenEntry = {
      isFile: true,
      isDirectory: false,
      name: 'bozuk-gorev.mp3',
      file: (_cb: (file: File) => void, err: (error: unknown) => void) => {
        err(new Error('koleksiyon hatası'))
      }
    }
    fireEvent.drop(queuePanel, {
      dataTransfer: { items: [{ webkitGetAsEntry: () => brokenEntry }], files: [] }
    })

    // Türkçe hata mesajı gösterilir.
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('başarısız')
    })

    // Zincir bozulmadı: hemen sonraki drop başarılı şekilde eklenir.
    const goodFile = new File([new Uint8Array([1])], 'iyi.mp3', { type: 'audio/mpeg' })
    fireEvent.drop(queuePanel, { dataTransfer: { items: [], files: [goodFile] } })
    await waitForQueueItem('iyi')
  })

  it('zincir meşgulken yapılan dropun dosyaları kaybolmaz', async () => {
    installNeko()
    render(<App />)

    const queuePanel = screen.getByRole('region', { name: 'Çalma Akışı' })
    const deferredA = createDeferred<ArrayBuffer>()
    const fileA = { name: 'yavas.mp3', arrayBuffer: () => deferredA.promise } as unknown as File
    const fileB = new File([new Uint8Array([1])], 'hizli.mp3', { type: 'audio/mpeg' })

    // İlk drop yavaş; ikinci drop zincir meşgulken gelir.
    fireEvent.drop(queuePanel, { dataTransfer: { items: [], files: [fileA] } })
    fireEvent.drop(queuePanel, { dataTransfer: { items: [], files: [fileB] } })

    deferredA.resolve(new ArrayBuffer(4))

    // Her iki dosya da kuyrukta: ikinci drop'un verisi kaybolmadı.
    await waitForQueueItem('yavas')
    await waitForQueueItem('hizli')
  })

  it('native dialog rejection: Türkçe mesaj, busy sıfırlanır, sonraki ekleme çalışır', async () => {
    const { selectFiles } = installNeko()
    let rejectOnce = true
    selectFiles.mockImplementation(async (): Promise<NekoFileSelection | null> => {
      if (rejectOnce) {
        rejectOnce = false
        throw new Error('dialog hatası')
      }
      return fakeSelection([{ id: 'file-sonra', name: 'sonra.mp3' }])
    })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('başarısız')
    })

    // busy sıfırlandı: buton tekrar etkin.
    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Dosya Aç' }) as HTMLButtonElement).disabled).toBe(false)
    })

    // Hata sonrası gelen ekleme başarılı.
    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('sonra')
  })

  it('drop koleksiyon rejection: Türkçe mesaj gösterilir, unhandled rejection yok', async () => {
    installNeko()
    render(<App />)

    const queuePanel = screen.getByRole('region', { name: 'Çalma Akışı' })
    const brokenEntry = {
      isFile: true,
      isDirectory: false,
      name: 'bozuk.mp3',
      file: (_cb: (file: File) => void, err: (error: unknown) => void) => {
        err(new Error('koleksiyon hatası'))
      }
    }
    fireEvent.drop(queuePanel, {
      dataTransfer: { items: [{ webkitGetAsEntry: () => brokenEntry }], files: [] }
    })

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('başarısız')
    })
    // Kuyruk boş kaldı:
    expect(screen.getByText('Müziklerini buraya bırak')).toBeDefined()
  })

  it('releaseSelection rejection: mesaj gösterilir, unhandled rejection yok, kuyruk korunur', async () => {
    installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-a', name: 'ahmet.mp3' }]),
      releaseSelection: async () => {
        throw new Error('release hatası')
      }
    })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('ahmet')

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('serbest bırakılamadı')
    })
    // Ekleme başarılıydı; kuyruk korundu:
    expect(queueItem('ahmet')).toBeDefined()
  })

  it('okuma hatasında bile selection release edilir (exceptional path)', async () => {
    const { releaseSelection } = installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-a', name: 'ahmet.mp3' }]),
      readFile: async () => {
        throw new Error('okuma hatası')
      }
    })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitFor(() => {
      expect(releaseSelection).toHaveBeenCalledWith('sel-1')
    })
    // Dosya okunamadı mesajı gösterilir; kuyruk boş kalır.
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Okunamayan dosyalar')
    })
  })

  it('unmount sonrası tamamlanan okuma: yeni object URL, kuyruk veya engine güncellemesi olmaz; release edilir', async () => {
    const { engine } = makeEngine()
    const deferredRead = createDeferred<Uint8Array>()
    const { releaseSelection } = installNeko({
      selectFiles: async () => fakeSelection([{ id: 'file-a', name: 'ahmet.mp3' }]),
      readFile: () => deferredRead.promise
    })
    const { unmount } = render(<App engine={engine} />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))

    const spies = getObjectUrlSpies()
    if (!spies) {
      throw new Error('URL spies bulunamadı')
    }

    // Okuma beklerken unmount edilir.
    unmount()

    const createdBefore = spies.createSpy.mock.calls.length
    deferredRead.resolve(bytesFor('ahmet'))
    await waitFor(() => {
      expect(releaseSelection).toHaveBeenCalledWith('sel-1')
    })

    // Mikrotask'ler akar:
    await Promise.resolve()
    await Promise.resolve()

    // Yeni object URL oluşturulmadı, engine yüklenmedi.
    expect(spies.createSpy.mock.calls.length).toBe(createdBefore)
    expect(engine.state.track).toBeNull()
    expect(engine.state.status).toBe('idle')
  })

  it('drop: top-level MP3 dışı dosya reddedilir, MP3 eklenir', async () => {
    installNeko()
    render(<App />)

    const queuePanel = screen.getByRole('region', { name: 'Çalma Akışı' })
    const mp3 = new File([new Uint8Array([1])], 'klasik.mp3', { type: 'audio/mpeg' })
    const txt = new File([new Uint8Array([1])], 'notlar.txt', { type: 'text/plain' })
    fireEvent.drop(queuePanel, { dataTransfer: { items: [], files: [mp3, txt] } })

    await waitForQueueItem('klasik')
    expect(within(queueList()).queryByText('notlar')).toBeNull()
    await waitFor(() => {
      const alert = screen.getByRole('alert')
      expect(alert.textContent).toContain('notlar.txt')
      expect(alert.textContent).toContain('yalnızca MP3')
    })
  })

  it('drop: birden fazla dosyada kısmi okuma hatası — başarılı dosyalar eklenir', async () => {
    installNeko()
    render(<App />)

    const queuePanel = screen.getByRole('region', { name: 'Çalma Akışı' })
    const ok = new File([new Uint8Array([1])], 'iyi.mp3', { type: 'audio/mpeg' })
    const broken = {
      name: 'bozuk2.mp3',
      arrayBuffer: () => Promise.reject(new Error('okunamadı'))
    } as unknown as File
    fireEvent.drop(queuePanel, { dataTransfer: { items: [], files: [ok, broken] } })

    await waitForQueueItem('iyi')
    expect(within(queueList()).queryByText('bozuk2')).toBeNull()
    await waitFor(() => {
      const alert = screen.getByRole('alert')
      expect(alert.textContent).toContain('Okunamayan dosyalar')
      expect(alert.textContent).toContain('bozuk2.mp3')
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

  it('favoriler Now Playing ve Listeler detayında içerik kimliğiyle kalır; kuyruktan çıkarma silmez', async () => {
    const { queue } = installNeko({
      selectFiles: async () => fakeSelection([
        { id: 'file-ahmet', name: 'ahmet.mp3' },
        { id: 'file-burak', name: 'burak.mp3' }
      ])
    })
    const first = render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('ahmet')
    await waitForQueueItem('burak')
    await waitFor(() => {
      expect(queue.getState().items).toHaveLength(2)
      expect((screen.getByRole('button', { name: 'Dosya Aç' }) as HTMLButtonElement).disabled).toBe(false)
    })

    fireEvent.click(screen.getByRole('button', { name: 'Favorilere ekle' }))
    expect(screen.getByRole('button', { name: 'Favorilerden çıkar' }).getAttribute('aria-pressed')).toBe('true')
    expect(JSON.parse(window.localStorage.getItem('nekomusic.favorites.v1') ?? '[]')).toHaveLength(1)

    fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))
    fireEvent.click(screen.getByRole('button', { name: 'Favoriler, 1 şarkı' }))
    expect(screen.getByRole('heading', { level: 3, name: 'Favoriler' })).toBeDefined()
    expect(screen.getByRole('tab', { name: 'Listeler' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.queryByRole('list', { name: 'Kuyruktaki şarkılar' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Listelere dön' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Kuyruk' }))
    expect(queueItem('ahmet')).toBeDefined()
    expect(queueItem('burak')).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: 'ahmet parçasını kuyruktan çıkar' }))
    await waitFor(() => {
      expect(within(queueList()).queryByText('ahmet')).toBeNull()
      expect(queue.getState().items.find((item) => item.title === 'ahmet')?.inQueue).toBe(false)
    })
    expect(JSON.parse(window.localStorage.getItem('nekomusic.favorites.v1') ?? '[]')).toHaveLength(1)
    first.unmount()

    render(<App />)
    await waitForQueueItem('burak')
    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Dosya Aç' }) as HTMLButtonElement).disabled).toBe(false)
    })
    expect(within(queueList()).queryByText('ahmet')).toBeNull()

    fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))
    expect(screen.getByRole('button', { name: 'Tüm şarkılar, 2 şarkı' })).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Favoriler, 1 şarkı' }))
    expect(screen.getByText('ahmet')).toBeDefined()
    expect(screen.getByText('Ortak kitaplıkta')).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: 'ahmet parçasını şimdi çal' }))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Favorilerden çıkar' })).toBeDefined()
    })
    fireEvent.click(screen.getByRole('button', { name: 'Favorilerden çıkar' }))
    expect(JSON.parse(window.localStorage.getItem('nekomusic.favorites.v1') ?? '[]')).toHaveLength(0)
    expect(screen.getByText('Bu koleksiyon henüz boş')).toBeDefined()
  })

  it('çalma listesi üyeliği kuyruktan bağımsız kalır; ekle ve tümünü çal farklı sırayı uygular', async () => {
    const { engine } = makeEngine()
    const { queue } = installNeko({
      selectFiles: async () => fakeSelection([
        { id: 'file-ahmet', name: 'ahmet.mp3' },
        { id: 'file-burak', name: 'burak.mp3' }
      ])
    })
    render(<App engine={engine} />)
    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('ahmet')
    await waitForQueueItem('burak')

    fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yeni liste' }))
    fireEvent.change(screen.getByLabelText('Çalma listesi adı'), { target: { value: '  Akşam   sürüşü  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Oluştur' }))
    const created = JSON.parse(window.localStorage.getItem('nekomusic.playlists.v1') ?? '[]') as Playlist[]
    expect(created).toHaveLength(1)
    expect(created[0]?.name).toBe('Akşam sürüşü')

    const addTrack = (title: string): void => {
      if (!screen.queryByLabelText('Ortak kitaplıktan şarkı seç')) {
        fireEvent.click(screen.getByRole('button', { name: 'Şarkı ekle' }))
      }
      const select = screen.getByLabelText('Ortak kitaplıktan şarkı seç') as HTMLSelectElement
      const option = [...select.options].find((candidate) => candidate.textContent === title)
      if (!option) {
        throw new Error(`${title} seçicide bulunamadı`)
      }
      fireEvent.change(select, { target: { value: option.value } })
      fireEvent.click(screen.getByRole('button', { name: 'Koleksiyona ekle' }))
    }
    addTrack('burak')
    addTrack('ahmet')
    const withTracks = JSON.parse(window.localStorage.getItem('nekomusic.playlists.v1') ?? '[]') as Playlist[]
    expect(withTracks[0]?.tracks.map((track) => track.title)).toEqual(['burak', 'ahmet'])
    expect(withTracks[0]?.tracks[0]?.libraryId).toMatch(/^[a-f0-9]{64}$/)

    fireEvent.click(screen.getByRole('button', { name: 'Listelere dön' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Kuyruk' }))
    fireEvent.click(screen.getByRole('button', { name: 'burak parçasını kuyruktan çıkar' }))
    await waitFor(() => {
      expect(within(queueList()).queryByText('burak')).toBeNull()
    })
    expect(JSON.parse(window.localStorage.getItem('nekomusic.playlists.v1') ?? '[]')[0].tracks).toHaveLength(2)

    fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))
    fireEvent.click(screen.getByRole('button', { name: 'Akşam sürüşü, 2 şarkı' }))
    fireEvent.click(screen.getByRole('button', { name: 'Kuyruğa ekle' }))
    await waitFor(() => {
      expect(queue.getState().items.filter((item) => item.inQueue !== false).map((item) => item.title)).toEqual(['ahmet', 'burak'])
    })
    expect(queue.getState().items.find((item) => item.title === 'ahmet')?.id).toBe(queue.getState().currentId)

    fireEvent.click(screen.getByRole('button', { name: 'Tümünü çal' }))
    await waitFor(() => {
      expect(engine.state.track?.title).toBe('burak')
      expect(engine.state.status).toBe('playing')
      expect(queue.getState().items.filter((item) => item.inQueue !== false).map((item) => item.title)).toEqual(['burak', 'ahmet'])
    })

    fireEvent.click(screen.getByRole('button', { name: 'ahmet parçasını Akşam sürüşü koleksiyonundan çıkar' }))
    const afterRemove = JSON.parse(window.localStorage.getItem('nekomusic.playlists.v1') ?? '[]') as Playlist[]
    expect(afterRemove[0]?.tracks.map((track) => track.title)).toEqual(['burak'])
    expect(queue.getState().items).toHaveLength(2)
    expect(queue.getState().items.filter((item) => item.inQueue !== false).map((item) => item.title)).toEqual(['burak', 'ahmet'])
  })

  it('çalma listesini Listeler detayında yeniden adlandırma ve onaylı silme depolamayı günceller', () => {
    installNeko()
    render(<App />)
    fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yeni liste' }))
    fireEvent.change(screen.getByLabelText('Çalma listesi adı'), { target: { value: 'Eski ad' } })
    fireEvent.click(screen.getByRole('button', { name: 'Oluştur' }))

    fireEvent.click(screen.getByRole('button', { name: 'Adı Değiştir' }))
    fireEvent.change(screen.getByLabelText('Çalma listesi adı'), { target: { value: 'Yeni ad' } })
    fireEvent.click(screen.getByRole('button', { name: 'Adı Kaydet' }))
    const renamed = JSON.parse(window.localStorage.getItem('nekomusic.playlists.v1') ?? '[]') as Playlist[]
    expect(renamed[0]?.name).toBe('Yeni ad')
    expect(screen.getByRole('heading', { level: 3, name: 'Yeni ad' })).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: 'Listeyi Sil' }))
    fireEvent.click(screen.getByRole('button', { name: 'Silmeyi Onayla' }))
    expect(JSON.parse(window.localStorage.getItem('nekomusic.playlists.v1') ?? '[]')).toEqual([])
    expect(screen.getByRole('button', { name: 'Tüm şarkılar, 0 şarkı' })).toBeDefined()
    expect(screen.queryByRole('combobox', { name: 'Çalma listesi' })).toBeNull()
  })

  it('gerçek engine olaylarından dinleme istatistiği üretir ve yeniden mount sonrası korur', async () => {
    const { engine, adapter } = makeEngine()
    installNeko({ selectFiles: async () => fakeSelection([{ id: 'file-ahmet', name: 'ahmet.mp3' }]) })
    const first = render(<App engine={engine} />)
    const readStored = (): ListeningStatistic[] => JSON.parse(
      window.localStorage.getItem('nekomusic.statistics.v1') ?? '[]'
    ) as ListeningStatistic[]

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('ahmet')
    fireEvent.click(screen.getByRole('button', { name: 'Oynat' }))
    await waitFor(() => {
      expect(readStored()[0]?.playCount).toBe(1)
    })

    for (const currentTime of [0.25, 0.5, 0.75, 1]) {
      adapter.currentTime = currentTime
      fireEvent(adapter.element, new Event('timeupdate'))
    }
    fireEvent.click(screen.getByRole('button', { name: 'Duraklat' }))
    await waitFor(() => {
      expect(readStored()[0]?.listenedMs).toBe(1000)
    })
    expect(readStored()[0]?.libraryId).toMatch(/^[a-f0-9]{64}$/)
    expect(readStored()[0]?.lastPlayedAt).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: 'Oynat' }))
    fireEvent.click(screen.getByRole('button', { name: 'Duraklat' }))
    await waitFor(() => {
      expect(readStored()[0]?.playCount).toBe(1)
    })
    first.unmount()
    engine.destroy()

    const second = makeEngine()
    const remounted = render(<App engine={second.engine} />)
    await waitForQueueItem('ahmet')
    fireEvent.click(document.querySelector('.statistics-panel summary') as HTMLElement)
    expect(screen.getByText('Toplam 1 çalma, 1 sn dinleme')).toBeDefined()
    expect(screen.getByText('1 sn dinleme')).toBeDefined()
    expect(screen.getByText('ahmet', { selector: '.statistics-item-title' })).toBeDefined()
    remounted.unmount()
    second.engine.destroy()
  })

  it('window.neko.version stage-5 olur', () => {
    installNeko()
    render(<App />)
    expect(window.neko.version).toBe('stage-5')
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
