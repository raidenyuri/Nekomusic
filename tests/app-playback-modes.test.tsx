import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '@renderer/App'
import { createPlaybackEngine, type AudioAdapter, type PlaybackEngine } from '@renderer/playback/engine'
import type { NekoFileSelection } from '@renderer/env'
import { SETTINGS_STORAGE_KEY } from '@renderer/settings/settings'
import { createObjectUrlStub, restoreObjectUrl } from './helpers/object-url-stub'
import { createQueueApiMock } from './helpers/queue-api-mock'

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

function installNeko() {
  const selection: NekoFileSelection = {
    id: 'selection-modes',
    files: [
      { id: 'file-bir', name: 'bir.mp3' },
      { id: 'file-iki', name: 'iki.mp3' },
      { id: 'file-uc', name: 'üç.mp3' }
    ],
    rejected: []
  }
  const queue = createQueueApiMock()
  window.neko = {
    version: 'stage-5',
    files: {
      selectFiles: vi.fn(async () => selection),
      selectFolder: vi.fn(async () => null),
      readFile: vi.fn(async (_selectionId: string, fileId: string) => new TextEncoder().encode(`mp3:${fileId}`)),
      releaseSelection: vi.fn(async () => true)
    },
    queue: queue.api
  }
  return queue
}

function queueList(): HTMLElement {
  return screen.getByRole('list', { name: 'Kuyruktaki şarkılar' })
}

function queueItem(title: string): HTMLElement {
  return within(queueList()).getByText(title)
}

function visibleTitles(): string[] {
  return Array.from(queueList().querySelectorAll('.queue-item-title')).map((element) => element.textContent ?? '')
}

function storedSettings(): { shuffle?: boolean; repeat?: string } {
  return JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY) ?? '{}') as { shuffle?: boolean; repeat?: string }
}

async function renderWithTracks(): Promise<{ engine: PlaybackEngine; adapter: FakeAudioAdapter }> {
  const queue = installNeko()
  const adapter = new FakeAudioAdapter()
  const engine = createPlaybackEngine(() => adapter)
  render(<App engine={engine} />)

  await waitFor(() => expect(queue.load).toHaveBeenCalled())
  await waitFor(() => expect((screen.getByRole('button', { name: 'Dosya Aç' }) as HTMLButtonElement).disabled).toBe(false))
  fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
  await waitFor(() => expect(queueItem('bir')).toBeDefined())
  await waitFor(() => expect(queueItem('iki')).toBeDefined())
  await waitFor(() => expect(queueItem('üç')).toBeDefined())
  await waitFor(() => expect(engine.state.track?.title).toBe('bir'))
  await waitFor(() => expect(engine.state.status).toBe('ready'))
  return { engine, adapter }
}

beforeEach(() => {
  createObjectUrlStub()
})

afterEach(() => {
  cleanup()
  restoreObjectUrl()
  delete (window as { neko?: unknown }).neko
  vi.restoreAllMocks()
})

describe('App oynatma modları', () => {
  it('karışık sıra görünür kuyruğu değiştirmeden next/previous ve kalıcı ayarı yönetir', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const { engine } = await renderWithTracks()
    expect(visibleTitles()).toEqual(['bir', 'iki', 'üç'])

    const shuffle = screen.getByRole('button', { name: 'Karışık çalma' })
    fireEvent.click(shuffle)
    expect(shuffle.getAttribute('aria-pressed')).toBe('true')
    expect(storedSettings().shuffle).toBe(true)
    expect(visibleTitles()).toEqual(['bir', 'iki', 'üç'])

    fireEvent.click(screen.getByRole('button', { name: 'Sonraki şarkı' }))
    await waitFor(() => expect(engine.state.track?.title).toBe('üç'))
    expect(queueItem('üç').getAttribute('aria-current')).toBe('true')
    expect(visibleTitles()).toEqual(['bir', 'iki', 'üç'])

    fireEvent.click(screen.getByRole('button', { name: 'Önceki şarkı' }))
    await waitFor(() => expect(engine.state.track?.title).toBe('bir'))
    fireEvent.click(screen.getByRole('button', { name: 'Karışık çalma' }))
    expect(storedSettings().shuffle).toBe(false)
  })

  it('repeat all iki yönde sarar, repeat one manuel next sınırını korur ve modlar kaydedilir', async () => {
    const { engine } = await renderWithTracks()
    fireEvent.click(screen.getByRole('button', { name: 'Tekrar modu: Kapalı' }))
    expect(screen.getByRole('button', { name: 'Tekrar modu: Tümü' }).dataset.repeat).toBe('all')
    expect(storedSettings().repeat).toBe('all')

    fireEvent.click(queueItem('üç'))
    await waitFor(() => expect(engine.state.track?.title).toBe('üç'))
    fireEvent.click(screen.getByRole('button', { name: 'Sonraki şarkı' }))
    await waitFor(() => expect(engine.state.track?.title).toBe('bir'))
    fireEvent.click(screen.getByRole('button', { name: 'Önceki şarkı' }))
    await waitFor(() => expect(engine.state.track?.title).toBe('üç'))

    fireEvent.click(screen.getByRole('button', { name: 'Tekrar modu: Tümü' }))
    expect(screen.getByRole('button', { name: 'Tekrar modu: Tek' }).dataset.repeat).toBe('one')
    expect(storedSettings().repeat).toBe('one')
    expect((screen.getByRole('button', { name: 'Sonraki şarkı' }) as HTMLButtonElement).disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Tekrar modu: Tek' }))
    expect(screen.getByRole('button', { name: 'Tekrar modu: Kapalı' }).dataset.repeat).toBe('off')
    expect(storedSettings().repeat).toBe('off')
  })

  it('repeat one gerçek ended olayında aynı engine kaydını baştan ve autoplay ile çalar', async () => {
    const { engine, adapter } = await renderWithTracks()
    fireEvent.click(screen.getByRole('button', { name: 'Tekrar modu: Kapalı' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tekrar modu: Tümü' }))
    expect(storedSettings().repeat).toBe('one')

    act(() => engine.play())
    await waitFor(() => expect(engine.state.status).toBe('playing'))
    expect(adapter.playCount).toBe(1)

    act(() => {
      adapter.currentTime = adapter.duration
      adapter.element.dispatchEvent(new Event('ended'))
    })

    await waitFor(() => expect(adapter.playCount).toBe(2))
    await waitFor(() => expect(engine.state.status).toBe('playing'))
    expect(engine.state.track?.title).toBe('bir')
    expect(queueItem('bir').getAttribute('aria-current')).toBe('true')
    expect(storedSettings().repeat).toBe('one')
  })

  it('ended akışı karışık sırayı izler ve repeat all son parçadan başa sarar', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const { engine, adapter } = await renderWithTracks()
    fireEvent.click(screen.getByRole('button', { name: 'Karışık çalma' }))
    act(() => engine.play())
    await waitFor(() => expect(engine.state.status).toBe('playing'))

    act(() => {
      adapter.currentTime = adapter.duration
      adapter.element.dispatchEvent(new Event('ended'))
    })
    await waitFor(() => expect(engine.state.track?.title).toBe('üç'))
    await waitFor(() => expect(engine.state.status).toBe('playing'))
    expect(adapter.playCount).toBe(2)

    fireEvent.click(screen.getByRole('button', { name: 'Sonraki şarkı' }))
    await waitFor(() => expect(engine.state.track?.title).toBe('iki'))
    await waitFor(() => expect(engine.state.status).toBe('playing'))
    fireEvent.click(screen.getByRole('button', { name: 'Tekrar modu: Kapalı' }))

    act(() => {
      adapter.currentTime = adapter.duration
      adapter.element.dispatchEvent(new Event('ended'))
    })
    await waitFor(() => expect(engine.state.track?.title).toBe('bir'))
    await waitFor(() => expect(engine.state.status).toBe('playing'))
    expect(adapter.playCount).toBe(4)
    expect(visibleTitles()).toEqual(['bir', 'iki', 'üç'])
  })

  it('N/P kısayolları shuffle sırasını ve repeat one manuel sınırlarını kullanır', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const { engine } = await renderWithTracks()
    fireEvent.click(screen.getByRole('button', { name: 'Karışık çalma' }))

    fireEvent.keyDown(window, { key: 'n' })
    await waitFor(() => expect(engine.state.track?.title).toBe('üç'))
    await waitFor(() => expect(queueItem('üç').getAttribute('aria-current')).toBe('true'))
    fireEvent.keyDown(window, { key: 'p' })
    await waitFor(() => expect(engine.state.track?.title).toBe('bir'))
    await waitFor(() => expect(queueItem('bir').getAttribute('aria-current')).toBe('true'))

    fireEvent.click(screen.getByRole('button', { name: 'Karışık çalma' }))
    fireEvent.click(queueItem('üç'))
    await waitFor(() => expect(engine.state.track?.title).toBe('üç'))
    await waitFor(() => expect(queueItem('üç').getAttribute('aria-current')).toBe('true'))
    fireEvent.click(screen.getByRole('button', { name: 'Tekrar modu: Kapalı' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tekrar modu: Tümü' }))
    expect((screen.getByRole('button', { name: 'Sonraki şarkı' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.keyDown(window, { key: 'n' })
    expect(engine.state.track?.title).toBe('üç')

    fireEvent.click(queueItem('bir'))
    await waitFor(() => expect(engine.state.track?.title).toBe('bir'))
    await waitFor(() => expect(queueItem('bir').getAttribute('aria-current')).toBe('true'))
    expect((screen.getByRole('button', { name: 'Önceki şarkı' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.keyDown(window, { key: 'p' })
    expect(engine.state.track?.title).toBe('bir')
  })
})
