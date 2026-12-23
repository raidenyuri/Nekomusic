import { act, cleanup, renderHook } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePlaybackEngine } from '@renderer/playback/usePlaybackEngine'
import { createPlaybackEngine, type AudioAdapter, type PlaybackEngine, type Track } from '@renderer/playback/engine'

afterEach(cleanup)

class FakeAudioAdapter implements AudioAdapter {
  readonly element = document.createElement('audio')
  duration = 0
  currentTime = 0
  volume = 1
  muted = false
  lastSrc: string | null = null
  pauseCount = 0
  resetCount = 0

  setSource(src: string): void {
    this.lastSrc = src
  }
  load(): void {}
  async play(): Promise<void> {}
  pause(): void {
    this.pauseCount += 1
  }
  reset(): void {
    this.resetCount += 1
    this.lastSrc = null
  }
}

const TRACK: Track = { id: 'a', title: 'Parça A', src: 'https://example.com/a.mp3' }

function makeEngine(durationAtCreation = 0): { engine: PlaybackEngine; adapter: FakeAudioAdapter } {
  const adapter = new FakeAudioAdapter()
  adapter.duration = durationAtCreation
  const engine = createPlaybackEngine(() => adapter)
  return { engine, adapter }
}

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => {
    queueMicrotask(() => {
      queueMicrotask(resolve)
    })
  })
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

  it('injected engine caller-owned: unmountta ve prop değişiminde destroy edilmez', async () => {
    const first = makeEngine()
    const second = makeEngine()
    const firstDestroySpy = vi.spyOn(first.engine, 'destroy')

    const { result, rerender, unmount } = renderHook(
      ({ engine }: { engine: PlaybackEngine }) => usePlaybackEngine(engine),
      { initialProps: { engine: first.engine } }
    )

    act(() => {
      result.current.load(TRACK)
    })
    expect(result.current.state.status).toBe('loading')

    rerender({ engine: second.engine })
    await flushMicrotasks()
    // Prop değişimi: state yeni engine e geçer, eski engine destroy edilmez.
    expect(result.current.state.status).toBe('idle')
    expect(second.engine.state.track).toBeNull()
    expect(firstDestroySpy).not.toHaveBeenCalled()
    expect(first.engine.state.status).toBe('loading')

    unmount()
    await flushMicrotasks()
    // Gerçek unmount: injected engine yine destroy edilmez (caller-owned).
    expect(firstDestroySpy).not.toHaveBeenCalled()
    expect(first.engine.state.status).toBe('loading')
  })

  it('owned engine her setupa aittir ve gerçek unmountta destroy edilir', async () => {
    const owned: { engine: PlaybackEngine; adapter: FakeAudioAdapter }[] = []
    const factory = (): PlaybackEngine => {
      const made = makeEngine(100)
      owned.push(made)
      return made.engine
    }

    const notifications: string[] = []
    const { result, unmount } = renderHook(() =>
      usePlaybackEngine(undefined, factory)
    )

    expect(owned.length).toBe(1)
    const unsubscribe = owned[0].engine.subscribe((state) => {
      notifications.push(state.status)
    })

    act(() => {
      result.current.load(TRACK)
    })
    // Senkron metadata (duration load anında hazır) → ready.
    expect(result.current.state.status).toBe('ready')
    expect(owned[0].adapter.pauseCount).toBe(0)

    unmount()
    await flushMicrotasks()

    // Gerçek unmount: owned engine destroy edildi — state idle, aktif
    // adapter duraklatıldı ve media kaynağı bırakıldı; aboneler
    // destroy bildirimi aldı ve listenerlar temizlendi.
    expect(owned[0].engine.state.status).toBe('idle')
    expect(owned[0].engine.state.track).toBeNull()
    expect(owned[0].adapter.pauseCount).toBe(1)
    expect(owned[0].adapter.resetCount).toBe(1)
    expect(notifications).toContain('idle')

    unsubscribe()
  })

  it('StrictMode replay sonrası taze owned engine ile davranış çalışır', async () => {
    const created: { engine: PlaybackEngine; adapter: FakeAudioAdapter }[] = []
    const factory = (): PlaybackEngine => {
      const made = makeEngine(100)
      created.push(made)
      return made.engine
    }

    const { result, unmount } = renderHook(
      () => usePlaybackEngine(undefined, factory),
      { wrapper: StrictMode }
    )

    // StrictMode replay: ilk setupın engine i destroy edilir, ikinci setupın
    // taze engine i aktif kalır (synchronous destroy, erteleme yok).
    expect(created.length).toBe(2)
    expect(created[0].engine.state.status).toBe('idle')
    expect(created[0].adapter.pauseCount).toBe(0)

    await flushMicrotasks()
    expect(created.length).toBe(2)

    // Replay sonrası aktif (ikinci) engine ile davranış çalışır.
    expect(result.current.state.status).toBe('idle')
    act(() => {
      result.current.load(TRACK)
    })
    // Senkron metadata: duration load anında hazır → ready.
    expect(result.current.state.status).toBe('ready')
    expect(created[1].engine.state.track?.id).toBe('a')
    expect(created[1].adapter.lastSrc).toBe(TRACK.src)

    act(() => {
      result.current.setVolume(0.4)
    })
    expect(result.current.state.volume).toBe(0.4)

    act(() => {
      result.current.play()
    })
    expect(created[1].engine.state.status).toBe('ready')

    unmount()
    await flushMicrotasks()
    expect(created[1].engine.state.status).toBe('idle')
    expect(created[1].adapter.pauseCount).toBe(1)
  })

  it('owned → injected → owned geçişlerinde eski owned engine destroy edilir', async () => {
    const created: { engine: PlaybackEngine; adapter: FakeAudioAdapter }[] = []
    const factory = (): PlaybackEngine => {
      const made = makeEngine()
      created.push(made)
      return made.engine
    }
    const injected = makeEngine()

    const { result, rerender } = renderHook(
      ({ engine }: { engine: PlaybackEngine | undefined }) =>
        usePlaybackEngine(engine, factory),
      { initialProps: { engine: undefined as PlaybackEngine | undefined } }
    )

    expect(created.length).toBe(1)
    act(() => {
      result.current.load(TRACK)
    })
    expect(created[0].engine.state.status).toBe('loading')

    // owned → injected
    rerender({ engine: injected.engine })
    await flushMicrotasks()
    expect(created[0].engine.state.status).toBe('idle')
    expect(created[0].adapter.pauseCount).toBe(1)
    expect(result.current.state.status).toBe('idle')

    // injected → owned
    rerender({ engine: undefined })
    await flushMicrotasks()
    expect(created.length).toBe(2)
    expect(injected.engine.state.status).toBe('idle')
    expect(result.current.state.status).toBe('idle')

    act(() => {
      result.current.load(TRACK)
    })
    expect(created[1].engine.state.status).toBe('loading')
  })
})

describe('usePlaybackEngine — default owned factory (regresyon)', () => {
  it('default factory ile normal renderlar engine i sıfırlamaz', () => {
    // Gerçek kullanım: ikinci argüman verilmez (default factory).
    const { result, rerender } = renderHook(() => usePlaybackEngine())

    act(() => {
      result.current.load(TRACK)
    })
    expect(result.current.state.track?.id).toBe('a')
    expect(result.current.state.status).toBe('loading')

    // State güncellemesi (abonelik yenilemesi olmadan render):
    act(() => {
      result.current.setVolume(0.3)
    })
    expect(result.current.state.volume).toBe(0.3)
    expect(result.current.state.track?.id).toBe('a')

    // Parent rerender: aynı owned engine korunmalı, track kaybolmamalı.
    rerender()
    expect(result.current.state.track?.id).toBe('a')
    expect(result.current.state.status).toBe('loading')
    expect(result.current.state.volume).toBe(0.3)

    // Yeniden render sonrası davranış aynı engine üzerinden çalışır.
    act(() => {
      result.current.setMuted(true)
    })
    expect(result.current.state.muted).toBe(true)
    expect(result.current.state.track?.id).toBe('a')
  })

  it('default factory StrictMode altında state güncellemeleri ekstra engine üretmez', async () => {
    const { result, unmount } = renderHook(() => usePlaybackEngine(), {
      wrapper: StrictMode
    })

    expect(result.current.state.status).toBe('idle')

    act(() => {
      result.current.load(TRACK)
    })
    expect(result.current.state.track?.id).toBe('a')
    expect(result.current.state.status).toBe('loading')

    act(() => {
      result.current.setVolume(0.5)
    })
    expect(result.current.state.volume).toBe(0.5)
    // load sonrası state güncellemesi engine'i sıfırlamadı:
    expect(result.current.state.track?.id).toBe('a')

    unmount()
    await flushMicrotasks()
  })
})

describe('usePlaybackEngine: clear expose', () => {
  it('clear engine e delege edilir ve load options iletilir', () => {
    const { engine } = makeEngine(100)
    const loadSpy = vi.spyOn(engine, 'load')
    const clearSpy = vi.spyOn(engine, 'clear')

    const { result } = renderHook(() => usePlaybackEngine(engine))

    act(() => {
      result.current.load(TRACK, { autoplay: true })
    })
    expect(loadSpy).toHaveBeenCalledWith(TRACK, { autoplay: true })

    act(() => {
      result.current.clear()
    })
    expect(clearSpy).toHaveBeenCalledTimes(1)
    expect(result.current.state.status).toBe('idle')
  })
})
