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
    expect(screen.getByRole('button', { name: 'Karışık çalma' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Tekrar modu: Tümü' }).dataset.repeat).toBe('all')
    expect(screen.getByText('Tümü')).toBeDefined()

    rerender(
      <NowPlayingPanel
        track={TRACK}
        playback={PLAYBACK}
        repeat="one"
        onCycleRepeat={onCycleRepeat}
      />
    )
    expect(screen.getByRole('button', { name: 'Tekrar modu: Tek' }).dataset.repeat).toBe('one')
    expect(screen.getByText('Tek')).toBeDefined()
  })
})
