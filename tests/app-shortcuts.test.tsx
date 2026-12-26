import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '@renderer/App'
import { createPlaybackEngine, type AudioAdapter, type PlaybackEngine } from '@renderer/playback/engine'
import type { NekoFileSelection } from '@renderer/env'
import { FAVORITES_STORAGE_KEY } from '@renderer/favorites/favorites'
import { SETTINGS_STORAGE_KEY } from '@renderer/settings/settings'
import { createObjectUrlStub, restoreObjectUrl } from './helpers/object-url-stub'
import { createQueueApiMock } from './helpers/queue-api-mock'

class FakeAudioAdapter implements AudioAdapter {
  readonly element = document.createElement('audio')
  duration = 100
  currentTime = 0
  volume = 1
  muted = false
  lastSrc: string | null = null

  setSource(src: string): void {
    this.lastSrc = src
  }
  load(): void {}
  async play(): Promise<void> {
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
  const selectFiles = vi.fn(async (): Promise<NekoFileSelection | null> => ({
    id: 'selection-1',
    files: [
      { id: 'file-bir', name: 'bir.mp3' },
      { id: 'file-iki', name: 'iki.mp3' }
    ],
    rejected: []
  }))
  const selectFolder = vi.fn(async (): Promise<NekoFileSelection | null> => null)
  const readFile = vi.fn(async (_selectionId: string, fileId: string): Promise<Uint8Array> => {
    return new TextEncoder().encode(`mp3:${fileId}`)
  })
  const releaseSelection = vi.fn(async (): Promise<boolean> => true)
  const queue = createQueueApiMock()
  window.neko = {
    version: 'stage-5',
    files: { selectFiles, selectFolder, readFile, releaseSelection },
    queue: queue.api
  }
  return { selectFiles, queue }
}

function queueItem(title: string): HTMLElement {
  return within(screen.getByRole('list', { name: 'Kuyruktaki şarkılar' })).getByText(title)
}

async function renderWithTracks(): Promise<{
  engine: PlaybackEngine
  adapter: FakeAudioAdapter
  selectFiles: ReturnType<typeof vi.fn>
}> {
  const mocks = installNeko()
  const adapter = new FakeAudioAdapter()
  const engine = createPlaybackEngine(() => adapter)
  render(<App engine={engine} />)

  await waitFor(() => expect(mocks.queue.load).toHaveBeenCalled())
  await waitFor(() => {
    expect((screen.getByRole('button', { name: 'Dosya Aç' }) as HTMLButtonElement).disabled).toBe(false)
  })
  fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
  await waitFor(() => expect(queueItem('bir')).toBeDefined())
  await waitFor(() => expect(queueItem('iki')).toBeDefined())
  await waitFor(() => expect(engine.state.track?.title).toBe('bir'))
  await waitFor(() => expect(engine.state.status).toBe('ready'))
  return { engine, adapter, selectFiles: mocks.selectFiles }
}

function storedSettings(): { volume: number; muted: boolean; accent: string } {
  return JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY) ?? '{}') as { volume: number; muted: boolean; accent: string }
}

function storedFavoriteCount(): number {
  const value = JSON.parse(window.localStorage.getItem(FAVORITES_STORAGE_KEY) ?? '[]') as unknown
  return Array.isArray(value) ? value.length : -1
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

describe('App klavye kısayolları', () => {
  it('Space, seek ve repeat kurallarını gerçek App handlerlarına bağlar', async () => {
    const { engine } = await renderWithTracks()
    act(() => engine.seek(10))

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(engine.state.currentTime).toBe(15)
    expect((screen.getByLabelText('Şarkı ilerlemesi') as HTMLInputElement).value).toBe('15')
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(engine.state.currentTime).toBe(10)

    const wave = document.querySelector('.playback-wave')
    expect(wave?.getAttribute('data-playing')).toBe('false')

    fireEvent.keyDown(window, { key: ' ' })
    expect(engine.state.status).toBe('playing')
    expect(screen.getByRole('button', { name: 'Duraklat' })).toBeDefined()
    expect(wave?.getAttribute('data-playing')).toBe('true')
    fireEvent.keyDown(window, { key: ' ', repeat: true })
    expect(engine.state.status).toBe('playing')
    expect(wave?.getAttribute('data-playing')).toBe('true')
    fireEvent.keyDown(window, { key: ' ' })
    expect(engine.state.status).toBe('paused')
    expect(screen.getByRole('button', { name: 'Oynat' })).toBeDefined()
    expect(wave?.getAttribute('data-playing')).toBe('false')
  })

  it('ses, sessize alma, favori ve parça geçişlerini kalıcı durumla birlikte uygular', async () => {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ volume: 0.5, muted: false, accent: 'purple' }))
    const { engine } = await renderWithTracks()

    fireEvent.keyDown(window, { key: 'ArrowUp' })
    expect(engine.state.volume).toBe(0.55)
    expect(storedSettings().volume).toBe(0.55)
    expect((screen.getByLabelText('Ses düzeyi') as HTMLInputElement).value).toBe('55')
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(engine.state.volume).toBe(0.5)

    fireEvent.keyDown(window, { key: 'm' })
    expect(engine.state.muted).toBe(true)
    expect(storedSettings().muted).toBe(true)
    expect(screen.getByRole('button', { name: 'Sesi aç' })).toBeDefined()
    fireEvent.keyDown(window, { key: 'm' })
    expect(engine.state.muted).toBe(false)

    fireEvent.keyDown(window, { key: 'f' })
    expect(screen.getByRole('button', { name: 'Favorilerden çıkar' }).getAttribute('aria-pressed')).toBe('true')
    expect(storedFavoriteCount()).toBe(1)
    fireEvent.keyDown(window, { key: 'f' })
    expect(storedFavoriteCount()).toBe(0)

    fireEvent.keyDown(window, { key: 'n' })
    await waitFor(() => expect(engine.state.track?.title).toBe('iki'))
    expect(queueItem('iki').getAttribute('aria-current')).toBe('true')
    fireEvent.keyDown(window, { key: 'n' })
    expect(engine.state.track?.title).toBe('iki')

    fireEvent.keyDown(window, { key: 'p' })
    await waitFor(() => expect(engine.state.track?.title).toBe('bir'))
    fireEvent.keyDown(window, { key: 'p' })
    expect(engine.state.track?.title).toBe('bir')
  })

  it('yazı alanlarını, değiştirici tuşları ve düğmenin doğal Space davranışını korur', async () => {
    const { engine } = await renderWithTracks()
    fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yeni liste' }))
    const input = screen.getByLabelText('Çalma listesi adı')

    expect(fireEvent.keyDown(input, { key: 'm' })).toBe(true)
    expect(engine.state.muted).toBe(false)
    expect(fireEvent.keyDown(window, { key: 'm', ctrlKey: true })).toBe(true)
    expect(engine.state.muted).toBe(false)

    const play = screen.getByRole('button', { name: 'Oynat' })
    expect(fireEvent.keyDown(play, { key: ' ' })).toBe(true)
    expect(engine.state.status).toBe('ready')
  })

  it('dialog açıkken kısayolları yoksayar', async () => {
    const { engine, selectFiles } = await renderWithTracks()
    let resolveDialog!: (selection: NekoFileSelection | null) => void
    selectFiles.mockImplementation(() => new Promise<NekoFileSelection | null>((resolve) => {
      resolveDialog = resolve
    }))

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Dosya Aç' }) as HTMLButtonElement).disabled).toBe(true)
    })
    fireEvent.keyDown(window, { key: 'm' })
    expect(engine.state.muted).toBe(false)

    resolveDialog(null)
    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Dosya Aç' }) as HTMLButtonElement).disabled).toBe(false)
    })
  })

  it('playback state güncellemelerinde keydown dinleyicisini yeniden bağlamaz', async () => {
    const addSpy = vi.spyOn(window, 'addEventListener')
    const removeSpy = vi.spyOn(window, 'removeEventListener')
    const { engine } = await renderWithTracks()
    addSpy.mockClear()
    removeSpy.mockClear()

    act(() => engine.seek(20))
    expect(addSpy.mock.calls.filter(([type]) => type === 'keydown')).toHaveLength(0)
    expect(removeSpy.mock.calls.filter(([type]) => type === 'keydown')).toHaveLength(0)
  })
})
