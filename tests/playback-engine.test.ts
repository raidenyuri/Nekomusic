import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPlaybackEngine, type AudioAdapter, type PlaybackState, type Track } from '@renderer/playback/engine'

class FakeAudioAdapter implements AudioAdapter {
  readonly element: HTMLAudioElement
  duration = 0
  currentTime = 0
  volume = 1
  muted = false
  loadCount = 0
  pauseCount = 0
  playCount = 0
  rejectPlay = false

  constructor() {
    this.element = document.createElement('audio')
  }

  load(): void {
    this.loadCount += 1
  }

  async play(): Promise<void> {
    this.playCount += 1
    if (this.rejectPlay) {
      throw new Error('Oynatma cihazı meşgul')
    }
    this.element.dispatchEvent(new Event('play'))
  }

  pause(): void {
    this.pauseCount += 1
    this.element.dispatchEvent(new Event('pause'))
  }

  emit(type: string): void {
    this.element.dispatchEvent(new Event(type))
  }
}

const TRACK_A: Track = { id: 'a', title: 'Parça A', src: 'https://example.com/a.mp3' }
const TRACK_B: Track = { id: 'b', title: 'Parça B', src: 'https://example.com/b.mp3' }

describe('PlaybackEngine', () => {
  let adapter: FakeAudioAdapter

  beforeEach(() => {
    adapter = new FakeAudioAdapter()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('idle durumunda başlar', () => {
    const engine = createPlaybackEngine(adapter)
    expect(engine.state.status).toBe('idle')
    expect(engine.state.track).toBeNull()
    expect(engine.state.error).toBeNull()
  })

  it('load sonrası loading, metadata geldikten sonra ready olur ve duration takip edilir', () => {
    const engine = createPlaybackEngine(adapter)

    engine.load(TRACK_A)
    expect(engine.state.status).toBe('loading')
    expect(engine.state.track?.id).toBe('a')

    adapter.duration = 180
    adapter.emit('loadedmetadata')
    expect(engine.state.status).toBe('ready')
    expect(engine.state.duration).toBe(180)
  })

  it('senkron metadata (load anında duration hazır) durumunda doğrudan ready olur', () => {
    adapter.duration = 120
    const engine = createPlaybackEngine(adapter)

    engine.load(TRACK_A)
    expect(engine.state.status).toBe('ready')
    expect(engine.state.duration).toBe(120)
  })

  it('play, pause ve togglePlay durum geçişleri', () => {
    const engine = createPlaybackEngine(adapter)
    adapter.duration = 100
    engine.load(TRACK_A)
    adapter.emit('loadedmetadata')
    expect(engine.state.status).toBe('ready')

    engine.play()
    expect(engine.state.status).toBe('playing')

    engine.pause()
    expect(engine.state.status).toBe('paused')

    engine.togglePlay()
    expect(engine.state.status).toBe('playing')

    engine.togglePlay()
    expect(engine.state.status).toBe('paused')
  })

  it('play() rejection error durumuna geçer ve mesaj korunur', async () => {
    const engine = createPlaybackEngine(adapter)
    adapter.duration = 100
    engine.load(TRACK_A)
    adapter.emit('loadedmetadata')

    adapter.rejectPlay = true
    engine.play()
    await Promise.resolve()
    await Promise.resolve()

    expect(engine.state.status).toBe('error')
    expect(engine.state.error).toBe('Oynatma cihazı meşgul')
  })

  it('audio error olayı kullanıcıya gösterilebilir hata üretir', () => {
    const engine = createPlaybackEngine(adapter)
    engine.load(TRACK_A)

    adapter.emit('error')

    expect(engine.state.status).toBe('error')
    expect(engine.state.error).toBe('Ses dosyası yüklenemedi veya çözümlenemedi.')
  })

  it('metadata yokken seek yok sayılır, metadata sonrası güvenli aralığa sınırlanır', () => {
    const engine = createPlaybackEngine(adapter)
    engine.load(TRACK_A)
    expect(engine.state.status).toBe('loading')

    engine.seek(50)
    expect(adapter.currentTime).toBe(0)
    expect(engine.state.currentTime).toBe(0)

    adapter.duration = 200
    adapter.emit('loadedmetadata')

    engine.seek(999)
    expect(engine.state.currentTime).toBe(200)
    expect(adapter.currentTime).toBe(200)

    engine.seek(-20)
    expect(engine.state.currentTime).toBe(0)
    expect(adapter.currentTime).toBe(0)

    engine.seek(42)
    expect(engine.state.currentTime).toBe(42)
  })

  it('volume güvenli aralığa sınırlanır', () => {
    const engine = createPlaybackEngine(adapter)

    engine.setVolume(-0.5)
    expect(engine.state.volume).toBe(0)

    engine.setVolume(2)
    expect(engine.state.volume).toBe(1)

    engine.setVolume(0.4)
    expect(engine.state.volume).toBe(0.4)
  })

  it('mute ses seviyesini kaybetmez', () => {
    const engine = createPlaybackEngine(adapter)

    engine.setVolume(0.7)
    engine.setMuted(true)

    expect(engine.state.muted).toBe(true)
    expect(engine.state.volume).toBe(0.7)

    engine.setMuted(false)
    expect(engine.state.muted).toBe(false)
    expect(engine.state.volume).toBe(0.7)
    expect(adapter.volume).toBe(0.7)
  })

  it('volumechange olayı state yansır', () => {
    const engine = createPlaybackEngine(adapter)

    adapter.volume = 0.25
    adapter.emit('volumechange')
    expect(engine.state.volume).toBe(0.25)
  })

  it('ended sonrası durum ended olur ve togglePlay ile yeniden oynatılabilir', () => {
    const engine = createPlaybackEngine(adapter)
    adapter.duration = 90
    engine.load(TRACK_A)
    adapter.emit('loadedmetadata')

    engine.play()
    adapter.currentTime = 90
    adapter.emit('ended')

    expect(engine.state.status).toBe('ended')
    expect(engine.state.currentTime).toBe(90)

    engine.togglePlay()
    expect(engine.state.status).toBe('playing')
  })

  it('timeupdate akışı currentTime değerini izler', () => {
    const engine = createPlaybackEngine(adapter)
    adapter.duration = 100
    engine.load(TRACK_A)
    adapter.emit('loadedmetadata')

    adapter.currentTime = 33
    adapter.emit('timeupdate')
    expect(engine.state.currentTime).toBe(33)
  })

  it('track değişimi durum sıfırlanır ama volume/muted korunur; yeni track yüklenir', () => {
    const engine = createPlaybackEngine(adapter)
    adapter.duration = 100
    engine.load(TRACK_A)
    adapter.emit('loadedmetadata')
    engine.play()

    engine.setVolume(0.6)
    engine.setMuted(true)

    // Yeni track yüklemesi gerçek adapter'da duration'ı sıfırlar.
    adapter.duration = 0
    engine.load(TRACK_B)

    expect(engine.state.track?.id).toBe('b')
    expect(engine.state.status).toBe('loading')
    expect(engine.state.currentTime).toBe(0)
    expect(engine.state.duration).toBe(0)
    expect(engine.state.volume).toBe(0.6)
    expect(engine.state.muted).toBe(true)

    adapter.duration = 250
    adapter.emit('loadedmetadata')
    expect(engine.state.status).toBe('ready')
    expect(engine.state.track?.id).toBe('b')
    expect(engine.state.duration).toBe(250)
  })

  it('destroy listener temizler, adapter duraklatır ve sonraki olaylar yoksayılır', () => {
    const engine = createPlaybackEngine(adapter)
    const seen: PlaybackState[] = []
    engine.subscribe((s) => seen.push(s))

    adapter.duration = 100
    engine.load(TRACK_A)
    adapter.emit('loadedmetadata')
    engine.play()
    expect(seen.length).toBeGreaterThan(0)

    engine.destroy()

    expect(engine.state.status).toBe('idle')
    expect(engine.state.track).toBeNull()
    expect(adapter.pauseCount).toBeGreaterThan(0)

    seen.length = 0
    adapter.emit('timeupdate')
    adapter.emit('loadedmetadata')
    adapter.emit('error')

    expect(seen.length).toBe(0)
    expect(engine.state.status).toBe('idle')

    engine.load(TRACK_B)
    expect(engine.state.status).toBe('idle')
    expect(adapter.loadCount).toBe(1)
  })

  it('subscribe geri abonelik iptali çalışır', () => {
    const engine = createPlaybackEngine(adapter)
    const seen: PlaybackState[] = []
    const unsubscribe = engine.subscribe((s) => seen.push(s))

    engine.setVolume(0.5)
    expect(seen.length).toBe(1)

    unsubscribe()
    engine.setVolume(0.9)
    expect(seen.length).toBe(1)
  })

  it('track yokken play/pause/seek no-op davranır', () => {
    const engine = createPlaybackEngine(adapter)

    engine.play()
    engine.pause()
    engine.seek(10)

    expect(engine.state.status).toBe('idle')
    expect(adapter.playCount).toBe(0)
    expect(adapter.pauseCount).toBe(0)
    expect(adapter.currentTime).toBe(0)
  })
})
