import { useEffect, useRef, type CSSProperties, type JSX, type MouseEvent as ReactMouseEvent } from 'react'
import { canSeekPlayback, type PlaybackState, type Track } from '../playback/engine'
import type { ListeningStatistic } from '../statistics/statistics'
import { REPEAT_LABELS, type RepeatMode } from '../settings/settings'
import StatisticsPanel from './StatisticsPanel'
import PlaybackWave from './PlaybackWave'
import TrackCover from './TrackCover'

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'summary',
  '[tabindex]:not([tabindex="-1"])'
].join(', ')

const PLAYER_SURFACE_IGNORE_SELECTOR = [
  'button',
  'input',
  'select',
  'textarea',
  'a[href]',
  'summary',
  '[role="button"]',
  '[contenteditable]:not([contenteditable="false"])',
  '[data-player-no-toggle]'
].join(', ')

function SkipBackIcon(): JSX.Element {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M6 5h2v14H6zM20 5v14l-11-7z" />
    </svg>
  )
}

function PlayIcon(): JSX.Element {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M7 4l14 8-14 8z" />
    </svg>
  )
}

function PauseIcon(): JSX.Element {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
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

function ShuffleIcon(): JSX.Element {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 3h5v5" />
      <path d="M4 20 21 3" />
      <path d="M21 16v5h-5" />
      <path d="m15 15 6 6" />
      <path d="m4 4 5 5" />
    </svg>
  )
}

function RepeatIcon(): JSX.Element {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m17 2 4 4-4 4" />
      <path d="M3 11V9a3 3 0 0 1 3-3h15" />
      <path d="m7 22-4-4 4-4" />
      <path d="M21 13v2a3 3 0 0 1-3 3H3" />
    </svg>
  )
}

function VolumeIcon({ muted }: { muted: boolean }): JSX.Element {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H2v6h4l5 4z" />
      {muted ? (
        <>
          <path d="m16 9 5 5" />
          <path d="m21 9-5 5" />
        </>
      ) : (
        <>
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path d="M18.5 5.5a9 9 0 0 1 0 13" />
        </>
      )}
    </svg>
  )
}

function MusicNoteIcon(): JSX.Element {
  return (
    <svg width="72" height="72" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  )
}

function HeartIcon({ filled }: { filled: boolean }): JSX.Element {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  )
}

function ExpandIcon({ expanded }: { expanded: boolean }): JSX.Element {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {expanded ? (
        <>
          <path d="M9 3v6H3" />
          <path d="M15 3v6h6" />
          <path d="M9 21v-6H3" />
          <path d="M15 21v-6h6" />
        </>
      ) : (
        <>
          <path d="M3 9V3h6" />
          <path d="M15 3h6v6" />
          <path d="M3 15v6h6" />
          <path d="M15 21h6v-6" />
        </>
      )}
    </svg>
  )
}

export interface NowPlayingPanelProps {
  /** Panel id/title/coverUrl kullanır; src playback state içinde kalır. */
  track?: Pick<Track, 'id' | 'title' | 'coverUrl'> | null
  playback?: PlaybackState | null
  onTogglePlay?: () => void
  onSeek?: (seconds: number) => void
  onVolumeChange?: (value: number) => void
  onMuteToggle?: () => void
  onPrevious?: () => void
  onNext?: () => void
  canGoPrevious?: boolean
  canGoNext?: boolean
  shuffle?: boolean
  onToggleShuffle?: () => void
  repeat?: RepeatMode
  onCycleRepeat?: () => void
  isFavorite?: boolean
  onToggleFavorite?: () => void
  statistics?: ListeningStatistic[]
  /** Aynı player'ın uygulama içi tam ekran modu; OS fullscreen veya yeni pencere değildir. */
  expanded?: boolean
  onExpandedChange?: (expanded: boolean) => void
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

function playbackStatusLabel(status: PlaybackState['status']): string {
  switch (status) {
    case 'idle':
      return 'Yüklenmedi'
    case 'loading':
      return 'Yükleniyor'
    case 'playing':
      return 'Çalıyor'
    case 'paused':
      return 'Duraklatıldı'
    case 'ended':
      return 'Bitti'
    case 'error':
      return 'Oynatılamadı'
    default:
      return 'Hazır'
  }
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
  canGoNext = false,
  shuffle = false,
  onToggleShuffle,
  repeat = 'off',
  onCycleRepeat,
  isFavorite = false,
  onToggleFavorite,
  statistics = [],
  expanded = false,
  onExpandedChange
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
  const canShuffle = hasTrack && onToggleShuffle !== undefined
  const canRepeat = hasTrack && onCycleRepeat !== undefined
  const canExpand = hasTrack && onExpandedChange !== undefined
  const panelRef = useRef<HTMLElement>(null)
  const expandButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!expanded) {
      return undefined
    }
    const previousFocus = document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement
      : null
    const initialFocus = expandButtonRef.current?.disabled ? panelRef.current : expandButtonRef.current
    initialFocus?.focus()

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onExpandedChange?.(false)
        return
      }
      if (event.key !== 'Tab') {
        return
      }

      const panel = panelRef.current
      if (!panel) {
        return
      }
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
        .filter((element) => !element.hidden && !element.closest('[hidden]') && element.getAttribute('aria-hidden') !== 'true')
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (!first || !last) {
        event.preventDefault()
        panel.focus()
        return
      }

      const active = document.activeElement
      if (!panel.contains(active)) {
        event.preventDefault()
        first.focus()
      } else if (event.shiftKey && active === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown, true)
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true)
      if (previousFocus?.isConnected) {
        previousFocus.focus()
      } else if (expandButtonRef.current && !expandButtonRef.current.disabled) {
        expandButtonRef.current.focus()
      }
    }
  }, [expanded, onExpandedChange])

  const handleSurfaceClick = (event: ReactMouseEvent<HTMLElement>): void => {
    if (!hasTrack || !onExpandedChange) {
      return
    }
    const target = event.target
    if (!(target instanceof Element) || target.closest(PLAYER_SURFACE_IGNORE_SELECTOR)) {
      return
    }
    onExpandedChange(!expanded)
  }

  return (
    <section
      ref={panelRef}
      id="now-playing-panel"
      className={expanded ? 'panel now-playing-panel player-bar player-bar--fullscreen' : 'panel now-playing-panel player-bar'}
      role={expanded ? 'dialog' : undefined}
      aria-modal={expanded ? true : undefined}
      aria-labelledby="now-playing-heading"
      data-expanded={expanded ? 'true' : 'false'}
      data-can-expand={canExpand ? 'true' : 'false'}
      tabIndex={expanded ? -1 : undefined}
      onClick={handleSurfaceClick}
    >
      <h2 className="panel-heading now-playing-heading sr-only" id="now-playing-heading">
        Şimdi Çalınan
      </h2>

      <div className="player-track">
        <TrackCover
          coverUrl={track?.coverUrl}
          className={isPlaying ? 'cover-placeholder player-cover cover-placeholder--playing' : 'cover-placeholder player-cover'}
          playing={isPlaying}
          overlay={hasTrack ? <PlaybackWave active={isPlaying} /> : null}
        >
          <MusicNoteIcon />
        </TrackCover>

        <div className="track-meta">
          {hasTrack ? (
            <h3 className="empty-title track-title">{track.title}</h3>
          ) : (
            <h3 className="empty-title track-title">Çalan şarkı yok</h3>
          )}
          {hasTrack ? (
            <p className="track-status">{playbackStatusLabel(status)}</p>
          ) : (
            <p className="empty-hint">Dosya aç, klasör seç veya MP3 dosyalarını sürükleyip bırak.</p>
          )}
        </div>

        <button
          ref={expandButtonRef}
          type="button"
          className="icon-button player-expand-button"
          disabled={!canExpand}
          aria-expanded={expanded}
          aria-controls="now-playing-panel"
          aria-label={expanded ? 'Tam ekran oynatıcıyı kapat' : 'Tam ekran oynatıcıyı aç'}
          title={canExpand ? (expanded ? 'Kompakt çalma çubuğuna dön (Escape)' : 'Tam ekran Şimdi Çalınıyor görünümünü aç') : 'Tam ekran için şarkı gerekli'}
          onClick={() => {
            if (hasTrack && onExpandedChange) {
              onExpandedChange(!expanded)
            }
          }}
        >
          <ExpandIcon expanded={expanded} />
          <span aria-hidden="true">{expanded ? 'Kapat' : ''}</span>
        </button>

        {hasTrack ? (
          <button
            type="button"
            className={isFavorite ? 'icon-button favorite-button favorite-button--active' : 'icon-button favorite-button'}
            disabled={onToggleFavorite === undefined}
            aria-pressed={isFavorite}
            aria-label={isFavorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
            title={onToggleFavorite ? (isFavorite ? 'Bu şarkıyı favorilerden çıkar' : 'Bu şarkıyı favorilere ekle') : 'Favori kontrolü kullanılamıyor'}
            onClick={() => {
              if (onToggleFavorite) {
                onToggleFavorite()
              }
            }}
          >
            <HeartIcon filled={isFavorite} />
            <span aria-hidden="true">{isFavorite ? 'Favorilerde' : 'Favori'}</span>
          </button>
        ) : null}
      </div>

      <div className="player-center">
        {hasTrack && playback?.error ? (
          <p className="playback-error" role="alert">
            {playback.error}
          </p>
        ) : null}

        <div className="transport-row" data-player-no-toggle>
          <button
            type="button"
            className={shuffle ? 'transport-button transport-button--mode transport-button--mode-active' : 'transport-button transport-button--mode'}
            disabled={!canShuffle}
            aria-label="Karışık çalma"
            aria-pressed={shuffle}
            title={!canShuffle ? 'Karışık çalma için şarkı gerekli' : shuffle ? 'Karışık çalmayı kapat' : 'Karışık çalmayı aç'}
            onClick={() => {
              if (canShuffle && onToggleShuffle) {
                onToggleShuffle()
              }
            }}
          >
            <ShuffleIcon />
          </button>
          <button
            type="button"
            className="transport-button transport-button--skip"
            disabled={!(onPrevious !== undefined && canGoPrevious)}
            aria-label="Önceki şarkı"
            title={onPrevious !== undefined && canGoPrevious ? 'Önceki şarkı' : 'Önceki şarkı (oynatma sırasında önceki parça yok)'}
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
            className="transport-button transport-button--skip"
            disabled={!(onNext !== undefined && canGoNext)}
            aria-label="Sonraki şarkı"
            title={onNext !== undefined && canGoNext ? 'Sonraki şarkı' : 'Sonraki şarkı (oynatma sırasında sonraki parça yok)'}
            onClick={() => {
              if (onNext && canGoNext) {
                onNext()
              }
            }}
          >
            <SkipForwardIcon />
          </button>
          <button
            type="button"
            className={repeat !== 'off' ? 'transport-button transport-button--mode transport-button--mode-active' : 'transport-button transport-button--mode'}
            disabled={!canRepeat}
            aria-label={`Tekrar modu: ${REPEAT_LABELS[repeat]}`}
            data-repeat={repeat}
            title={!canRepeat ? 'Tekrar modu için şarkı gerekli' : `Tekrar modunu değiştir. Şu an: ${REPEAT_LABELS[repeat]}`}
            onClick={() => {
              if (canRepeat && onCycleRepeat) {
                onCycleRepeat()
              }
            }}
          >
            <RepeatIcon />
          </button>
        </div>

        <div className="progress-row" data-player-no-toggle>
          <label className="sr-only" htmlFor="seek">
            İlerleme
          </label>
          <input
            id="seek"
            className="range seek-range"
            style={{ '--range-progress': `${duration > 0 ? (currentTime / duration) * 100 : 0}%` } as CSSProperties}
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
          <div className="progress-times" aria-hidden="true">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>
      </div>

      <div className="player-actions">
        <div className="volume-row" data-player-no-toggle>
          <button
            type="button"
            className="icon-button volume-button"
            disabled={!canMute}
            aria-label={muted ? 'Sesi aç' : 'Sessize al'}
            title={canMute ? (muted ? 'Sesi aç' : 'Sessize al') : 'Sessize alma (şarkı yüklenmedi)'}
            onClick={() => {
              if (canMute && onMuteToggle) {
                onMuteToggle()
              }
            }}
          >
            <VolumeIcon muted={muted} />
          </button>
          <label className="sr-only" htmlFor="volume">Ses düzeyi</label>
          <input
            id="volume"
            className="range volume-range"
            style={{ '--range-progress': `${Math.round(volume * 100)}%` } as CSSProperties}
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
          <span className="volume-value" aria-hidden="true">
            {muted ? 'Kapalı' : `${Math.round(volume * 100)}%`}
          </span>
        </div>

        <div className="player-statistics" data-player-no-toggle>
          <StatisticsPanel records={statistics} compact />
        </div>
      </div>
    </section>
  )
}
