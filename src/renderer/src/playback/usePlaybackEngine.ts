import { useCallback, useRef, useSyncExternalStore } from 'react'
import type { PlaybackEngine, PlaybackState, Track } from './engine'
import { createPlaybackEngine, IDLE_PLAYBACK_STATE } from './engine'
import { createHtmlAudioAdapter } from './html-audio-adapter'

export interface UsePlaybackEngineResult {
  state: PlaybackState
  load: (track: Track, options?: { autoplay?: boolean }) => void
  play: () => void
  pause: () => void
  togglePlay: () => void
  seek: (seconds: number) => void
  setVolume: (value: number) => void
  setMuted: (muted: boolean) => void
  clear: () => void
}

// Modül seviyesinde sabit default factory: her render'da yeni fonksiyon
// üretilmez; normal bir state render'ı subscribe kimliğini değiştirip
// owned engine'i istem dışı destroy/recreate etmez.
const createDefaultOwnedEngine = (): PlaybackEngine =>
  createPlaybackEngine(createHtmlAudioAdapter)

/**
 * Playback engine'i React yaşam döngüsüne bağlar.
 *
 * Sahiplik sözleşmesi:
 * - Injected engine arayan kişiye aittir: hook yalnızca subscribe olur,
 *   asla destroy etmez (unmount veya prop değişiminde de etmez).
 * - Engine verilmezse hook kendi (owned) engine'ini her setup'ta (effect
 *   bağlamında) oluşturur ve kendi cleanup'ında synchronous olarak destroy
 *   eder. StrictMode replay'de her setup'a ait taze bir engine kullanılır.
 * - Her cleanup yalnızca kendi setup'ının kaynağını temizler; shared sayaç
 *   veya ertelenmiş (microtask) destroy kullanılmaz.
 * - Owned engine factory'si ilk render'da yakalanır ve kararlardır: sonraki
 *   render'larda (inline fonksiyon geçilse bile) engine sıfırlanmaz. Yalnızca
 *   `injected` prop'unun kimliği değişirse abonelik yenilenir.
 */
export function usePlaybackEngine(
  injected?: PlaybackEngine,
  createOwnedEngine: () => PlaybackEngine = createDefaultOwnedEngine
): UsePlaybackEngineResult {
  const engineRef = useRef<PlaybackEngine | null>(null)
  // Factory kararlılığı: ilk değer yakalanır; inline geçilen factory'ler
  // render'lar arasında kimlik değiştirse bile engine'i sıfırlamaz.
  const factoryRef = useRef(createOwnedEngine)
  const factory = factoryRef.current

  const subscribe = useCallback(
    (onStoreChange: () => void): (() => void) => {
      // Engine render'da değil, effect bağlamında oluşturulur.
      const engine = injected ?? factory()
      const ownsEngine = injected === undefined
      engineRef.current = engine

      const unsubscribeEngine = engine.subscribe(onStoreChange)

      return () => {
        unsubscribeEngine()
        engineRef.current = null
        if (ownsEngine) {
          engine.destroy()
        }
      }
    },
    [injected, factory]
  )

  const getSnapshot = useCallback((): PlaybackState => engineRef.current?.state ?? IDLE_PLAYBACK_STATE, [])

  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  const call = useCallback(
    (action: (engine: PlaybackEngine) => void): (() => void) => {
      return () => {
        const engine = engineRef.current
        if (engine) {
          action(engine)
        }
      }
    },
    []
  )

  return {
    state,
    load: useCallback(
      (track: Track, options?: { autoplay?: boolean }) => {
        engineRef.current?.load(track, options)
      },
      []
    ),
    play: call((engine) => engine.play()),
    pause: call((engine) => engine.pause()),
    togglePlay: call((engine) => engine.togglePlay()),
    seek: useCallback(
      (seconds: number) => {
        engineRef.current?.seek(seconds)
      },
      []
    ),
    setVolume: useCallback(
      (value: number) => {
        engineRef.current?.setVolume(value)
      },
      []
    ),
    setMuted: useCallback(
      (muted: boolean) => {
        engineRef.current?.setMuted(muted)
      },
      []
    ),
    clear: useCallback(() => {
      engineRef.current?.clear()
    }, [])
  }
}
