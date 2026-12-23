import type { JSX } from 'react'
import { canSeekPlayback, type PlaybackState, type Track } from '../playback/engine'

function SkipBackIcon(): JSX.Element {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M6 5h2v14H6zM20 5v14l-11-7z" />
    </svg>
  )
}

function PlayIcon(): JSX.Element {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M7 4l14 8-14 8z" />
    </svg>
  )
}

function PauseIcon(): JSX.Element {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M6 4h4v16H6zM14 4h4v16h-4z" />
    </svg>
  )
}

function SkipForwardIcon(): JSX.Element {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M16 5h2v14h-2zM4 5v14l11-7z" />
    </svg>
  )
}

function VolumeIcon(): JSX.Element {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H2v6h4l5 4z" />
    </svg>
  )
}

export interface NowPlayingPanelProps {
  /** Panel yalnızca id/title kullanır; src playback state içinde kalır. */
  track?: Pick<Track, 'id' | 'title'> | null
  playback?: PlaybackState | null
  onTogglePlay?: () => void
  onSeek?: (seconds: number) => void
  onVolumeChange?: (value: number) => void
  onMuteToggle?: () => void
  onPrevious?: () => void
  onNext?: () => void
  canGoPrevious?: boolean
  canGoNext?: boolean
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '0:00'
  }
  const total = Math.floor(seconds)
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

export default function NowPlayingPanel({
  track = null,
  playback = null,
  onTogglePlay,
  onSeek,
  onVolumeChange,
  onMuteToggle,
  onPrevious,
  onNext,
  canGoPrevious = false,
  canGoNext = false
}: NowPlayingPanelProps): JSX.Element {
  const hasTrack = track !== null
  const status = playback?.status ?? 'idle'
  const isPlaying = status === 'playing'

  const normalize = (value: number): number => {
    if (!Number.isFinite(value) || value < 0) {
      return 0
    }
    return value
  }
  const duration = normalize(playback?.duration ?? 0)
  const currentTime = Math.min(normalize(playback?.currentTime ?? 0), duration)
  const volume = playback?.volume ?? 1
  const muted = playback?.muted ?? false

  // Engine'in gerçekten kabul ettiği status değerleri (loading/error'da play
  // yoksayılır) — enabled olup yoksayılan kontrol bırakılmaz.
  const canControl =
    hasTrack &&
    onTogglePlay !== undefined &&
    (status === 'ready' || status === 'paused' || status === 'playing' || status === 'ended')
  const canSeek =
    hasTrack && onSeek !== undefined && playback !== null && canSeekPlayback({ status, duration })
  // Track yokken callback verilmiş olsa bile kontroller disabled kalır.
  const canVolume = hasTrack && onVolumeChange !== undefined
  const canMute = hasTrack && onMuteToggle !== undefined

  return (
    <section className="panel" aria-labelledby="now-playing-heading">
      <h2 className="panel-heading" id="now-playing-heading">
        Şimdi Çalınan
      </h2>

      <div className="cover-placeholder" aria-hidden="true" />

      {hasTrack ? (
        <h3 className="empty-title">{track.title}</h3>
      ) : (
        <h3 className="empty-title">Çalan şarkı yok</h3>
      )}
      {hasTrack ? (
        <p className="empty-hint">{formatTime(currentTime)} / {formatTime(duration)}</p>
      ) : (
        <p className="empty-hint">Henüz hiçbir şarkı seçilmedi. Dosya eklemek için üstteki Dosya Aç ya da Klasör Aç düğmelerini kullan veya dosyaları sağdaki kuyruğa sürükle.</p>
      )}
      {hasTrack && playback?.error ? (
        <p className="empty-hint" role="alert">
          {playback.error}
        </p>
      ) : null}

      <div className="progress-row">
        <label className="time-label" htmlFor="seek">
          İlerleme
        </label>
        <input
          id="seek"
          className="range"
          type="range"
          min={0}
          max={Math.max(duration, 1)}
          value={Math.min(currentTime, Math.max(duration, 1))}
          disabled={!canSeek}
          aria-label="Şarkı ilerlemesi"
          title={canSeek ? 'Şarkı ilerlemesi' : 'Şarkı ilerlemesi (şarkı yüklenmedi)'}
          onChange={(event) => {
            if (onSeek) {
              onSeek(Number(event.target.value))
            }
          }}
        />
      </div>

      <div className="transport-row">
        <button
          type="button"
          className="transport-button"
          disabled={!(onPrevious !== undefined && canGoPrevious)}
          aria-label="Önceki şarkı"
          title={onPrevious !== undefined && canGoPrevious ? 'Önceki şarkı' : 'Önceki şarkı (kuyruğun başındasınız)'}
          onClick={() => {
            if (onPrevious && canGoPrevious) {
              onPrevious()
            }
          }}
        >
          <SkipBackIcon />
        </button>
        <button
          type="button"
          className="transport-button transport-button--primary"
          disabled={!canControl}
          aria-label={isPlaying ? 'Duraklat' : 'Oynat'}
          title={canControl ? (isPlaying ? 'Duraklat' : 'Oynat') : 'Oynat (şarkı yüklenmedi)'}
          onClick={() => {
            if (canControl) {
              onTogglePlay()
            }
          }}
        >
          {isPlaying ? <PauseIcon /> : <PlayIcon />}
        </button>
        <button
          type="button"
          className="transport-button"
          disabled={!(onNext !== undefined && canGoNext)}
          aria-label="Sonraki şarkı"
          title={onNext !== undefined && canGoNext ? 'Sonraki şarkı' : 'Sonraki şarkı (kuyruğun sonundasınız)'}
          onClick={() => {
            if (onNext && canGoNext) {
              onNext()
            }
          }}
        >
          <SkipForwardIcon />
        </button>
      </div>

      <div className="volume-row">
        <button
          type="button"
          className="icon-button"
          disabled={!canMute}
          aria-label={muted ? 'Sesi aç' : 'Sessize al'}
          title={canMute ? (muted ? 'Sesi aç' : 'Sessize al') : 'Sessize alma (şarkı yüklenmedi)'}
          onClick={() => {
            if (canMute && onMuteToggle) {
              onMuteToggle()
            }
          }}
        >
          <VolumeIcon />
        </button>
        <label htmlFor="volume">Ses düzeyi</label>
        <input
          id="volume"
          className="range"
          type="range"
          min={0}
          max={100}
          value={Math.round(volume * 100)}
          disabled={!canVolume}
          aria-label="Ses düzeyi"
          title={canVolume ? 'Ses düzeyi' : 'Ses düzeyi (şarkı yüklenmedi)'}
          onChange={(event) => {
            if (canVolume && onVolumeChange) {
              onVolumeChange(Number(event.target.value) / 100)
            }
          }}
        />
      </div>
    </section>
  )
}
