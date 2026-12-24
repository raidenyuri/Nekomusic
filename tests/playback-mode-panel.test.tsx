import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import NowPlayingPanel from '@renderer/components/NowPlayingPanel'
import type { PlaybackState, Track } from '@renderer/playback/engine'

const TRACK: Track = { id: 'mode-track', title: 'Mod Testi', src: 'blob:mode-test' }
const PLAYBACK: PlaybackState = {
  status: 'ready',
  track: TRACK,
  currentTime: 0,
  duration: 100,
  volume: 1,
  muted: false,
  error: null
}

afterEach(cleanup)

describe('NowPlayingPanel oynatma modu kontrolleri', () => {
  it('track yokken callback olsa bile mod düğmeleri disabled kalır', () => {
    render(<NowPlayingPanel onToggleShuffle={vi.fn()} onCycleRepeat={vi.fn()} />)
    expect((screen.getByRole('button', { name: 'Karışık çalma' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Tekrar modu: Kapalı' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('shuffle toggle ve repeat döngüsü gerçek callback, ARIA ve görünür durum üretir', () => {
    const onToggleShuffle = vi.fn()
    const onCycleRepeat = vi.fn()
    const { rerender } = render(
      <NowPlayingPanel
        track={TRACK}
        playback={PLAYBACK}
        onToggleShuffle={onToggleShuffle}
        onCycleRepeat={onCycleRepeat}
      />
    )

    const shuffle = screen.getByRole('button', { name: 'Karışık çalma' }) as HTMLButtonElement
    expect(shuffle.disabled).toBe(false)
    expect(shuffle.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(shuffle)
    expect(onToggleShuffle).toHaveBeenCalledTimes(1)

    const off = screen.getByRole('button', { name: 'Tekrar modu: Kapalı' }) as HTMLButtonElement
    expect(off.disabled).toBe(false)
    expect(off.dataset.repeat).toBe('off')
    fireEvent.click(off)
    expect(onCycleRepeat).toHaveBeenCalledTimes(1)

    rerender(
      <NowPlayingPanel
        track={TRACK}
        playback={PLAYBACK}
        shuffle
        repeat="all"
        onToggleShuffle={onToggleShuffle}
        onCycleRepeat={onCycleRepeat}
      />
    )
    const shuffleActive = screen.getByRole('button', { name: 'Karışık çalma' })
    expect(shuffleActive.getAttribute('aria-pressed')).toBe('true')
    expect(shuffleActive.classList.contains('transport-button--mode-active')).toBe(true)
    expect(shuffleActive.textContent).toBe('')

    const repeatAll = screen.getByRole('button', { name: 'Tekrar modu: Tümü' })
    expect(repeatAll.dataset.repeat).toBe('all')
    expect(repeatAll.classList.contains('transport-button--mode-active')).toBe(true)
    expect(repeatAll.textContent).toBe('')

    rerender(
      <NowPlayingPanel
        track={TRACK}
        playback={PLAYBACK}
        repeat="one"
        onCycleRepeat={onCycleRepeat}
      />
    )
    const repeatOne = screen.getByRole('button', { name: 'Tekrar modu: Tek' })
    expect(repeatOne.dataset.repeat).toBe('one')
    expect(repeatOne.classList.contains('transport-button--mode-active')).toBe(true)
    expect(repeatOne.textContent).toBe('')
  })
})
