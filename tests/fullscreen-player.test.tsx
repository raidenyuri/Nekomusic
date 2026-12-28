import { useState, type JSX } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import NowPlayingPanel from '@renderer/components/NowPlayingPanel'
import type { PlaybackState, Track } from '@renderer/playback/engine'

afterEach(cleanup)

const TRACK: Track = {
  id: 'fullscreen-track',
  title: 'Tam Ekran Parçası',
  src: 'blob:audio-fullscreen',
  coverUrl: 'blob:cover-fullscreen'
}

function makeState(): PlaybackState {
  return {
    status: 'ready',
    track: TRACK,
    currentTime: 30,
    duration: 120,
    volume: 0.7,
    muted: false,
    error: null
  }
}

function StatefulPlayer(): JSX.Element {
  const [expanded, setExpanded] = useState(false)
  return (
    <NowPlayingPanel
      track={TRACK}
      playback={makeState()}
      onTogglePlay={() => {}}
      onSeek={() => {}}
      onVolumeChange={() => {}}
      onMuteToggle={() => {}}
      onToggleFavorite={() => {}}
      expanded={expanded}
      onExpandedChange={setExpanded}
    />
  )
}

describe('Tam ekran Şimdi Çalınıyor player', () => {
  it('yüzey ve düğme açar; playback kontrolleri toggle callback ini tetiklemez', () => {
    const onExpandedChange = vi.fn()
    const onTogglePlay = vi.fn()
    const onToggleFavorite = vi.fn()
    const onMuteToggle = vi.fn()
    const { container } = render(
      <NowPlayingPanel
        track={TRACK}
        playback={makeState()}
        onTogglePlay={onTogglePlay}
        onSeek={() => {}}
        onVolumeChange={() => {}}
        onMuteToggle={onMuteToggle}
        onToggleFavorite={onToggleFavorite}
        onExpandedChange={onExpandedChange}
      />
    )

    fireEvent.click(container.querySelector('.track-meta')!)
    expect(onExpandedChange).toHaveBeenCalledTimes(1)
    expect(onExpandedChange).toHaveBeenCalledWith(true)
    onExpandedChange.mockClear()

    fireEvent.click(screen.getByRole('button', { name: 'Oynat' }))
    expect(onTogglePlay).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Favorilere ekle' }))
    expect(onToggleFavorite).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Sessize al' }))
    expect(onMuteToggle).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByLabelText('Şarkı ilerlemesi'))
    fireEvent.click(screen.getByLabelText('Ses düzeyi'))
    fireEvent.click(container.querySelector('.transport-row')!)
    fireEvent.click(container.querySelector('.progress-times')!)
    fireEvent.click(container.querySelector('.volume-value')!)
    fireEvent.click(container.querySelector('.statistics-summary')!)
    expect(onExpandedChange).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Tam ekran oynatıcıyı aç' }))
    expect(onExpandedChange).toHaveBeenCalledTimes(1)
    expect(onExpandedChange).toHaveBeenCalledWith(true)
  })

  it('ikinci tık, Escape ve Kapat daraltır; büyük kapak ve odak dönüşü korunur', () => {
    const { container } = render(<StatefulPlayer />)
    const surface = container.querySelector('.track-meta')!
    const openButton = screen.getByRole('button', { name: 'Tam ekran oynatıcıyı aç' })

    fireEvent.click(surface)
    const dialog = screen.getByRole('dialog', { name: 'Şimdi Çalınan' })
    expect(dialog.classList.contains('player-bar--fullscreen')).toBe(true)
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.querySelector('.track-cover-image')?.getAttribute('src')).toBe('blob:cover-fullscreen')
    const closeButton = screen.getByRole('button', { name: 'Tam ekran oynatıcıyı kapat' })
    expect(document.activeElement).toBe(closeButton)

    fireEvent.click(surface)
    expect(screen.getByRole('region', { name: 'Şimdi Çalınan' })).toBe(dialog)
    expect(screen.getByRole('button', { name: 'Tam ekran oynatıcıyı aç' })).toBe(closeButton)
    expect(document.activeElement).toBe(closeButton)

    fireEvent.click(closeButton)
    expect(screen.getByRole('dialog', { name: 'Şimdi Çalınan' })).toBeDefined()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.getByRole('region', { name: 'Şimdi Çalınan' })).toBe(dialog)
    expect(document.activeElement).toBe(closeButton)

    fireEvent.click(closeButton)
    expect(screen.getByRole('dialog', { name: 'Şimdi Çalınan' })).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Tam ekran oynatıcıyı kapat' }))
    expect(screen.getByRole('region', { name: 'Şimdi Çalınan' })).toBe(dialog)
    expect(document.activeElement).toBe(closeButton)
    expect(openButton.isConnected).toBe(true)
  })

  it('odak dialog dışından içeri alınır ve track yokken genişletme kapalıdır', () => {
    const onExpandedChange = vi.fn()
    const { container, unmount } = render(
      <NowPlayingPanel
        track={TRACK}
        playback={makeState()}
        onTogglePlay={() => {}}
        expanded
        onExpandedChange={onExpandedChange}
      />
    )
    const closeButton = screen.getByRole('button', { name: 'Tam ekran oynatıcıyı kapat' })
    expect(document.activeElement).toBe(closeButton)

    const outside = document.createElement('button')
    document.body.appendChild(outside)
    outside.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(closeButton)
    outside.remove()
    unmount()

    const empty = render(<NowPlayingPanel onExpandedChange={onExpandedChange} />)
    const disabled = screen.getByRole('button', { name: 'Tam ekran oynatıcıyı aç' }) as HTMLButtonElement
    expect(disabled.disabled).toBe(true)
    fireEvent.click(empty.container.querySelector('.player-track')!)
    expect(onExpandedChange).not.toHaveBeenCalled()
  })
})
