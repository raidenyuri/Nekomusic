import type { JSX } from 'react'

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

export default function NowPlayingPanel(): JSX.Element {
  return (
    <section className="panel" aria-labelledby="now-playing-heading">
      <h2 className="panel-heading" id="now-playing-heading">
        Şimdi Çalınan
      </h2>

      <div className="cover-placeholder" aria-hidden="true" />

      <h3 className="empty-title">Çalan şarkı yok</h3>
      <p className="empty-hint">Henüz hiçbir şarkı seçilmedi. Dosya ve klasör ekleme ilerleyen aşamalarda kullanıma açılacak.</p>

      <div className="progress-row">
        <label className="time-label" htmlFor="seek">
          İlerleme
        </label>
        <input id="seek" className="range" type="range" min={0} max={100} defaultValue={0} disabled aria-label="Şarkı ilerlemesi" title="Şarkı ilerlemesi (henüz uygulanmadı)" />
      </div>

      <div className="transport-row">
        <button type="button" className="transport-button" disabled aria-label="Önceki şarkı" title="Önceki şarkı (henüz uygulanmadı)">
          <SkipBackIcon />
        </button>
        <button type="button" className="transport-button transport-button--primary" disabled aria-label="Oynat" title="Oynat (henüz uygulanmadı)">
          <PlayIcon />
        </button>
        <button type="button" className="transport-button" disabled aria-label="Sonraki şarkı" title="Sonraki şarkı (henüz uygulanmadı)">
          <SkipForwardIcon />
        </button>
      </div>

      <div className="volume-row">
        <VolumeIcon />
        <label htmlFor="volume">Ses düzeyi</label>
        <input id="volume" className="range" type="range" min={0} max={100} defaultValue={80} disabled aria-label="Ses düzeyi" title="Ses düzeyi (henüz uygulanmadı)" />
      </div>
    </section>
  )
}
