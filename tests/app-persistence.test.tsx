import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '@renderer/App'
import { createPlaybackEngine, type AudioAdapter, type PlaybackEngine } from '@renderer/playback/engine'
import { createTrackIdentity } from '@renderer/library/track-identity'
import { SETTINGS_STORAGE_KEY } from '@renderer/settings/settings'
import type { NekoFilesApi } from '@renderer/env'
import type { QueueStateDto } from '../src/shared/queue-persistence'
import { createObjectUrlStub, getObjectUrlSpies, restoreObjectUrl } from './helpers/object-url-stub'
import { createQueueApiMock, type QueueApiMock } from './helpers/queue-api-mock'
import { PNG_BYTES, concatBytes, makeApicBody, makeFrame, makeTag } from './helpers/id3-fixtures'

class FakeAudioAdapter implements AudioAdapter {
  readonly element = document.createElement('audio')
  duration = 100
  currentTime = 0
  volume = 1
  muted = false
  playCount = 0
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
    this.element.dispatchEvent(new Event('pause'))
  }
  reset(): void {
    this.lastSrc = null
  }
}

function makeEngine(): { engine: PlaybackEngine; adapter: FakeAudioAdapter } {
  const adapter = new FakeAudioAdapter()
  return { engine: createPlaybackEngine(() => adapter), adapter }
}

function coveredMp3(marker: number): Uint8Array {
  const tag = makeTag(4, [
    makeFrame(4, 'APIC', makeApicBody(PNG_BYTES, {
      encoding: 3,
      mimeType: 'image/png',
      description: new Uint8Array([0])
    }))
  ])
  return concatBytes(tag, new Uint8Array([0xff, 0xfb, 0x90, 0x64, marker]))
}

function installNeko(queue: QueueApiMock, files?: Partial<NekoFilesApi>): void {
  const filesApi: NekoFilesApi = {
    selectFiles: vi.fn(async () => null),
    selectFolder: vi.fn(async () => null),
    readFile: vi.fn(async () => null),
    releaseSelection: vi.fn(async () => true),
    ...files
  }
  window.neko = { version: 'stage-5', files: filesApi, queue: queue.api }
}

function queueItem(title: string): HTMLElement {
  const list = screen.getByRole('list', { name: 'Kuyruktaki şarkılar' })
  return within(list).getByText(title)
}

async function waitForQueueItem(title: string): Promise<void> {
  await waitFor(() => {
    expect(queueItem(title)).toBeDefined()
  })
}

afterEach(() => {
  cleanup()
  restoreObjectUrl()
  delete (window as { neko?: unknown }).neko
})

describe('App queue and settings persistence', () => {
  beforeEach(() => {
    createObjectUrlStub()
  })

  it('ortak kitaplık, aktif current, legacy sıralama, ses ve accent’i yeniden mount’ta geri yükler', async () => {
    const queue = createQueueApiMock()
    const alphaBytes = new TextEncoder().encode('alpha-mp3')
    const betaBytes = new TextEncoder().encode('beta-mp3')
    const libraryBytes = new TextEncoder().encode('library-mp3')
    const seed: QueueStateDto = {
      items: [
        { id: 'q-beta', title: 'Beta', libraryId: await createTrackIdentity(betaBytes), addedAt: 2 },
        { id: 'q-alpha', title: 'Alfa', libraryId: await createTrackIdentity(alphaBytes), addedAt: 1 },
        { id: 'q-library', title: 'Kitaplık', libraryId: await createTrackIdentity(libraryBytes), addedAt: 3, inQueue: false }
      ],
      currentId: 'q-beta',
      sort: 'title-desc',
      nextAddedAt: 4
    }
    await queue.api.sync(seed, [
      { id: 'q-beta', bytes: betaBytes },
      { id: 'q-alpha', bytes: alphaBytes },
      { id: 'q-library', bytes: libraryBytes }
    ])
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ volume: 0.37, muted: true }))
    installNeko(queue)

    const first = makeEngine()
    const firstView = render(<App engine={first.engine} />)
    await waitForQueueItem('Alfa')
    await waitForQueueItem('Beta')
    await waitFor(() => {
      expect(first.engine.state.track?.id).toBe('q-beta')
      expect(queue.getState().sort).toBe('added')
    })
    expect(first.engine.state.status).toBe('ready')
    expect(first.adapter.playCount).toBe(0)
    expect(queueItem('Beta').getAttribute('aria-current')).toBe('true')
    const initialTitles = [...screen.getByRole('list', { name: 'Kuyruktaki şarkılar' }).querySelectorAll('.queue-item-title')]
      .map((element) => element.textContent)
    expect(initialTitles).toEqual(['Alfa', 'Beta'])
    expect(screen.queryByLabelText('Sıralama')).toBeNull()
    expect((screen.getByLabelText('Ses düzeyi') as HTMLInputElement).value).toBe('37')
    expect(screen.getByRole('button', { name: 'Sesi aç' })).toBeDefined()
    expect((screen.getByLabelText('Renk') as HTMLSelectElement).value).toBe('purple')

    fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tüm şarkılar, 3 şarkı' }))
    const library = screen.getByRole('list', { name: 'Tüm şarkılar şarkıları' })
    expect(within(library).getAllByRole('listitem')).toHaveLength(3)
    expect(within(library).getByText('Yalnızca ortak kitaplıkta')).toBeDefined()
    expect(within(library).getByText('Kitaplık')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Listelere dön' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Kuyruk' }))

    fireEvent.change(screen.getByLabelText('Renk'), { target: { value: 'blue' } })
    fireEvent.change(screen.getByLabelText('Ses düzeyi'), { target: { value: '62' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sesi aç' }))
    fireEvent.click(queueItem('Alfa'))
    await waitFor(() => {
      expect(queue.getState().currentId).toBe('q-alpha')
      expect(queue.getState().sort).toBe('added')
    })
    expect(JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY) ?? '{}')).toEqual({
      volume: 0.62,
      muted: false,
      accent: 'blue',
      shuffle: false,
      repeat: 'off',
      density: 'comfortable',
      layout: 'fluid',
      motion: 'system'
    })
    firstView.unmount()
    first.engine.destroy()

    const second = makeEngine()
    const secondView = render(<App engine={second.engine} />)
    await waitForQueueItem('Alfa')
    await waitForQueueItem('Beta')
    await waitFor(() => {
      expect(second.engine.state.track?.id).toBe('q-alpha')
    })
    expect(within(screen.getByRole('list', { name: 'Kuyruktaki şarkılar' })).queryByText('Kitaplık')).toBeNull()
    expect(screen.queryByLabelText('Sıralama')).toBeNull()
    expect((screen.getByLabelText('Ses düzeyi') as HTMLInputElement).value).toBe('62')
    expect(screen.getByRole('button', { name: 'Sessize al' })).toBeDefined()
    expect((screen.getByLabelText('Renk') as HTMLSelectElement).value).toBe('blue')
    expect(document.documentElement.dataset.accent).toBe('blue')
    expect(queueItem('Alfa').getAttribute('aria-current')).toBe('true')
    expect(second.adapter.playCount).toBe(0)
    fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))
    expect(screen.getByRole('button', { name: 'Tüm şarkılar, 3 şarkı' })).toBeDefined()
    secondView.unmount()
    second.engine.destroy()
  })

  it('hash uyuşmayan önbellek kaydını çalmaz, atar ve Türkçe uyarı verir', async () => {
    const queue = createQueueApiMock()
    const bytes = new TextEncoder().encode('actual-content')
    const seed: QueueStateDto = {
      items: [{ id: 'q-bad', title: 'Bozuk', libraryId: '0'.repeat(64), addedAt: 1 }],
      currentId: 'q-bad',
      sort: 'added',
      nextAddedAt: 2
    }
    await queue.api.sync(seed, [{ id: 'q-bad', bytes }])
    installNeko(queue)
    const { engine } = makeEngine()
    render(<App engine={engine} />)

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('içerik doğrulaması')
    })
    await waitFor(() => {
      expect(queue.getState().items).toEqual([])
    })
    expect(screen.getByText('Müziklerini buraya bırak')).toBeDefined()
    expect(engine.state.track).toBeNull()
  })

  it('kalıcı yazma başarısızsa oturum içi şarkıyı korur ve sınırı açıkça bildirir', async () => {
    const queue = createQueueApiMock()
    const bytes = new TextEncoder().encode('new-mp3')
    installNeko(queue, {
      selectFiles: vi.fn(async () => ({
        id: 'selection-1',
        files: [{ id: 'file-1', name: 'yeni.mp3' }],
        rejected: []
      })),
      readFile: vi.fn(async () => bytes)
    })
    render(<App />)
    await waitFor(() => {
      expect(queue.load).toHaveBeenCalledTimes(1)
      expect((screen.getByRole('button', { name: 'Dosya Aç' }) as HTMLButtonElement).disabled).toBe(false)
    })
    queue.sync.mockResolvedValueOnce(false)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitForQueueItem('yeni')
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('kalıcı olarak kaydedilemedi')
    })
    expect(queueItem('yeni')).toBeDefined()
    expect(queue.getState().items).toEqual([])
  })

  it('kapaklar runtime blob ile gösterilir, sync DTO temiz kalır ve restartta yeniden oluşur', async () => {
    const queue = createQueueApiMock()
    const covered = coveredMp3(1)
    const plain = new TextEncoder().encode('plain-mp3')
    const seed: QueueStateDto = {
      items: [
        { id: 'q-cover', title: 'Kapaklı', libraryId: await createTrackIdentity(covered), addedAt: 1 },
        { id: 'q-plain', title: 'Düz', libraryId: await createTrackIdentity(plain), addedAt: 2 }
      ],
      currentId: 'q-cover',
      sort: 'added',
      nextAddedAt: 3
    }
    await queue.api.sync(seed, [
      { id: 'q-cover', bytes: covered },
      { id: 'q-plain', bytes: plain }
    ])
    installNeko(queue)

    const first = makeEngine()
    const firstView = render(<App engine={first.engine} />)
    await waitForQueueItem('Kapaklı')
    await waitFor(() => {
      expect(document.querySelector('.player-cover .track-cover-image')?.getAttribute('src')).toBe('blob:app-test-2')
    })
    expect(first.engine.state.track?.coverUrl).toBe('blob:app-test-2')
    expect(document.querySelectorAll('.queue-item .track-cover-image')).toHaveLength(1)

    const syncCalls = queue.sync.mock.calls.length
    fireEvent.click(queueItem('Düz'))
    await waitFor(() => {
      expect(queue.sync.mock.calls.length).toBeGreaterThan(syncCalls)
    })
    await waitFor(() => {
      expect(document.querySelector('.player-cover .track-cover-image')).toBeNull()
    })
    const rawSyncedState = queue.sync.mock.calls[queue.sync.mock.calls.length - 1]?.[0]
    const serializedSync = JSON.stringify(rawSyncedState) ?? ''
    expect(serializedSync).not.toContain('coverUrl')
    expect(serializedSync).not.toContain('blob:')

    fireEvent.click(queueItem('Kapaklı'))
    await waitFor(() => {
      expect(document.querySelector('.player-cover .track-cover-image')?.getAttribute('src')).toBe('blob:app-test-2')
      expect(queue.getState().currentId).toBe('q-cover')
    })
    firstView.unmount()
    first.engine.destroy()
    const spies = getObjectUrlSpies()
    // Kapaklı ses + kapak ve düz ses: üç URL, cleanup katmanlarına rağmen birer kez.
    expect(spies?.revokeSpy).toHaveBeenCalledTimes(3)

    const second = makeEngine()
    const secondView = render(<App engine={second.engine} />)
    await waitForQueueItem('Kapaklı')
    await waitFor(() => {
      expect(document.querySelector('.player-cover .track-cover-image')?.getAttribute('src')).toBe('blob:app-test-5')
    })
    expect(second.engine.state.track?.coverUrl).toBe('blob:app-test-5')
    expect(JSON.stringify(queue.getState())).not.toContain('coverUrl')

    fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tüm şarkılar, 2 şarkı' }))
    const collection = screen.getByRole('list', { name: 'Tüm şarkılar şarkıları' })
    const collectionImages = collection.querySelectorAll('.track-cover-image')
    expect(collectionImages).toHaveLength(1)
    expect(collectionImages[0]?.getAttribute('src')).toBe('blob:app-test-5')

    secondView.unmount()
    second.engine.destroy()
    expect(spies?.revokeSpy).toHaveBeenCalledTimes(6)
  })
})
