export type QueueSortMode = 'added' | 'title-asc' | 'title-desc'

export interface QueueItemDto {
  id: string
  title: string
  libraryId?: string
  addedAt: number
  /** false ise şarkı ortak kitaplıkta kalır fakat aktif çalma kuyruğunda değildir. Eski kayıtlarda undefined = true. */
  inQueue?: boolean
}

export interface QueueStateDto {
  /** Aktif kuyruk ve yalnızca kitaplıkta kalan şarkıların birleşik kaydı. */
  items: QueueItemDto[]
  currentId: string | null
  sort: QueueSortMode
  nextAddedAt: number
}

export interface QueueSyncFile {
  id: string
  bytes: Uint8Array
}

export interface QueueLoadResult {
  state: QueueStateDto
  error: string | null
}

/** Renderer'a path veya dosya sistemi erişimi açmayan typed köprü. */
export interface NekoQueueApi {
  load: () => Promise<QueueLoadResult>
  read: (id: string) => Promise<Uint8Array | null>
  sync: (state: QueueStateDto, files: QueueSyncFile[]) => Promise<boolean>
  clear: () => Promise<boolean>
}

export const MAX_PERSISTED_QUEUE_ITEMS = 5000

export function createEmptyQueueStateDto(): QueueStateDto {
  return { items: [], currentId: null, sort: 'added', nextAddedAt: 1 }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isValidQueueItemId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(value)
}

export function isValidLibraryId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
}

export function parseQueueItemDto(value: unknown): QueueItemDto | null {
  if (!isRecord(value) || !isValidQueueItemId(value.id)) {
    return null
  }
  if (typeof value.title !== 'string' || value.title.trim().length === 0 || value.title.length > 512) {
    return null
  }
  if (typeof value.addedAt !== 'number' || !Number.isSafeInteger(value.addedAt) || value.addedAt <= 0) {
    return null
  }
  if (value.libraryId !== undefined && !isValidLibraryId(value.libraryId)) {
    return null
  }
  if (value.inQueue !== undefined && typeof value.inQueue !== 'boolean') {
    return null
  }
  return {
    id: value.id,
    title: value.title,
    addedAt: value.addedAt,
    ...(value.libraryId !== undefined ? { libraryId: value.libraryId as string } : {}),
    ...(value.inQueue !== undefined ? { inQueue: value.inQueue as boolean } : {})
  }
}

/** Main'e gelen IPC ve main'den gelen restore verisi için ortak sıkı doğrulama. */
export function parseQueueStateDto(value: unknown): QueueStateDto | null {
  if (!isRecord(value) || !Array.isArray(value.items) || value.items.length > MAX_PERSISTED_QUEUE_ITEMS) {
    return null
  }
  const items: QueueItemDto[] = []
  const ids = new Set<string>()
  for (const candidate of value.items) {
    const item = parseQueueItemDto(candidate)
    if (!item || ids.has(item.id)) {
      return null
    }
    ids.add(item.id)
    items.push(item)
  }

  if (value.sort !== 'added' && value.sort !== 'title-asc' && value.sort !== 'title-desc') {
    return null
  }
  if (value.currentId !== null && (typeof value.currentId !== 'string' || !ids.has(value.currentId))) {
    return null
  }
  const currentItem = value.currentId === null
    ? null
    : items.find((item) => item.id === value.currentId) ?? null
  if (currentItem?.inQueue === false) {
    return null
  }
  if (typeof value.nextAddedAt !== 'number' || !Number.isSafeInteger(value.nextAddedAt) || value.nextAddedAt <= 0) {
    return null
  }
  const maxAddedAt = items.reduce((maximum, item) => Math.max(maximum, item.addedAt), 0)
  if (value.nextAddedAt <= maxAddedAt) {
    return null
  }

  return {
    items,
    currentId: value.currentId as string | null,
    sort: value.sort,
    nextAddedAt: value.nextAddedAt
  }
}
