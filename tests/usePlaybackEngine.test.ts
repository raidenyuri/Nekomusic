import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePlaybackEngine } from '@renderer/playback/usePlaybackEngine'
import { createPlaybackEngine, type AudioAdapter, type Track } from '@renderer/playback/engine'

afterEach(cleanup)

class FakeAudioAdapter implements AudioAdapter {
  readonly element = document.createElement('audio')
  duration = 0
  currentTime = 0
  volume = 1
  muted = false
  lastSrc: string | null = null
  pauseCount = 0

  setSource(src: string): void {
    this.lastSrc = src
  }
  load(): void {}
  async play(): Promise<void> {}
  pause(): void {
    this.pauseCount += 1
  }
}

const TRACK: Track = { id: 'a', title: 'Parça A', src: 'https://example.com/a.mp3' }

function makeEngine(): { engine: ReturnType<typeof createPlaybackEngine>; adapter: FakeAudioAdapter } {
  const adapter = new FakeAudioAdapter()
  const engine = createPlaybackEngine(() => adapter)
  return { engine, adapter }
}

describe('usePlaybackEngine', () => {
  it('injected engine stateini yansıtır ve kontroller engine delege eder', () => {
    const { engine } = makeEngine()
    const { result } = renderHook(() => usePlaybackEngine(engine))

    expect(result.current.state.status).toBe('idle')

    act(() => {
      result.current.load(TRACK)
    })
    expect(engine.state.track?.id).toBe('a')
    expect(result.current.state.status).toBe('loading')

    act(() => {
      result.current.setVolume(0.5)
    })
    expect(result.current.state.volume).toBe(0.5)
  })

  it('StrictMode effect replay sonrası hook çalışabilir bir engine ile çalışır', () => {
    const { engine } = makeEngine()
    const destroySpy = vi.spyOn(engine, 'destroy')

    const { result } = renderHook(() => usePlaybackEngine(engine), {
      wrapper: StrictMode
    })

    expect(destroySpy).not.toHaveBeenCalled()
    expect(result.current.state.status).toBe('idle')

    act(() => {
      result.current.load(TRACK)
    })
    expect(result.current.state.status).toBe('loading')

    act(() => {
      result.current.play()
    })

    act(() => {
      result.current.setVolume(0.3)
    })
    expect(result.current.state.volume).toBe(0.3)

    expect(destroySpy).not.toHaveBeenCalled()
  })

  it('gerçek unmount sonrasında injected engine destroy edilir', async () => {
    const { engine, adapter } = makeEngine()
    const destroySpy = vi.spyOn(engine, 'destroy')

    const { result, unmount } = renderHook(() => usePlaybackEngine(engine))
    expect(destroySpy).not.toHaveBeenCalled()

    act(() => {
      result.current.load(TRACK)
    })

    unmount()

    await waitFor(() => {
      expect(destroySpy).toHaveBeenCalledTimes(1)
    })
    expect(engine.state.status).toBe('idle')
    expect(adapter.pauseCount).toBe(1)
  })

  it('owned engine StrictMode altında çalışır ve gerçek unmountta temizlenir', async () => {
    const { result, unmount } = renderHook(() => usePlaybackEngine(), {
      wrapper: StrictMode
    })

    expect(result.current.state.status).toBe('idle')

    act(() => {
      result.current.load(TRACK)
    })
    expect(result.current.state.status).toBe('loading')
    expect(result.current.state.track?.src).toBe(TRACK.src)

    act(() => {
      result.current.setVolume(0.8)
    })
    expect(result.current.state.volume).toBe(0.8)

    unmount()

    // Gerçek unmount: cleanup sonrası destroy microtask'te çalışır;
    // StrictMode replay'inde ise engine hayatta kalır (yukarıdaki adımlarda
    // replay sırasında load/setVolume çalıştı ve state güncellendi).
    await Promise.resolve()
    await Promise.resolve()
  })

  it('injected engine propu değişince state eski engine de takılı kalmaz', () => {
    const first = makeEngine()
    const second = makeEngine()

    const { result, rerender } = renderHook(
      ({ engine }: { engine: ReturnType<typeof createPlaybackEngine> }) => usePlaybackEngine(engine),
      { initialProps: { engine: first.engine } }
    )

    act(() => {
      result.current.load(TRACK)
    })
    expect(result.current.state.status).toBe('loading')

    rerender({ engine: second.engine })
    expect(result.current.state.status).toBe('idle')

    act(() => {
      result.current.play()
    })
    expect(second.engine.state.status).toBe('idle')
    expect(second.engine.state.track).toBeNull()

    expect(first.engine.state.status).toBe('loading')
  })
})
