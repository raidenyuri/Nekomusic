import { useCallback, useRef, useSyncExternalStore } from 'react'
import type { PlaybackEngine, PlaybackState, Track } from './engine'
import { createPlaybackEngine, IDLE_PLAYBACK_STATE } from './engine'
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

/**
 * Playback engine'i React yaşam döngüsüne bağlar.
 *
 * - Engine kaynağı render sırasında oluşturulmaz; ilk abonelik (effect
 *   bağlamında) oluşturur.
 * - StrictMode'un setup → cleanup → setup effect replay'i sırasında engine
 *   hayatta kalır ve çalışmaya devam eder.
 * - Gerçek unmount sonrasında aktif engine destroy edilir ve listener'lar
 *   temizlenir. Injected engine prop'u değiştiğinde eski engine destroy
 *   edilmez (arayan kişiye aittir) ve state otomatik olarak yeni engine'e geçer.
 */
export function usePlaybackEngine(injected?: PlaybackEngine): UsePlaybackEngineResult {
  const ownedRef = useRef<PlaybackEngine | null>(null)
  const aliveCountRef = useRef(0)

  const subscribe = useCallback(
    (onStoreChange: () => void): (() => void) => {
      // Engine burada, effect bağlamında oluşturulur (render'da değil).
      const engine = injected ?? (ownedRef.current ??= createPlaybackEngine(createHtmlAudioAdapter))
      aliveCountRef.current += 1

      const unsubscribeEngine = engine.subscribe(onStoreChange)

      return () => {
        unsubscribeEngine()
        aliveCountRef.current -= 1
        // Cleanup, StrictMode replay'inde de çalışır. Yeniden abonelik
        // gelmezse (gerçek unmount) engine destroy edilir; abonelik gelirse
        // (replay veya injected engine değişimi) destroy atlanır ve eski
        // engine arayan kişiye ait kalır.
        queueMicrotask(() => {
          if (aliveCountRef.current === 0) {
            engine.destroy()
            if (ownedRef.current === engine) {
              ownedRef.current = null
            }
          }
        })
      }
    },
    [injected]
  )

  const getSnapshot = useCallback(
    (): PlaybackState => (injected ?? ownedRef.current)?.state ?? IDLE_PLAYBACK_STATE,
    [injected]
  )

  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  const call = useCallback(
    (action: (engine: PlaybackEngine) => void): (() => void) => {
      return () => {
        const engine = injected ?? ownedRef.current
        if (engine) {
          action(engine)
        }
      }
    },
    [injected]
  )

  return {
    state,
    load: useCallback((track: Track) => (injected ?? ownedRef.current)?.load(track), [injected]),
    play: call((engine) => engine.play()),
    pause: call((engine) => engine.pause()),
    togglePlay: call((engine) => engine.togglePlay()),
    seek: useCallback((seconds: number) => (injected ?? ownedRef.current)?.seek(seconds), [injected]),
    setVolume: useCallback((value: number) => (injected ?? ownedRef.current)?.setVolume(value), [injected]),
    setMuted: useCallback((muted: boolean) => (injected ?? ownedRef.current)?.setMuted(muted), [injected])
  }
}
