import { act, cleanup, renderHook } from '@testing-library/react'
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
  pauseCount = 0

  load(): void {}
  async play(): Promise<void> {}
  pause(): void {
    this.pauseCount += 1
  }
}

const TRACK: Track = { id: 'a', title: 'Parça A', src: 'https://example.com/a.mp3' }

describe('usePlaybackEngine', () => {
  it('injected engine stateini yansıtır ve kontroller engine delege eder', () => {
    const adapter = new FakeAudioAdapter()
    const engine = createPlaybackEngine(adapter)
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

  it('unmount sırasında engine destroy edilir', () => {
    const adapter = new FakeAudioAdapter()
    const engine = createPlaybackEngine(adapter)
    const spy = vi.spyOn(engine, 'destroy')

    const { unmount } = renderHook(() => usePlaybackEngine(engine))
    expect(spy).not.toHaveBeenCalled()

    unmount()

    expect(spy).toHaveBeenCalledTimes(1)
    expect(engine.state.status).toBe('idle')
    expect(adapter.pauseCount).toBe(1)
  })
})
