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

const IDLE_STATE: PlaybackState = {
  status: 'idle',
  track: null,
  currentTime: 0,
  duration: 0,
  volume: 1,
  muted: false,
  error: null
}

const GENERIC_ERROR = 'Ses dosyası yüklenemedi veya çözümlenemedi.'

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

export function createPlaybackEngine(adapter: AudioAdapter): PlaybackEngine {
  let state: PlaybackState = { ...IDLE_STATE }
  const listeners = new Set<(state: PlaybackState) => void>()

  let destroyed = false

  const audio = adapter.element

  function setState(patch: Partial<PlaybackState>): void {
    state = { ...state, ...patch }
    for (const listener of [...listeners]) {
      listener(state)
    }
  }

  // Olaylar yalnızca engine yok edilmediğinde ve bir track yüklüyken
  // işlenir; böylece destroy sonrası veya track değişimi sırasında gelen
  // geç/geçersiz olaylar state'i bozamaz.
  function handleEvent(event: Event): void {
    if (destroyed) {
      return
    }

    // volumechange track olmasa da geçerlidir; diğer olaylar yalnızca
    // bir track yüklüyken işlenir ki destroy sonrası veya track yokken
    // gelen geç/geçersiz olaylar state'i bozmasın.
    if (event.type === 'volumechange') {
      setState({ volume: adapter.volume, muted: adapter.muted })
      return
    }

    if (!state.track) {
      return
    }

    switch (event.type) {
      case 'loadedmetadata':
        if (state.status === 'loading') {
          setState({ status: 'ready', duration: adapter.duration })
        }
        break
      case 'durationchange':
        setState({ duration: adapter.duration })
        break
      case 'timeupdate':
        setState({ currentTime: adapter.currentTime })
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
        setState({ status: 'ended', currentTime: adapter.duration })
        break
      case 'error':
        setState({ status: 'error', error: GENERIC_ERROR })
        break
    }
  }

  const events = [
    'loadedmetadata',
    'durationchange',
    'timeupdate',
    'play',
    'pause',
    'ended',
    'error',
    'volumechange'
  ] as const

  const boundHandler = handleEvent as EventListener

  if (audio) {
    for (const type of events) {
      audio.addEventListener(type, boundHandler)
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

      state = {
        ...IDLE_STATE,
        volume: state.volume,
        muted: state.muted
      }
      setState({ status: 'loading', track })

      adapter.volume = state.volume
      adapter.muted = state.muted
      adapter.load()

      // load() bazı ortamlarda metadata'yı senkron hazır eder
      // (ör. önbellekten gelen veri); bu durumda ready durumuna geçilir.
      if (adapter.duration > 0 && state.status === 'loading') {
        setState({ status: 'ready', duration: adapter.duration })
      }
    },

    play(): void {
      if (destroyed) {
        return
      }
      if (!state.track || state.status === 'loading' || state.status === 'error') {
        return
      }
      adapter.play().catch((error: unknown) => {
        if (destroyed) {
          return
        }
        setState({
          status: 'error',
          error: error instanceof Error ? error.message : 'Oynatma başlatılamadı.'
        })
      })
    },

    pause(): void {
      if (destroyed) {
        return
      }
      if (!state.track || state.status !== 'playing') {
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
      if (destroyed) {
        return
      }
      if (!state.track) {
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
      adapter.volume = clamped
      setState({ volume: clamped })
    },

    setMuted(muted: boolean): void {
      if (destroyed) {
        return
      }
      adapter.muted = muted
      setState({ muted })
    },

    destroy(): void {
      if (destroyed) {
        return
      }
      destroyed = true
      if (audio) {
        for (const type of events) {
          audio.removeEventListener(type, boundHandler)
        }
      }
      adapter.pause()
      state = { ...IDLE_STATE }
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
