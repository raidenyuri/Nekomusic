import { describe, expect, it } from 'vitest'
import {
  createStatisticsStore,
  createStatisticsTracker,
  readStatistics,
  recordPlaybackSample,
  STATISTICS_STORAGE_KEY,
  writeStatistics,
  type ListeningStatistic,
  type PlaybackSample,
  type StatisticsTracker
} from '@renderer/statistics/statistics'

const LIBRARY_A = 'a'.repeat(64)
const LIBRARY_B = 'b'.repeat(64)

function sample(overrides: Partial<PlaybackSample> = {}): PlaybackSample {
  return {
    trackId: 'q1',
    libraryId: LIBRARY_A,
    title: 'Şarkı A',
    status: 'ready',
    currentTime: 0,
    observedAt: 1000,
    ...overrides
  }
}

function apply(tracker: StatisticsTracker, input: PlaybackSample) {
  const result = recordPlaybackSample(tracker, input)
  return { result, tracker: result.tracker }
}

function createMemoryStorage() {
  const values = new Map<string, string>()
  const storage = {
    writes: 0,
    getItem(key: string): string | null {
      return values.get(key) ?? null
    },
    setItem(key: string, value: string): void {
      storage.writes += 1
      values.set(key, value)
    }
  }
  return { storage, values }
}

const STORED_RECORD: ListeningStatistic = {
  libraryId: LIBRARY_A,
  title: 'Şarkı A',
  playCount: 2,
  listenedMs: 1250,
  lastPlayedAt: 1700000000000
}

describe('Dinleme istatistiği playback örnekleri', () => {
  it('gerçek playing başlangıcını sayar ve normal currentTime ilerlemesini ekler', () => {
    let tracker = createStatisticsTracker()
    let step = apply(tracker, sample({ status: 'playing', observedAt: 1000 }))
    tracker = step.tracker
    expect(step.result.playStarted).toBe(true)
    expect(tracker.records[0]).toMatchObject({ playCount: 1, listenedMs: 0, lastPlayedAt: 1000 })

    step = apply(tracker, sample({ status: 'playing', currentTime: 0.25, observedAt: 1250 }))
    tracker = step.tracker
    expect(step.result.changed).toBe(true)
    expect(step.result.playStarted).toBe(false)
    expect(tracker.records[0]?.listenedMs).toBe(250)
  })

  it('büyük ileri atlamayı ve geri sarımı dinleme süresine eklemez', () => {
    let tracker = createStatisticsTracker()
    let step = apply(tracker, sample({ status: 'playing' }))
    tracker = step.tracker
    step = apply(tracker, sample({ status: 'playing', currentTime: 0.25, observedAt: 1250 }))
    tracker = step.tracker

    step = apply(tracker, sample({ status: 'playing', currentTime: 20, observedAt: 1300 }))
    tracker = step.tracker
    expect(step.result.changed).toBe(false)
    expect(tracker.records[0]?.listenedMs).toBe(250)

    step = apply(tracker, sample({ status: 'playing', currentTime: 2, observedAt: 1350 }))
    tracker = step.tracker
    expect(step.result.changed).toBe(false)
    expect(tracker.records[0]?.listenedMs).toBe(250)

    step = apply(tracker, sample({ status: 'playing', currentTime: 2.25, observedAt: 1600 }))
    tracker = step.tracker
    expect(tracker.records[0]?.listenedMs).toBe(500)
  })

  it('pause ve resume yeni çalma saymaz; ended sonrası tekrar çalma sayar', () => {
    let tracker = createStatisticsTracker()
    let step = apply(tracker, sample({ status: 'playing', observedAt: 1000 }))
    tracker = step.tracker
    step = apply(tracker, sample({ status: 'playing', currentTime: 0.25, observedAt: 1250 }))
    tracker = step.tracker

    step = apply(tracker, sample({ status: 'paused', currentTime: 0.25, observedAt: 1500 }))
    tracker = step.tracker
    expect(step.result.segmentEnded).toBe(true)
    step = apply(tracker, sample({ status: 'playing', currentTime: 0.25, observedAt: 2000 }))
    tracker = step.tracker
    expect(step.result.playStarted).toBe(false)
    expect(tracker.records[0]?.playCount).toBe(1)

    step = apply(tracker, sample({ status: 'playing', currentTime: 0.5, observedAt: 2250 }))
    tracker = step.tracker
    step = apply(tracker, sample({ status: 'ended', currentTime: 0.5, observedAt: 2500 }))
    tracker = step.tracker
    step = apply(tracker, sample({ status: 'playing', currentTime: 0, observedAt: 3000 }))
    tracker = step.tracker

    expect(step.result.playStarted).toBe(true)
    expect(tracker.records[0]).toMatchObject({ playCount: 2, listenedMs: 500, lastPlayedAt: 3000 })
  })

  it('aynı içeriği birleştirir ve track değişiminden süre taşımaz', () => {
    let tracker = createStatisticsTracker()
    let step = apply(tracker, sample({ status: 'playing', observedAt: 1000 }))
    tracker = step.tracker
    step = apply(tracker, sample({ status: 'playing', currentTime: 0.25, observedAt: 1250 }))
    tracker = step.tracker
    step = apply(tracker, sample({ trackId: 'q2', status: 'playing', currentTime: 0, observedAt: 2000 }))
    tracker = step.tracker

    expect(tracker.records).toHaveLength(1)
    expect(tracker.records[0]).toMatchObject({ playCount: 2, listenedMs: 250, lastPlayedAt: 2000 })

    step = apply(tracker, sample({ trackId: 'q2', libraryId: LIBRARY_B, title: 'Şarkı B', status: 'playing', observedAt: 3000 }))
    tracker = step.tracker
    expect(tracker.records).toHaveLength(2)
    expect(tracker.records[0]?.listenedMs).toBe(250)
    expect(tracker.records[1]).toMatchObject({ libraryId: LIBRARY_B, playCount: 1, listenedMs: 0 })
  })
})

describe('Dinleme istatistiği depolama', () => {
  it('yalnızca opak içerik kimliği ve ölçümleri tur boyunca korur', () => {
    const { storage, values } = createMemoryStorage()
    expect(writeStatistics([STORED_RECORD], storage)).toBeNull()
    const raw = values.get(STATISTICS_STORAGE_KEY) ?? ''
    expect(raw).not.toContain('/home')
    expect(raw).not.toContain('C:\\')
    expect(raw).not.toContain('q1')
    expect(readStatistics(storage)).toEqual({ records: [STORED_RECORD], error: null })
  })

  it('bozuk JSON, erişilemeyen depolama ve geçersiz kayıtları çökermeden yönetir', () => {
    expect(readStatistics({ getItem: () => '{bozuk' })).toEqual({
      records: [],
      error: 'Dinleme istatistikleri okunamadı; yeni bir kayıt başlatıldı.'
    })
    expect(readStatistics({ getItem: () => { throw new Error('engellendi') } }).error).toContain('okunamadı')

    const result = readStatistics({
      getItem: () => JSON.stringify([
        STORED_RECORD,
        STORED_RECORD,
        { ...STORED_RECORD, libraryId: LIBRARY_B, listenedMs: -1 },
        { ...STORED_RECORD, libraryId: 'geçersiz' }
      ])
    })
    expect(result.records).toEqual([STORED_RECORD])
    expect(result.error).toContain('atlandı')
  })

  it('yazma hatasını Türkçe uyarıya çevirir', () => {
    const error = writeStatistics([], { setItem: () => { throw new Error('kota') } })
    expect(error).toContain('kaydedilemedi')
  })
})

describe('Dinleme istatistiği store', () => {
  it('yazmaları seyreltir, snapshot günceller ve flush ile son parçayı korur', () => {
    const { storage, values } = createMemoryStorage()
    const store = createStatisticsStore({ records: [], error: null }, storage)
    let notifications = 0
    const unsubscribe = store.subscribe(() => {
      notifications += 1
    })

    store.record(sample({ status: 'ready', observedAt: 500 }))
    expect(storage.writes).toBe(0)
    store.record(sample({ status: 'playing', observedAt: 1000 }))
    expect(storage.writes).toBe(1)
    store.record(sample({ status: 'playing', currentTime: 0.25, observedAt: 1250 }))
    store.record(sample({ status: 'playing', currentTime: 0.5, observedAt: 1500 }))
    expect(storage.writes).toBe(1)
    expect(store.getSnapshot().records[0]?.listenedMs).toBe(500)
    expect(notifications).toBeGreaterThan(0)

    store.flush()
    expect(storage.writes).toBe(2)
    const stored = JSON.parse(values.get(STATISTICS_STORAGE_KEY) ?? '[]') as ListeningStatistic[]
    expect(stored[0]?.listenedMs).toBe(500)
    store.flush()
    expect(storage.writes).toBe(2)
    unsubscribe()
  })

  it('yazma hatasını snapshot içinde görünür kılar', () => {
    const store = createStatisticsStore({ records: [], error: null }, {
      getItem: () => null,
      setItem: () => { throw new Error('kota') }
    })
    store.record(sample({ status: 'playing' }))
    expect(store.getSnapshot().error).toContain('kaydedilemedi')
    expect(store.getSnapshot().records[0]?.playCount).toBe(1)
  })
})
