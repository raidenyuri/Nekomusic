export interface Track {
  id: string
  title: string
  src: string
  /** Yalnız runtime blob URL; kalıcı playback state'e yazılmaz. */
  coverUrl?: string
}

export type PlaybackStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'playing'
  | 'paused'
  | 'ended'
  | 'error'

export interface PlaybackState {
  status: PlaybackStatus
  track: Track | null
  currentTime: number
  duration: number
  volume: number
  muted: boolean
  error: string | null
}

export interface AudioAdapter {
  readonly element: HTMLAudioElement | null
  /**
   * Element'e track'in src değerini atar. Sözleşme: src atamasından sonra
   * engine adapter.load() çağırır; setSource tek başına yüklemeyi tetiklemez.
   */
  setSource(src: string): void
  load(): void
  play(): Promise<void>
  pause(): void
  /**
   * Elementin media kaynağını bırakır (ör. removeAttribute('src') + load()).
   * Object URL revoke edilmez; URL yaşam döngüsü caller'a aittir.
   */
  reset(): void
  set currentTime(seconds: number)
  get currentTime(): number
  get duration(): number
  get volume(): number
  set volume(value: number)
  get muted(): boolean
  set muted(value: boolean)
}

export type AudioAdapterFactory = () => AudioAdapter

export interface PlaybackEngine {
  readonly state: PlaybackState
  load(track: Track, options?: { autoplay?: boolean }): void
  play(): void
  pause(): void
  togglePlay(): void
  seek(seconds: number): void
  setVolume(value: number): void
  setMuted(muted: boolean): void
  /**
   * Non-destructive sıfırlama: aktif adapter'ın listener'ları kaldırılır,
   * generation artırılır, adapter pause + reset edilir, state track:null /
   * status:idle olur (volume ve muted korunur), aboneler bilgilendirilir.
   * Engine destroy edilmez; sonraki load çağrıları çalışmaya devam eder.
   * Tekrar çağrıldığında güvenlidir.
   */
  clear(): void
  destroy(): void
  subscribe(listener: (state: PlaybackState) => void): () => void
}

export const IDLE_PLAYBACK_STATE: PlaybackState = {
  status: 'idle',
  track: null,
  currentTime: 0,
  duration: 0,
  volume: 1,
  muted: false,
  error: null
}

const GENERIC_ERROR = 'Ses dosyası yüklenemedi veya çözümlenmedi.'
const PLAY_ERROR = 'Oynatma başlatılamadı.'

function clampVolume(value: number): number {
  if (Number.isNaN(value)) {
    return 0
  }
  return Math.min(1, Math.max(0, value))
}

function clampTime(value: number, duration: number): number {
  if (Number.isNaN(value) || value < 0) {
    return 0
  }
  if (duration > 0 && value > duration) {
    return duration
  }
  return value
}

/**
 * NaN, Infinity ve negatif değerleri state'e yazmadan önce 0'a normalize eder.
 */
function normalizeMetric(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    return 0
  }
  return value
}

/**
 * Seek uygunluk kuralı — engine ve panel bu tek kuralı paylaşır:
 * loading/idle durumunda veya geçerli (finite, pozitif) süre bilgisi
 * yoksa seek uygulanamaz.
 */
export function canSeekPlayback(state: { status: PlaybackStatus; duration: number }): boolean {
  return state.status !== 'loading' && state.status !== 'idle' && Number.isFinite(state.duration) && state.duration > 0
}

const EVENTS = [
  'loadedmetadata',
  'durationchange',
  'timeupdate',
  'play',
  'pause',
  'ended',
  'error',
  'volumechange'
] as const

export function createPlaybackEngine(createAdapter: AudioAdapterFactory): PlaybackEngine {
  let state: PlaybackState = { ...IDLE_PLAYBACK_STATE }
  const listeners = new Set<(state: PlaybackState) => void>()

  // load(..., { autoplay: true }) çağrısında metadata hazır olduğunda
  // gerçek play() tetiklenir. Loading sırasında play sessizce yoksayılır;
  // autoplay, ready olduktan sonra gerçek oynatma ile uygulanır.
  let pendingAutoplay = false

  // Her load çağrısı yeni bir adapter/element ve yeni bir generation üretir.
  // Olay işleyicileri kendi generation'ına bağlıdır: eski track'in elementinden
  // gelen gecikmiş olaylar ve eski play() rejection'ları yeni state'i
  // değiştiremez. Tek başına state.track kontrolü bunu ayırt edemezdi.
  let generation = 0
  let adapter: AudioAdapter | null = null
  let boundHandler: EventListener | null = null
  let destroyed = false

  function setState(patch: Partial<PlaybackState>): void {
    state = { ...state, ...patch }
    for (const listener of [...listeners]) {
      listener(state)
    }
  }

  function detachAdapterListeners(): void {
    if (adapter?.element && boundHandler) {
      for (const type of EVENTS) {
        adapter.element?.removeEventListener(type, boundHandler)
      }
    }
    boundHandler = null
  }

  function startPlayback(playGeneration: number): void {
    adapter
      ?.play()
      .then(() => {
        // Oynatma başarılı; state 'play' olayı ile 'playing' olur.
      })
      .catch(() => {
        // Gecikmiş rejection: bu play çağrısı eski bir generation'a aitse
        // (bu arada başka track yüklenmişse) error state'i bozulmaz.
        // Rejection nedeni ne olursa olsun genel Türkçe mesaj kullanılır.
        if (destroyed || playGeneration !== generation) {
          return
        }
        setState({
          status: 'error',
          error: PLAY_ERROR
        })
      })
  }

  function processEvent(event: Event): void {
    switch (event.type) {
      case 'loadedmetadata':
        if (state.status === 'loading') {
          setState({ status: 'ready', duration: normalizeMetric(adapter?.duration ?? 0) })
          if (pendingAutoplay) {
            pendingAutoplay = false
            startPlayback(generation)
          }
        }
        break
      case 'durationchange':
        setState({ duration: normalizeMetric(adapter?.duration ?? 0) })
        break
      case 'timeupdate':
        setState({ currentTime: normalizeMetric(adapter?.currentTime ?? 0) })
        break
      case 'play':
        setState({ status: 'playing' })
        break
      case 'pause':
        if (state.status === 'playing') {
          setState({ status: 'paused' })
        }
        break
      case 'ended':
        setState({ status: 'ended', currentTime: normalizeMetric(adapter?.duration ?? 0) })
        break
      case 'error':
        setState({ status: 'error', error: GENERIC_ERROR })
        break
      case 'volumechange':
        setState({ volume: adapter?.volume ?? state.volume, muted: adapter?.muted ?? state.muted })
        break
    }
  }

  return {
    get state(): PlaybackState {
      return state
    },

    load(track: Track, options?: { autoplay?: boolean }): void {
      if (destroyed) {
        return
      }

      pendingAutoplay = options?.autoplay === true

      // Eski adapter referansı kaybolmadan önce durdurulur: listener'lar
      // kaldırılır, generation artırılır (eski olaylar geçersizleşir),
      // eski adapter duraklatılır ve media kaynağı bırakılır.
      if (adapter) {
        detachAdapterListeners()
        generation += 1
        adapter.pause()
        adapter.reset()
      } else {
        generation += 1
      }
      const loadGeneration = generation

      adapter = createAdapter()

      const handler = ((event: Event) => {
        if (destroyed || loadGeneration !== generation) {
          return
        }
        processEvent(event)
      }) as EventListener
      boundHandler = handler

      if (adapter.element) {
        for (const type of EVENTS) {
          adapter.element.addEventListener(type, handler)
        }
      }

      state = {
        ...IDLE_PLAYBACK_STATE,
        volume: state.volume,
        muted: state.muted
      }
      setState({ status: 'loading', track })

      adapter.volume = state.volume
      adapter.muted = state.muted
      adapter.setSource(track.src)
      adapter.load()

      // load() bazı ortamlarda metadata'yı senkron hazır eder; bu durumda
      // ready durumuna geçilir. Süre değeri normalize edilerek yazılır
      // (ör. Infinity → 0; seek yine de uygulanamaz).
      if (adapter.duration > 0 && state.status === 'loading') {
        setState({ status: 'ready', duration: normalizeMetric(adapter.duration) })
        if (pendingAutoplay) {
          pendingAutoplay = false
          startPlayback(generation)
        }
      }
    },

    play(): void {
      if (destroyed || !state.track || !adapter) {
        return
      }
      if (state.status === 'loading' || state.status === 'error') {
        return
      }
      const playGeneration = generation
      startPlayback(playGeneration)
    },

    pause(): void {
      if (destroyed || !state.track || !adapter || state.status !== 'playing') {
        return
      }
      adapter.pause()
    },

    togglePlay(): void {
      if (destroyed) {
        return
      }
      if (state.status === 'playing') {
        this.pause()
      } else if (state.status === 'ready' || state.status === 'paused' || state.status === 'ended') {
        this.play()
      }
    },

    seek(seconds: number): void {
      if (destroyed || !state.track || !adapter) {
        return
      }
      // Seek uygunluk kuralı panel ile paylaşılır (canSeekPlayback).
      if (!canSeekPlayback(state)) {
        return
      }
      const target = clampTime(seconds, state.duration)
      adapter.currentTime = target
      setState({ currentTime: target })
    },

    setVolume(value: number): void {
      if (destroyed) {
        return
      }
      const clamped = clampVolume(value)
      if (adapter) {
        adapter.volume = clamped
      }
      // Track yokken de saklanır; sonraki load'da yeni adapter'a uygulanır.
      setState({ volume: clamped })
    },

    setMuted(muted: boolean): void {
      if (destroyed) {
        return
      }
      if (adapter) {
        adapter.muted = muted
      }
      setState({ muted })
    },

    clear(): void {
      if (destroyed) {
        return
      }
      // Non-destructive sıfırlama; tekrar çağrıldığında güvenlidir.
      detachAdapterListeners()
      generation += 1
      pendingAutoplay = false
      if (adapter) {
        adapter.pause()
        adapter.reset()
        adapter = null
      }
      state = {
        ...IDLE_PLAYBACK_STATE,
        volume: state.volume,
        muted: state.muted
      }
      for (const listener of [...listeners]) {
        listener(state)
      }
    },

    destroy(): void {
      if (destroyed) {
        return
      }
      destroyed = true
      generation += 1
      detachAdapterListeners()
      // Yalnızca hâlâ aktif olan adapter temizlenir; eski adapterlar
      // track değişiminde zaten duraklatılıp reset edilmişti.
      if (adapter) {
        adapter.pause()
        adapter.reset()
        adapter = null
      }
      state = { ...IDLE_PLAYBACK_STATE }
      for (const listener of [...listeners]) {
        listener(state)
      }
      listeners.clear()
    },

    subscribe(listener: (state: PlaybackState) => void): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    }
  }
}
