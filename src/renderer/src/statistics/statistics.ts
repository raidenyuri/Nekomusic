import type { PlaybackStatus } from '../playback/engine'

export const STATISTICS_STORAGE_KEY = 'nekomusic.statistics.v1'
export const MAX_STATISTIC_TITLE_LENGTH = 500
const LIBRARY_ID_PATTERN = /^[a-f0-9]{64}$/
const MAX_SAFE_INTEGER = Number.MAX_SAFE_INTEGER
const MAX_DATE_MS = 8_640_000_000_000_000

export interface ListeningStatistic {
  /** Dosya içeriğinin SHA-256 kimliği; dosya yolu veya geçici kuyruk ID'si değildir. */
  libraryId: string
  title: string
  playCount: number
  listenedMs: number
  lastPlayedAt: number
}

export interface PlaybackSample {
  trackId: string | null
  libraryId: string | null
  title: string
  status: PlaybackStatus
  currentTime: number
  observedAt: number
}

export interface StatisticsTracker {
  records: ListeningStatistic[]
  previous: PlaybackSample | null
}

export interface PlaybackSampleResult {
  tracker: StatisticsTracker
  changed: boolean
  playStarted: boolean
  segmentEnded: boolean
}

export interface ReadStatisticsResult {
  records: ListeningStatistic[]
  error: string | null
}

function normalizeTitle(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

function validTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_DATE_MS
}

function validMetric(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_SAFE_INTEGER
}

function validLibraryId(value: unknown): value is string {
  return typeof value === 'string' && LIBRARY_ID_PATTERN.test(value)
}

function normalizeSample(sample: PlaybackSample): PlaybackSample {
  return {
    trackId: sample.trackId,
    libraryId: validLibraryId(sample.libraryId) ? sample.libraryId : null,
    title: normalizeTitle(sample.title).slice(0, MAX_STATISTIC_TITLE_LENGTH),
    status: sample.status,
    currentTime: validMetric(sample.currentTime) ? sample.currentTime : 0,
    observedAt: validTimestamp(sample.observedAt) ? sample.observedAt : 0
  }
}

export function createStatisticsTracker(records: ListeningStatistic[] = []): StatisticsTracker {
  return { records, previous: null }
}

function updateRecord(
  records: ListeningStatistic[],
  sample: PlaybackSample,
  update: (current: ListeningStatistic | null) => ListeningStatistic | null
): { records: ListeningStatistic[]; changed: boolean } {
  if (!sample.libraryId || !sample.title) {
    return { records, changed: false }
  }
  const index = records.findIndex((record) => record.libraryId === sample.libraryId)
  const current = index >= 0 ? records[index] ?? null : null
  const next = update(current)
  if (!next) {
    return { records, changed: false }
  }
  if (current && index >= 0) {
    const copy = [...records]
    copy[index] = next
    return { records: copy, changed: true }
  }
  return { records: [...records, next], changed: true }
}

function startPlay(records: ListeningStatistic[], sample: PlaybackSample) {
  return updateRecord(records, sample, (current) => ({
    libraryId: sample.libraryId ?? '',
    title: sample.title,
    playCount: current ? Math.min(MAX_SAFE_INTEGER, current.playCount + 1) : 1,
    listenedMs: current?.listenedMs ?? 0,
    lastPlayedAt: Math.max(current?.lastPlayedAt ?? 0, sample.observedAt)
  }))
}

function addListeningTime(
  records: ListeningStatistic[],
  previous: PlaybackSample,
  current: PlaybackSample
) {
  const audioDelta = current.currentTime - previous.currentTime
  const wallSeconds = Math.max(0, current.observedAt - previous.observedAt) / 1000
  // Normal timeupdate ilerlemesini say, ani seek sıçramalarını dinleme diye yazma.
  const maximumPlausibleDelta = Math.max(0.5, wallSeconds * 2)
  if (audioDelta <= 0 || audioDelta > maximumPlausibleDelta) {
    return { records, changed: false }
  }
  const deltaMs = Math.round(audioDelta * 1000)
  if (deltaMs <= 0) {
    return { records, changed: false }
  }
  return updateRecord(records, current, (existing) => ({
    libraryId: current.libraryId ?? '',
    title: current.title,
    playCount: existing?.playCount ?? 1,
    listenedMs: Math.min(MAX_SAFE_INTEGER, (existing?.listenedMs ?? 0) + deltaMs),
    lastPlayedAt: existing?.lastPlayedAt ?? previous.observedAt
  }))
}

/**
 * Gerçek engine durumlarından istatistik üretir. Pause/resume yeni çalma sayılmaz;
 * ready/ended sonrası yeni oynatma sayılır. Süre yalnızca ardışık playing
 * örneklerindeki pozitif ve makul currentTime ilerlemesinden eklenir.
 */
export function recordPlaybackSample(
  tracker: StatisticsTracker,
  input: PlaybackSample
): PlaybackSampleResult {
  const current = normalizeSample(input)
  const previous = tracker.previous
  const sameIdentity = Boolean(
    previous &&
    current.trackId !== null &&
    previous.trackId === current.trackId &&
    previous.libraryId !== null &&
    previous.libraryId === current.libraryId
  )
  const continuing = current.status === 'playing' && previous?.status === 'playing' && sameIdentity
  const resuming = current.status === 'playing' && previous?.status === 'paused' && sameIdentity
  let records = tracker.records
  let changed = false
  let playStarted = false

  if (current.status === 'playing' && !continuing && !resuming) {
    const result = startPlay(records, current)
    records = result.records
    changed = result.changed
    playStarted = result.changed
  } else if (continuing && previous) {
    const result = addListeningTime(records, previous, current)
    records = result.records
    changed = result.changed
  }

  const segmentEnded = Boolean(
    previous?.status === 'playing' &&
    (current.status !== 'playing' || !sameIdentity)
  )
  return {
    tracker: { records, previous: current },
    changed,
    playStarted,
    segmentEnded
  }
}

function sanitizeRecords(value: unknown): { records: ListeningStatistic[]; skipped: boolean } {
  if (!Array.isArray(value)) {
    return { records: [], skipped: true }
  }
  const records: ListeningStatistic[] = []
  const ids = new Set<string>()
  let skipped = false
  for (const entry of value as unknown[]) {
    if (typeof entry !== 'object' || entry === null) {
      skipped = true
      continue
    }
    const candidate = entry as Record<string, unknown>
    const libraryId = candidate.libraryId
    const title = typeof candidate.title === 'string' ? normalizeTitle(candidate.title) : ''
    const playCount = candidate.playCount
    const listenedMs = candidate.listenedMs
    const lastPlayedAt = candidate.lastPlayedAt
    if (
      !validLibraryId(libraryId) ||
      !title ||
      title.length > MAX_STATISTIC_TITLE_LENGTH ||
      typeof playCount !== 'number' ||
      !Number.isSafeInteger(playCount) ||
      playCount < 0 ||
      !validMetric(listenedMs) ||
      !validTimestamp(lastPlayedAt) ||
      ids.has(libraryId)
    ) {
      skipped = true
      continue
    }
    ids.add(libraryId)
    records.push({
      libraryId,
      title,
      playCount,
      listenedMs,
      lastPlayedAt
    })
  }
  return { records, skipped }
}

export function readStatistics(storage?: Pick<Storage, 'getItem'>): ReadStatisticsResult {
  try {
    const target = storage ?? window.localStorage
    const raw = target.getItem(STATISTICS_STORAGE_KEY)
    if (raw === null) {
      return { records: [], error: null }
    }
    const sanitized = sanitizeRecords(JSON.parse(raw) as unknown)
    return {
      records: sanitized.records,
      error: sanitized.skipped ? 'Bazı dinleme istatistikleri okunamadı ve geçersiz kayıtlar atlandı.' : null
    }
  } catch {
    return { records: [], error: 'Dinleme istatistikleri okunamadı; yeni bir kayıt başlatıldı.' }
  }
}

export function writeStatistics(
  records: readonly ListeningStatistic[],
  storage?: Pick<Storage, 'setItem'>
): string | null {
  try {
    const target = storage ?? window.localStorage
    target.setItem(STATISTICS_STORAGE_KEY, JSON.stringify(records))
    return null
  } catch {
    return 'Dinleme istatistikleri kalıcı olarak kaydedilemedi; değişiklikler yalnızca bu oturumda geçerli.'
  }
}

export interface StatisticsStoreSnapshot {
  records: ListeningStatistic[]
  error: string | null
}

export interface StatisticsStore {
  subscribe(listener: () => void): () => void
  getSnapshot(): StatisticsStoreSnapshot
  record(sample: PlaybackSample): void
  flush(): void
}

/** React useSyncExternalStore ile kullanılan küçük, bağımsız istatistik store'u. */
export function createStatisticsStore(
  initial: ReadStatisticsResult,
  storage?: Pick<Storage, 'getItem' | 'setItem'>
): StatisticsStore {
  let tracker = createStatisticsTracker(initial.records)
  let snapshot: StatisticsStoreSnapshot = { records: initial.records, error: initial.error }
  let lastWriteAt = 0
  let dirty = false
  const listeners = new Set<() => void>()

  function updateSnapshot(records: ListeningStatistic[], error: string | null): void {
    if (snapshot.records === records && snapshot.error === error) {
      return
    }
    snapshot = { records, error }
    for (const listener of [...listeners]) {
      listener()
    }
  }

  function persist(observedAt: number): void {
    const error = writeStatistics(tracker.records, storage)
    lastWriteAt = observedAt
    if (error === null) {
      dirty = false
    }
    updateSnapshot(tracker.records, error)
  }

  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    getSnapshot(): StatisticsStoreSnapshot {
      return snapshot
    },

    record(sample: PlaybackSample): void {
      const result = recordPlaybackSample(tracker, sample)
      tracker = result.tracker
      dirty = dirty || result.changed
      const shouldWrite = dirty && (
        result.playStarted ||
        result.segmentEnded ||
        (result.changed && sample.observedAt - lastWriteAt >= 5000)
      )
      if (shouldWrite) {
        persist(sample.observedAt)
      } else if (result.changed) {
        updateSnapshot(tracker.records, snapshot.error)
      }
    },

    flush(): void {
      if (dirty) {
        persist(Date.now())
      }
    }
  }
}
