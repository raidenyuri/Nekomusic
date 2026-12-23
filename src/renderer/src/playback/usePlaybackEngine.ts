import { useEffect, useMemo, useState } from 'react'
import type { PlaybackEngine, PlaybackState, Track } from './engine'
import { createPlaybackEngine } from './engine'
import { createHtmlAudioAdapter } from './html-audio-adapter'

export interface UsePlaybackEngineResult {
  state: PlaybackState
  load: (track: Track) => void
  play: () => void
  pause: () => void
  togglePlay: () => void
  seek: (seconds: number) => void
  setVolume: (value: number) => void
  setMuted: (muted: boolean) => void
}

export function usePlaybackEngine(engine?: PlaybackEngine): UsePlaybackEngineResult {
  const ownedEngine = useMemo(() => engine ?? createPlaybackEngine(createHtmlAudioAdapter()), [engine])

  const [state, setState] = useState<PlaybackState>(ownedEngine.state)

  useEffect(() => {
    const unsubscribe = ownedEngine.subscribe(setState)
    return () => {
      unsubscribe()
    }
  }, [ownedEngine])

  useEffect(() => {
    return () => {
      ownedEngine.destroy()
    }
  }, [ownedEngine])

  return {
    state,
    load: (track: Track) => ownedEngine.load(track),
    play: () => ownedEngine.play(),
    pause: () => ownedEngine.pause(),
    togglePlay: () => ownedEngine.togglePlay(),
    seek: (seconds: number) => ownedEngine.seek(seconds),
    setVolume: (value: number) => ownedEngine.setVolume(value),
    setMuted: (muted: boolean) => ownedEngine.setMuted(muted)
  }
}
