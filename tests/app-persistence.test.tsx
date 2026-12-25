import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '@renderer/App'
import { createPlaybackEngine, type AudioAdapter, type PlaybackEngine } from '@renderer/playback/engine'
import { createTrackIdentity } from '@renderer/library/track-identity'
import { SETTINGS_STORAGE_KEY } from '@renderer/settings/settings'
import type { NekoFilesApi } from '@renderer/env'
import type { QueueStateDto } from '../src/shared/queue-persistence'
import { createObjectUrlStub, restoreObjectUrl } from './helpers/object-url-stub'
import { createQueueApiMock, type QueueApiMock } from './helpers/queue-api-mock'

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

  it('ortak kitaplık, aktif current, legacy sıralama, ses ve temayı yeniden mount’ta geri yükler', async () => {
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
    expect((screen.getByLabelText('Tema') as HTMLSelectElement).value).toBe('dark')

    fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tüm şarkılar, 3 şarkı' }))
    const library = screen.getByRole('list', { name: 'Tüm şarkılar şarkıları' })
    expect(within(library).getAllByRole('listitem')).toHaveLength(3)
    expect(within(library).getByText('Yalnızca ortak kitaplıkta')).toBeDefined()
    expect(within(library).getByText('Kitaplık')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Listelere dön' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Kuyruk' }))

    fireEvent.change(screen.getByLabelText('Tema'), { target: { value: 'midnight' } })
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
      theme: 'midnight',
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
    expect((screen.getByLabelText('Tema') as HTMLSelectElement).value).toBe('midnight')
    expect(document.documentElement.dataset.theme).toBe('midnight')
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
})
