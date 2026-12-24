import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import NowPlayingPanel from '@renderer/components/NowPlayingPanel'
import type { PlaybackState, Track } from '@renderer/playback/engine'

afterEach(cleanup)

const TRACK: Track = { id: 'a', title: 'Test Parçası', src: 'https://example.com/a.mp3' }

function makeState(patch: Partial<PlaybackState>): PlaybackState {
  return {
    status: 'ready',
    track: TRACK,
    currentTime: 30,
    duration: 120,
    volume: 0.7,
    muted: false,
    error: null,
    ...patch
  }
}

describe('NowPlayingPanel (controlled)', () => {
  it('track yoksa dürüst boş durum gösterir ve kontroller disabled kalır', () => {
    const { container } = render(<NowPlayingPanel />)

    expect(container.querySelectorAll('.cover-placeholder > .pixel-decor')).toHaveLength(2)
    expect(screen.getByText('Çalan şarkı yok')).toBeDefined()
    expect(screen.getByText(/Dosya aç, klasör seç veya MP3 dosyalarını/)).toBeDefined()
    expect((screen.getByRole('button', { name: 'Oynat' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByLabelText('Şarkı ilerlemesi') as HTMLInputElement).disabled).toBe(true)
    expect((screen.getByLabelText('Ses düzeyi') as HTMLInputElement).disabled).toBe(true)
    expect(screen.queryByText('Test Parçası')).toBeNull()
  })

  it('track ve playback verildiğinde başlık, süre ve değerler yansır', () => {
    render(
      <NowPlayingPanel
        track={TRACK}
        playback={makeState({})}
        onTogglePlay={() => {}}
        onSeek={() => {}}
        onVolumeChange={() => {}}
        onMuteToggle={() => {}}
      />
    )

    expect(screen.getByRole('heading', { level: 3, name: 'Test Parçası' })).toBeDefined()
    expect(screen.getByText('0:30')).toBeDefined()
    expect(screen.getByText('2:00')).toBeDefined()
    expect(screen.getByText('Hazır')).toBeDefined()
    expect((screen.getByRole('button', { name: 'Oynat' }) as HTMLButtonElement).disabled).toBe(false)
    expect((screen.getByLabelText('Şarkı ilerlemesi') as HTMLInputElement).disabled).toBe(false)
    expect((screen.getByLabelText('Ses düzeyi') as HTMLInputElement).value).toBe('70')
  })

  it('minimal kontroller DOM sırasını, erişilebilir adları ve ses değerini korur', () => {
    const { container } = render(
      <NowPlayingPanel
        track={TRACK}
        playback={makeState({})}
        onTogglePlay={() => {}}
        onSeek={() => {}}
        onVolumeChange={() => {}}
        onMuteToggle={() => {}}
        shuffle
        onToggleShuffle={() => {}}
        repeat="one"
        onCycleRepeat={() => {}}
      />
    )

    const seek = screen.getByLabelText('Şarkı ilerlemesi')
    const times = container.querySelector('.progress-times')
    expect(times).not.toBeNull()
    expect(times?.previousElementSibling).toBe(seek)
    expect(container.querySelector('.progress-row')?.lastElementChild).toBe(times)

    const shuffleButton = screen.getByRole('button', { name: 'Karışık çalma' })
    const repeatButton = screen.getByRole('button', { name: 'Tekrar modu: Tek' })
    expect(shuffleButton.textContent).toBe('')
    expect(repeatButton.textContent).toBe('')
    expect(shuffleButton.getAttribute('aria-pressed')).toBe('true')
    expect(repeatButton.getAttribute('data-repeat')).toBe('one')

    const volumeLabel = container.querySelector('label[for="volume"]')
    expect(volumeLabel?.className).toBe('sr-only')
    expect(screen.getByLabelText('Ses düzeyi')).toBe(container.querySelector('#volume'))
    expect(screen.getByText('70%')).toBeDefined()
  })

  it('playing durumunda oynat düğmesi duraklat olarak değişir ve toggle callback çalışır', () => {
    const onTogglePlay = vi.fn()
    render(
      <NowPlayingPanel
        track={TRACK}
        playback={makeState({ status: 'playing' })}
        onTogglePlay={onTogglePlay}
      />
    )

    const button = screen.getByRole('button', { name: 'Duraklat' }) as HTMLButtonElement
    expect(button.disabled).toBe(false)

    fireEvent.click(button)
    expect(onTogglePlay).toHaveBeenCalledTimes(1)
  })

  it('duration yoksa seek kontrolü disabled kalır', () => {
    render(
      <NowPlayingPanel
        track={TRACK}
        playback={makeState({ status: 'loading', duration: 0, currentTime: 0 })}
        onTogglePlay={() => {}}
        onSeek={() => {}}
        onVolumeChange={() => {}}
      />
    )

    expect((screen.getByLabelText('Şarkı ilerlemesi') as HTMLInputElement).disabled).toBe(true)
  })

  it('callback verilmediğinde track olsa bile oynat kontrolü disabled kalır', () => {
    render(<NowPlayingPanel track={TRACK} playback={makeState({})} />)

    expect((screen.getByRole('button', { name: 'Oynat' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByLabelText('Ses düzeyi') as HTMLInputElement).disabled).toBe(true)
  })

  it('error durumunda kullanıcıya gösterilebilir hata metni görünür', () => {
    render(
      <NowPlayingPanel
        track={TRACK}
        playback={makeState({ status: 'error', error: 'Ses dosyası yüklenemedi veya çözümlenemedi.' })}
        onTogglePlay={() => {}}
      />
    )

    expect(screen.getByText('Ses dosyası yüklenemedi veya çözümlenemedi.')).toBeDefined()
  })

  it('track yokken callbackler verilmiş olsa bile oynat/seek/mute kontrolleri disabled kalır', () => {
    render(
      <NowPlayingPanel
        track={null}
        playback={makeState({ track: null, status: 'idle', duration: 0, currentTime: 0 })}
        onTogglePlay={() => {}}
        onSeek={() => {}}
        onVolumeChange={() => {}}
        onMuteToggle={() => {}}
      />
    )

    expect((screen.getByRole('button', { name: 'Oynat' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByLabelText('Şarkı ilerlemesi') as HTMLInputElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Sessize al' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByLabelText('Ses düzeyi') as HTMLInputElement).disabled).toBe(true)
  })

  it('loading ve error durumlarında oynat düğmesi disabled kalır (yoksayılan kontrol yok)', () => {
    const { rerender } = render(
      <NowPlayingPanel
        track={TRACK}
        playback={makeState({ status: 'loading', duration: 0, currentTime: 0 })}
        onTogglePlay={() => {}}
      />
    )
    expect((screen.getByRole('button', { name: 'Oynat' }) as HTMLButtonElement).disabled).toBe(true)

    rerender(
      <NowPlayingPanel
        track={TRACK}
        playback={makeState({ status: 'error', error: 'hata' })}
        onTogglePlay={() => {}}
      />
    )
    expect((screen.getByRole('button', { name: 'Oynat' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('mute callbacki yokken mute düğmesi disabled kalır', () => {
    render(
      <NowPlayingPanel
        track={TRACK}
        playback={makeState({})}
        onTogglePlay={() => {}}
        onVolumeChange={() => {}}
      />
    )

    expect((screen.getByRole('button', { name: 'Sessize al' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByLabelText('Ses düzeyi') as HTMLInputElement).disabled).toBe(false)
  })

  it('loading durumunda pozitif duration olsa bile seek kontrolü disabled kalır (engine yoksayar)', () => {
    render(
      <NowPlayingPanel
        track={TRACK}
        playback={makeState({ status: 'loading', duration: 100, currentTime: 0 })}
        onTogglePlay={() => {}}
        onSeek={() => {}}
        onVolumeChange={() => {}}
      />
    )

    expect((screen.getByLabelText('Şarkı ilerlemesi') as HTMLInputElement).disabled).toBe(true)
  })

  it('NaN, Infinity ve negatif duration/currentTime değerleri güvenli biçimde normalize edilir', () => {
    const { rerender } = render(
      <NowPlayingPanel
        track={TRACK}
        playback={makeState({ duration: Number.NaN, currentTime: Number.POSITIVE_INFINITY })}
        onTogglePlay={() => {}}
        onSeek={() => {}}
        onVolumeChange={() => {}}
      />
    )

    expect((screen.getByLabelText('Şarkı ilerlemesi') as HTMLInputElement).disabled).toBe(true)
    expect(screen.getAllByText('0:00')).toHaveLength(2)

    rerender(
      <NowPlayingPanel
        track={TRACK}
        playback={makeState({ duration: -50, currentTime: -10 })}
        onTogglePlay={() => {}}
        onSeek={() => {}}
        onVolumeChange={() => {}}
      />
    )
    expect((screen.getByLabelText('Şarkı ilerlemesi') as HTMLInputElement).disabled).toBe(true)
    expect(screen.getAllByText('0:00')).toHaveLength(2)
  })
})
