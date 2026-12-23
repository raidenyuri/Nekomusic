import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { canSeekPlayback, createPlaybackEngine, type AudioAdapter, type PlaybackState, type Track } from '@renderer/playback/engine'

class FakeAudioAdapter implements AudioAdapter {
  readonly element: HTMLAudioElement
  duration = 0
  currentTime = 0
  volume = 1
  muted = false
  loadCount = 0
  pauseCount = 0
  playCount = 0
  resetCount = 0
  lastSrc: string | null = null
  rejectPlay = false
  deferPlayRejection = false
  pendingRejection: ((reason: Error) => void) | null = null

  constructor() {
    this.element = document.createElement('audio')
  }

  setSource(src: string): void {
    this.lastSrc = src
    this.element.setAttribute('src', src)
  }

  load(): void {
    this.loadCount += 1
  }

  async play(): Promise<void> {
    this.playCount += 1
    if (this.deferPlayRejection) {
      await new Promise<never>((_resolve, reject) => {
        this.pendingRejection = reject
      })
      return
    }
    if (this.rejectPlay) {
      throw new Error('Oynatma cihazı meşgul')
    }
    this.element.dispatchEvent(new Event('play'))
  }

  pause(): void {
    this.pauseCount += 1
    this.element.dispatchEvent(new Event('pause'))
  }

  reset(): void {
    this.resetCount += 1
    this.lastSrc = null
    this.element.removeAttribute('src')
  }

  emit(type: string): void {
    this.element.dispatchEvent(new Event(type))
  }

  resolvePendingRejection(reason: Error): void {
    this.pendingRejection?.(reason)
  }
}

const TRACK_A: Track = { id: 'a', title: 'Parça A', src: 'https://example.com/a.mp3' }
const TRACK_B: Track = { id: 'b', title: 'Parça B', src: 'https://example.com/b.mp3' }

interface TestEngine {
  engine: ReturnType<typeof createPlaybackEngine>
  adapters: FakeAudioAdapter[]
  durationAtCreation: number
}

function createTestEngine(): TestEngine {
  const adapters: FakeAudioAdapter[] = []
  const harness: TestEngine = {
    adapters,
    durationAtCreation: 0,
    engine: null as unknown as TestEngine['engine']
  }

  harness.engine = createPlaybackEngine(() => {
    const adapter = new FakeAudioAdapter()
    adapter.duration = harness.durationAtCreation
    harness.durationAtCreation = 0
    adapters.push(adapter)
    return adapter
  })

  return harness
}

describe('PlaybackEngine', () => {
  let harness: TestEngine

  beforeEach(() => {
    harness = createTestEngine()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('idle durumunda başlar ve hiç adapter oluşturmaz', () => {
    expect(harness.engine.state.status).toBe('idle')
    expect(harness.adapters.length).toBe(0)
  })

  it('load track.src değerini adapter aktarır, src atamasından sonra load çağrılır', () => {
    harness.engine.load(TRACK_A)
    const adapter = harness.adapters[0]

    expect(adapter).toBeDefined()
    expect(adapter.lastSrc).toBe(TRACK_A.src)
    expect(adapter.element.getAttribute('src')).toBe(TRACK_A.src)
    expect(adapter.loadCount).toBe(1)
  })

  it('load sonrası loading, metadata geldikten sonra ready olur ve duration takip edilir', () => {
    harness.engine.load(TRACK_A)
    const adapter = harness.adapters[0]
    expect(harness.engine.state.status).toBe('loading')
    expect(harness.engine.state.track?.id).toBe('a')

    adapter.duration = 180
    adapter.emit('loadedmetadata')
    expect(harness.engine.state.status).toBe('ready')
    expect(harness.engine.state.duration).toBe(180)
  })

  it('senkron metadata (load anında duration hazır) durumunda doğrudan ready olur', () => {
    harness.durationAtCreation = 120
    harness.engine.load(TRACK_A)

    expect(harness.engine.state.status).toBe('ready')
    expect(harness.engine.state.duration).toBe(120)
  })

  it('senkron duration Infinity ise state duration 0 olur ve seek uygun olmaz', () => {
    harness.durationAtCreation = Number.POSITIVE_INFINITY
    harness.engine.load(TRACK_A)

    expect(harness.engine.state.status).toBe('ready')
    expect(harness.engine.state.duration).toBe(0)

    harness.engine.seek(10)
    expect(harness.adapters[0].currentTime).toBe(0)
    expect(harness.engine.state.currentTime).toBe(0)
  })

  it('canSeekPlayback Infinity ve geçersiz sürelerde false döner', () => {
    expect(canSeekPlayback({ status: 'ready', duration: Number.POSITIVE_INFINITY })).toBe(false)
    expect(canSeekPlayback({ status: 'ready', duration: Number.NaN })).toBe(false)
    expect(canSeekPlayback({ status: 'ready', duration: -1 })).toBe(false)
    expect(canSeekPlayback({ status: 'loading', duration: 100 })).toBe(false)
    expect(canSeekPlayback({ status: 'idle', duration: 100 })).toBe(false)
    expect(canSeekPlayback({ status: 'ready', duration: 100 })).toBe(true)
  })

  it('play, pause ve togglePlay durum geçişleri', () => {
    harness.durationAtCreation = 100
    harness.engine.load(TRACK_A)
    expect(harness.engine.state.status).toBe('ready')

    harness.engine.play()
    expect(harness.engine.state.status).toBe('playing')

    harness.engine.pause()
    expect(harness.engine.state.status).toBe('paused')

    harness.engine.togglePlay()
    expect(harness.engine.state.status).toBe('playing')

    harness.engine.togglePlay()
    expect(harness.engine.state.status).toBe('paused')
  })

  it('play() rejection error durumuna geçer ve genel mesaj kullanılır', async () => {
    harness.durationAtCreation = 100
    harness.engine.load(TRACK_A)

    harness.adapters[0].rejectPlay = true
    harness.engine.play()
    await Promise.resolve()
    await Promise.resolve()

    expect(harness.engine.state.status).toBe('error')
    expect(harness.engine.state.error).toBe('Oynatma başlatılamadı.')
  })

  it('audio error olayı kullanıcıya gösterilebilir hata üretir', () => {
    harness.engine.load(TRACK_A)
    harness.adapters[0].emit('error')

    expect(harness.engine.state.status).toBe('error')
    expect(harness.engine.state.error).toBe('Ses dosyası yüklenemedi veya çözümlenmedi.')
  })

  it('metadata yokken seek yok sayılır, metadata sonrası güvenli aralığa sınırlanır', () => {
    harness.engine.load(TRACK_A)
    const adapter = harness.adapters[0]
    expect(harness.engine.state.status).toBe('loading')

    harness.engine.seek(50)
    expect(adapter.currentTime).toBe(0)
    expect(harness.engine.state.currentTime).toBe(0)

    adapter.duration = 200
    adapter.emit('loadedmetadata')

    harness.engine.seek(999)
    expect(harness.engine.state.currentTime).toBe(200)
    expect(adapter.currentTime).toBe(200)

    harness.engine.seek(-20)
    expect(harness.engine.state.currentTime).toBe(0)
    expect(adapter.currentTime).toBe(0)

    harness.engine.seek(42)
    expect(harness.engine.state.currentTime).toBe(42)
  })

  it('volume güvenli aralığa sınırlanır; track yokken de saklanır ve yeni adaptera uygulanır', () => {
    harness.engine.setVolume(-0.5)
    expect(harness.engine.state.volume).toBe(0)

    harness.engine.setVolume(2)
    expect(harness.engine.state.volume).toBe(1)

    harness.engine.setVolume(0.4)
    harness.engine.load(TRACK_A)
    expect(harness.adapters[0].volume).toBe(0.4)
  })

  it('mute ses seviyesini kaybetmez', () => {
    const engine = harness.engine

    engine.setVolume(0.7)
    engine.setMuted(true)

    expect(engine.state.muted).toBe(true)
    expect(engine.state.volume).toBe(0.7)

    engine.setMuted(false)
    expect(engine.state.muted).toBe(false)
    expect(engine.state.volume).toBe(0.7)

    harness.engine.load(TRACK_A)
    expect(harness.adapters[0].muted).toBe(false)
    expect(harness.adapters[0].volume).toBe(0.7)
  })

  it('volumechange olayı state yansır', () => {
    harness.engine.load(TRACK_A)
    const adapter = harness.adapters[0]

    adapter.volume = 0.25
    adapter.emit('volumechange')
    expect(harness.engine.state.volume).toBe(0.25)
  })

  it('ended sonrası durum ended olur ve togglePlay ile yeniden oynatılabilir', () => {
    harness.durationAtCreation = 90
    harness.engine.load(TRACK_A)

    harness.engine.play()
    harness.adapters[0].currentTime = 90
    harness.adapters[0].emit('ended')

    expect(harness.engine.state.status).toBe('ended')
    expect(harness.engine.state.currentTime).toBe(90)

    harness.engine.togglePlay()
    expect(harness.engine.state.status).toBe('playing')
  })

  it('timeupdate akışı currentTime değerini izler', () => {
    harness.durationAtCreation = 100
    harness.engine.load(TRACK_A)

    harness.adapters[0].currentTime = 33
    harness.adapters[0].emit('timeupdate')
    expect(harness.engine.state.currentTime).toBe(33)
  })

  it('track değişimi durum sıfırlanır, volume/muted korunur ve yeni adapter kullanılır', () => {
    harness.durationAtCreation = 100
    harness.engine.load(TRACK_A)
    harness.engine.play()

    harness.engine.setVolume(0.6)
    harness.engine.setMuted(true)

    harness.engine.load(TRACK_B)
    const adapterB = harness.adapters[1]

    expect(harness.adapters.length).toBe(2)
    expect(harness.engine.state.track?.id).toBe('b')
    expect(harness.engine.state.status).toBe('loading')
    expect(harness.engine.state.currentTime).toBe(0)
    expect(harness.engine.state.duration).toBe(0)
    expect(harness.engine.state.volume).toBe(0.6)
    expect(harness.engine.state.muted).toBe(true)
    expect(adapterB.lastSrc).toBe(TRACK_B.src)
    expect(adapterB.volume).toBe(0.6)
    expect(adapterB.muted).toBe(true)

    adapterB.duration = 250
    adapterB.emit('loadedmetadata')
    expect(harness.engine.state.status).toBe('ready')
    expect(harness.engine.state.track?.id).toBe('b')
    expect(harness.engine.state.duration).toBe(250)
  })

  it('eski trackin gecikmiş olayları yeni track state ini bozmaz', () => {
    harness.durationAtCreation = 100
    harness.engine.load(TRACK_A)
    const adapterA = harness.adapters[0]

    harness.engine.play()

    harness.engine.load(TRACK_B)

    adapterA.duration = 100
    adapterA.emit('loadedmetadata')
    adapterA.emit('durationchange')
    adapterA.currentTime = 99
    adapterA.emit('timeupdate')
    adapterA.emit('play')
    adapterA.emit('pause')
    adapterA.currentTime = 100
    adapterA.emit('ended')
    adapterA.emit('error')

    expect(harness.engine.state.track?.id).toBe('b')
    expect(harness.engine.state.status).toBe('loading')
    expect(harness.engine.state.duration).toBe(0)
    expect(harness.engine.state.currentTime).toBe(0)
    expect(harness.engine.state.error).toBeNull()
  })

  it('track değişiminde eski adapter duraklatılır ve media kaynağı bırakılır', () => {
    harness.durationAtCreation = 100
    harness.engine.load(TRACK_A)
    const adapterA = harness.adapters[0]
    harness.engine.play()
    expect(harness.engine.state.status).toBe('playing')

    harness.engine.load(TRACK_B)

    expect(adapterA.pauseCount).toBe(1)
    expect(adapterA.resetCount).toBe(1)
    expect(adapterA.lastSrc).toBeNull()
    // Eski adapterın pause olayı (listenerlar kaldırılmışken tetiklendi)
    // B state ini paused yapmaz.
    expect(harness.engine.state.status).toBe('loading')
    expect(harness.engine.state.track?.id).toBe('b')
  })

  it('destroy yalnızca aktif adapterı duraklatır ve reset eder', () => {
    harness.durationAtCreation = 100
    harness.engine.load(TRACK_A)
    const adapterA = harness.adapters[0]
    harness.engine.play()

    harness.engine.load(TRACK_B)
    const adapterB = harness.adapters[1]

    harness.engine.destroy()

    // Aktif adapter (B) temizlendi.
    expect(adapterB.pauseCount).toBe(1)
    expect(adapterB.resetCount).toBe(1)
    // Eski adapter (A) destroy sırasında tekrar temizlenmez.
    expect(adapterA.pauseCount).toBe(1)
    expect(adapterA.resetCount).toBe(1)
  })

  it('NaN, Infinity ve negatif süre değerleri state e yazılmadan normalize edilir', () => {
    harness.engine.load(TRACK_A)
    const adapter = harness.adapters[0]

    adapter.duration = Number.NaN
    adapter.emit('durationchange')
    expect(harness.engine.state.duration).toBe(0)

    adapter.duration = Number.POSITIVE_INFINITY
    adapter.emit('durationchange')
    expect(harness.engine.state.duration).toBe(0)

    adapter.duration = -10
    adapter.emit('loadedmetadata')
    expect(harness.engine.state.status).toBe('ready')
    expect(harness.engine.state.duration).toBe(0)

    adapter.currentTime = Number.NaN
    adapter.emit('timeupdate')
    expect(harness.engine.state.currentTime).toBe(0)

    adapter.currentTime = Number.POSITIVE_INFINITY
    adapter.emit('timeupdate')
    expect(harness.engine.state.currentTime).toBe(0)

    adapter.currentTime = -5
    adapter.emit('timeupdate')
    expect(harness.engine.state.currentTime).toBe(0)

    adapter.duration = -1
    adapter.currentTime = -1
    adapter.emit('ended')
    expect(harness.engine.state.currentTime).toBe(0)
  })

  it('loading durumunda pozitif duration olsa bile seek yoksayılır', () => {
    harness.engine.load(TRACK_A)
    const adapter = harness.adapters[0]

    // durationchange gelir ama loadedmetadata henz gelmedi: status loading.
    adapter.duration = 100
    adapter.emit('durationchange')
    expect(harness.engine.state.duration).toBe(100)
    expect(harness.engine.state.status).toBe('loading')

    harness.engine.seek(50)
    expect(adapter.currentTime).toBe(0)
    expect(harness.engine.state.currentTime).toBe(0)
  })

  it('eski trackin gecikmiş play() rejection ı yeni track state ini error yapmaz', async () => {
    harness.durationAtCreation = 100
    harness.engine.load(TRACK_A)
    const adapterA = harness.adapters[0]

    adapterA.deferPlayRejection = true
    harness.engine.play()

    harness.engine.load(TRACK_B)

    adapterA.resolvePendingRejection(new Error('eski track hatası'))
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()

    expect(harness.engine.state.track?.id).toBe('b')
    expect(harness.engine.state.status).toBe('loading')
    expect(harness.engine.state.error).toBeNull()
  })

  it('destroy listener temizler, adapter duraklatır ve sonraki olaylar yoksayılır', () => {
    const engine = harness.engine
    const seen: PlaybackState[] = []
    engine.subscribe((s) => seen.push(s))

    harness.durationAtCreation = 100
    engine.load(TRACK_A)
    engine.play()
    expect(seen.length).toBeGreaterThan(0)

    engine.destroy()

    expect(engine.state.status).toBe('idle')
    expect(engine.state.track).toBeNull()
    expect(harness.adapters[0].pauseCount).toBeGreaterThan(0)

    seen.length = 0
    harness.adapters[0].emit('timeupdate')
    harness.adapters[0].emit('loadedmetadata')
    harness.adapters[0].emit('error')

    expect(seen.length).toBe(0)
    expect(engine.state.status).toBe('idle')

    engine.load(TRACK_B)
    expect(engine.state.status).toBe('idle')
    expect(harness.adapters.length).toBe(1)
  })

  it('subscribe geri abonelik iptali çalışır', () => {
    const engine = harness.engine
    const seen: PlaybackState[] = []
    const unsubscribe = engine.subscribe((s) => seen.push(s))

    engine.setVolume(0.5)
    expect(seen.length).toBe(1)

    unsubscribe()
    engine.setVolume(0.9)
    expect(seen.length).toBe(1)
  })

  it('track yokken play/pause/seek no-op davranır', () => {
    const engine = harness.engine

    engine.play()
    engine.pause()
    engine.seek(10)

    expect(engine.state.status).toBe('idle')
    expect(harness.adapters.length).toBe(0)
  })
})

describe('PlaybackEngine: clear() ve autoplay', () => {
  let harness: TestEngine

  beforeEach(() => {
    harness = createTestEngine()
  })

  it('clear state i sıfırlar, volume/muted korur ve aboneleri bilgilendirir', () => {
    const engine = harness.engine
    const seen: PlaybackState[] = []
    engine.subscribe((s) => seen.push(s))

    harness.durationAtCreation = 100
    engine.load(TRACK_A)
    engine.play()
    engine.setVolume(0.6)
    engine.setMuted(true)

    seen.length = 0
    engine.clear()

    expect(engine.state.status).toBe('idle')
    expect(engine.state.track).toBeNull()
    expect(engine.state.currentTime).toBe(0)
    expect(engine.state.duration).toBe(0)
    expect(engine.state.error).toBeNull()
    expect(engine.state.volume).toBe(0.6)
    expect(engine.state.muted).toBe(true)
    expect(seen.map((s) => s.status)).toContain('idle')
  })

  it('clear sonrası engine yeniden kullanılabilir; sonraki load çalışır', () => {
    const engine = harness.engine

    harness.durationAtCreation = 100
    engine.load(TRACK_A)
    engine.play()
    engine.clear()

    harness.durationAtCreation = 200
    engine.load(TRACK_B)
    expect(engine.state.status).toBe('ready')
    expect(engine.state.track?.id).toBe('b')
    expect(engine.state.duration).toBe(200)
    expect(harness.adapters.length).toBe(2)
    expect(harness.adapters[0].resetCount).toBe(1)

    engine.play()
    expect(engine.state.status).toBe('playing')
  })

  it('clear tekrar çağrıldığında güvenlidir', () => {
    const engine = harness.engine
    harness.durationAtCreation = 100
    engine.load(TRACK_A)
    engine.clear()
    engine.clear()

    expect(engine.state.status).toBe('idle')
    expect(harness.adapters[0].resetCount).toBe(1)
  })

  it('clear sonrası eski adapterın olayları yoksayılır', () => {
    const engine = harness.engine
    harness.durationAtCreation = 100
    engine.load(TRACK_A)
    const adapterA = harness.adapters[0]

    engine.clear()
    adapterA.emit('timeupdate')
    adapterA.emit('loadedmetadata')
    adapterA.emit('error')

    expect(engine.state.status).toBe('idle')
    expect(engine.state.error).toBeNull()

    // Yeni load hâlâ çalışır (destroy edilmemiş).
    engine.load(TRACK_B)
    expect(engine.state.status).toBe('loading')
  })

  it('autoplay true ile metadata sonrası gerçek play tetiklenir', () => {
    const engine = harness.engine
    engine.load(TRACK_A, { autoplay: true })
    expect(engine.state.status).toBe('loading')

    harness.adapters[0].duration = 100
    harness.adapters[0].emit('loadedmetadata')
    // Autoplay gerçek play tetikler; fake adapter play olayını senkron
    // ulaştırdığı için durum doğrudan 'playing' olur.
    expect(harness.adapters[0].playCount).toBe(1)
    expect(engine.state.status).toBe('playing')
  })

  it('autoplay senkron metadata yolunda da çalışır', () => {
    const engine = harness.engine
    harness.durationAtCreation = 100
    engine.load(TRACK_A, { autoplay: true })
    expect(harness.adapters[0].playCount).toBe(1)
    expect(engine.state.status).toBe('playing')
  })

  it('autoplay play rejection ında error durumuna geçer', async () => {
    const engine = harness.engine
    engine.load(TRACK_A, { autoplay: true })

    harness.adapters[0].rejectPlay = true
    harness.adapters[0].duration = 100
    harness.adapters[0].emit('loadedmetadata')

    await Promise.resolve()
    await Promise.resolve()
    expect(engine.state.status).toBe('error')
    expect(engine.state.error).toBe('Oynatma başlatılamadı.')
  })

  it('autoplay eski generation a aitse yeni track state ini bozmaz', () => {
    const engine = harness.engine
    engine.load(TRACK_A, { autoplay: true })
    const adapterA = harness.adapters[0]

    // Başka track yüklenir (autoplay yok): A nın metadata sı geç gelir.
    engine.load(TRACK_B)

    adapterA.duration = 100
    adapterA.emit('loadedmetadata')

    expect(engine.state.status).toBe('loading')
    expect(engine.state.track?.id).toBe('b')
    expect(adapterA.playCount).toBe(0)
    expect(harness.adapters[1].playCount).toBe(0)
  })

  it('varsayılan load davranışı (autoplay yok) Stage 3 ile aynı kalır', () => {
    const engine = harness.engine
    harness.durationAtCreation = 100
    engine.load(TRACK_A)
    expect(engine.state.status).toBe('ready')
    expect(harness.adapters[0].playCount).toBe(0)
  })
})
