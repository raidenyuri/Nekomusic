import type { JSX } from 'react'

const BAR_COUNT = 5

export interface PlaybackWaveProps {
  /** Yalnızca engine'in gerçek playing durumu true olarak geçirilir. */
  active: boolean
}

/**
 * Ses frekansı ölçmeyen dekoratif çalma göstergesi. Gerçek oynatma durumu
 * NowPlayingPanel tarafından aktarılır; ekran okuyucular için gereksizdir
 * çünkü aynı durum metin olarak zaten görünür.
 */
export default function PlaybackWave({ active }: PlaybackWaveProps): JSX.Element {
  return (
    <div
      className={active ? 'playback-wave playback-wave--active' : 'playback-wave'}
      data-playing={active ? 'true' : 'false'}
      aria-hidden="true"
    >
      {Array.from({ length: BAR_COUNT }, (_, index) => (
        <span key={index} className="playback-wave-bar" />
      ))}
    </div>
  )
}
