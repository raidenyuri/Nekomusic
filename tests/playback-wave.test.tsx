import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import NowPlayingPanel from '@renderer/components/NowPlayingPanel'
import type { PlaybackState, PlaybackStatus, Track } from '@renderer/playback/engine'

const TRACK: Track = { id: 'wave-track', title: 'Dalga Testi', src: 'blob:wave-test' }

function makeState(status: PlaybackStatus): PlaybackState {
  return {
    status,
    track: TRACK,
    currentTime: 0,
    duration: 100,
    volume: 1,
    muted: false,
    error: status === 'error' ? 'Test hatası' : null
  }
}

function wave(container: HTMLElement): HTMLElement | null {
  return container.querySelector<HTMLElement>('.playback-wave')
}

function cover(container: HTMLElement): HTMLElement | null {
  return container.querySelector<HTMLElement>('.cover-placeholder')
}

afterEach(cleanup)

describe('PlaybackWave durum eşlemesi', () => {
  it('track yokken göstergesi render etmez', () => {
    const { container } = render(<NowPlayingPanel />)
    expect(wave(container)).toBeNull()
  })

  it('playing dışındaki her durumda beş çubuk pasif kalır', () => {
    const { container, rerender } = render(
      <NowPlayingPanel track={TRACK} playback={makeState('idle')} />
    )

    for (const status of ['idle', 'loading', 'ready', 'paused', 'ended', 'error'] as const) {
      rerender(<NowPlayingPanel track={TRACK} playback={makeState(status)} />)
      const element = wave(container)
      expect(element?.getAttribute('data-playing')).toBe('false')
      expect(element?.getAttribute('aria-hidden')).toBe('true')
      expect(element?.classList.contains('playback-wave--active')).toBe(false)
      expect(element?.querySelectorAll('.playback-wave-bar')).toHaveLength(5)
      expect(cover(container)?.getAttribute('data-playing')).toBe('false')
      expect(cover(container)?.classList.contains('cover-placeholder--playing')).toBe(false)
    }
  })

  it('yalnız gerçek playing durumu aktif sınıfı ve data durumunu açar', () => {
    const { container, rerender } = render(
      <NowPlayingPanel track={TRACK} playback={makeState('playing')} />
    )
    expect(wave(container)?.getAttribute('data-playing')).toBe('true')
    expect(wave(container)?.classList.contains('playback-wave--active')).toBe(true)
    expect(cover(container)?.getAttribute('data-playing')).toBe('true')
    expect(cover(container)?.classList.contains('cover-placeholder--playing')).toBe(true)

    rerender(<NowPlayingPanel track={TRACK} playback={makeState('paused')} />)
    expect(wave(container)?.getAttribute('data-playing')).toBe('false')
    expect(wave(container)?.classList.contains('playback-wave--active')).toBe(false)
    expect(cover(container)?.getAttribute('data-playing')).toBe('false')
    expect(cover(container)?.classList.contains('cover-placeholder--playing')).toBe(false)
  })
})
