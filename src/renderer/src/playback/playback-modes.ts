import type { QueueItem } from '../queue/queue'
import type { RepeatMode } from '../settings/settings'

/** Current'ı ilk tutarak diğer kuyruk ID'lerinden Fisher-Yates sırası üretir. */
export function createShuffleOrder(
  items: readonly QueueItem[],
  currentId: string | null,
  random: () => number = Math.random
): string[] {
  const hasCurrent = currentId !== null && items.some((item) => item.id === currentId)
  const rest = items
    .map((item) => item.id)
    .filter((id) => !hasCurrent || id !== currentId)

  for (let index = rest.length - 1; index > 0; index -= 1) {
    const sample = random()
    const normalized = Number.isFinite(sample)
      ? Math.min(1 - Number.EPSILON, Math.max(0, sample))
      : 0
    const other = Math.floor(normalized * (index + 1))
    const temporary = rest[index]
    rest[index] = rest[other]
    rest[other] = temporary
  }

  return hasCurrent && currentId !== null ? [currentId, ...rest] : rest
}

function hasSameItemOrder(items: readonly QueueItem[], ids: readonly string[]): boolean {
  return items.length === ids.length && items.every((item, index) => item.id === ids[index])
}

/**
 * Görünür kuyruğu değiştirmeden karışık oynatma sırasını tutar.
 * Kayıt ID sırası değişirse sıra yeniden kurulur. Aktif kayıt filtresi gibi
 * aynı ID sırasını taşıyan yeni diziler mevcut sırayı ve konumu korur.
 */
export class ShuffleOrder {
  private itemIds: string[] = []
  private currentId: string | null = null
  private ids: string[] = []
  private position = -1

  constructor(private readonly random: () => number = Math.random) {}

  reset(): void {
    this.itemIds = []
    this.currentId = null
    this.ids = []
    this.position = -1
  }

  getOrder(): string[] {
    return [...this.ids]
  }

  private rebuild(items: readonly QueueItem[], currentId: string | null): void {
    this.itemIds = items.map((item) => item.id)
    this.currentId = currentId
    this.ids = createShuffleOrder(items, currentId, this.random)
    this.position = currentId === null ? -1 : this.ids.indexOf(currentId)
  }

  /** Kuyruk/mod olayı sırasında sırayı günceller; panel render'ı bunu çağırmaz. */
  sync(items: readonly QueueItem[], currentId: string | null): void {
    const sameItems = hasSameItemOrder(items, this.itemIds)
    if (sameItems && this.currentId === currentId) {
      return
    }
    if (sameItems && currentId !== null && this.ids.includes(currentId)) {
      this.currentId = currentId
      this.position = this.ids.indexOf(currentId)
      return
    }
    this.rebuild(items, currentId)
  }

  private canStep(direction: 1 | -1, repeat: RepeatMode): boolean {
    if (this.position < 0 || this.ids.length === 0) {
      return false
    }
    const target = this.position + direction
    return (target >= 0 && target < this.ids.length) || repeat === 'all'
  }

  private step(items: readonly QueueItem[], direction: 1 | -1, repeat: RepeatMode): QueueItem | null {
    if (!this.canStep(direction, repeat)) {
      return null
    }
    const target = (this.position + direction + this.ids.length) % this.ids.length
    const id = this.ids[target]
    const item = items.find((candidate) => candidate.id === id)
    if (!item || id === undefined) {
      return null
    }
    this.position = target
    this.currentId = id
    return item
  }

  private peekCanStep(
    items: readonly QueueItem[],
    currentId: string | null,
    direction: 1 | -1,
    repeat: RepeatMode
  ): boolean {
    if (!hasSameItemOrder(items, this.itemIds) || currentId === null || this.ids.length === 0) {
      return false
    }
    const position = this.ids.indexOf(currentId)
    if (position < 0) {
      return false
    }
    const target = position + direction
    return (target >= 0 && target < this.ids.length) || repeat === 'all'
  }

  /** Render sırasında durum değiştirmeden mevcut senkron sırayı okur. */
  peekCanNext(items: readonly QueueItem[], currentId: string | null, repeat: RepeatMode): boolean {
    return this.peekCanStep(items, currentId, 1, repeat)
  }

  peekCanPrevious(items: readonly QueueItem[], currentId: string | null, repeat: RepeatMode): boolean {
    return this.peekCanStep(items, currentId, -1, repeat)
  }

  canNext(items: readonly QueueItem[], currentId: string | null, repeat: RepeatMode): boolean {
    this.sync(items, currentId)
    return this.canStep(1, repeat)
  }

  canPrevious(items: readonly QueueItem[], currentId: string | null, repeat: RepeatMode): boolean {
    this.sync(items, currentId)
    return this.canStep(-1, repeat)
  }

  next(items: readonly QueueItem[], currentId: string | null, repeat: RepeatMode): QueueItem | null {
    this.sync(items, currentId)
    return this.step(items, 1, repeat)
  }

  previous(items: readonly QueueItem[], currentId: string | null, repeat: RepeatMode): QueueItem | null {
    this.sync(items, currentId)
    return this.step(items, -1, repeat)
  }
}
