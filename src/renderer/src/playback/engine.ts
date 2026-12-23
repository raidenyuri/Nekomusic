export interface Track {
  id: string
  title: string
  src: string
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
  load(track: Track): void
  play(): void
  pause(): void
  togglePlay(): void
  seek(seconds: number): void
  setVolume(value: number): void
  setMuted(muted: boolean): void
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

  function processEvent(event: Event): void {
    switch (event.type) {
      case 'loadedmetadata':
        if (state.status === 'loading') {
          setState({ status: 'ready', duration: adapter?.duration ?? 0 })
        }
        break
      case 'durationchange':
        setState({ duration: adapter?.duration ?? 0 })
        break
      case 'timeupdate':
        setState({ currentTime: adapter?.currentTime ?? 0 })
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
        setState({ status: 'ended', currentTime: adapter?.duration ?? 0 })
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

    load(track: Track): void {
      if (destroyed) {
        return
      }

      // Eski track'in elementinden gelen olayları tamamen kes: listener'lar
      // kaldırılır ve generation artırılır.
      detachAdapterListeners()
      generation += 1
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
      // ready durumuna geçilir.
      if (adapter.duration > 0 && state.status === 'loading') {
        setState({ status: 'ready', duration: adapter.duration })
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
      adapter.play().catch((error: unknown) => {
        // Gecikmiş rejection: bu play çağrısı eski bir generation'a aitse
        // (bu arada başka track yüklenmişse) error state'i bozulmaz.
        if (destroyed || playGeneration !== generation) {
          return
        }
        setState({
          status: 'error',
          error: error instanceof Error ? error.message : PLAY_ERROR
        })
      })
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
      // Metadata henüz yoksa duration 0'dır; seek açıkça yok sayılır.
      if (state.status === 'loading' || state.duration <= 0) {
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

    destroy(): void {
      if (destroyed) {
        return
      }
      destroyed = true
      generation += 1
      detachAdapterListeners()
      adapter?.pause()
      adapter = null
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
