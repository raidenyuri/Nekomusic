import type { RepeatMode } from '../settings/settings'

export type SortMode = 'added' | 'title-asc' | 'title-desc'

export interface QueueItem {
  /** Kitaplık girdisinin unique kimliği; aynı dosya tekrar eklendiğinde yeni ID alır. */
  id: string
  /** Gösterilecek başlık (genellikle uzantısız dosya adı). */
  title: string
  /** Dosya içeriğinden türetilen kalıcı kimlik; favoriler ve çalma listeleri bunu kullanır. */
  libraryId?: string
  /** Yalnız bu oturumun blob URL'si; persistQueue DTO temizliğinde çıkarılır. */
  coverUrl?: string
  addedAt: number
  /** false ise kayıt ortak kitaplıkta kalır fakat aktif çalma kuyruğunda değildir. */
  inQueue?: boolean
}

export interface QueueState {
  /** Aktif kuyruk ile kitaplıkta kalan kayıtların birleşik koleksiyonu. */
  items: QueueItem[]
  currentId: string | null
  sort: SortMode
  /** Monotonik artan eklenme sayacı; çıkarmalar bu sayacı geri almaz. */
  nextAddedAt: number
}

export function createQueueState(sort: SortMode = 'added'): QueueState {
  return { items: [], currentId: null, sort, nextAddedAt: 1 }
}

export function isItemInQueue(item: QueueItem): boolean {
  return item.inQueue !== false
}

/** Oynatma ve Kuyruk ekranının kullandığı aktif sıra. */
export function getQueueItems(state: QueueState): QueueItem[] {
  return state.items.filter(isItemInQueue)
}

function compareTitles(a: QueueItem, b: QueueItem): number {
  return a.title.localeCompare(b.title, 'tr')
}

function insertSorted(items: QueueItem[], item: QueueItem, sort: SortMode): void {
  if (sort === 'added') {
    items.push(item)
    return
  }
  const insertBefore = items.filter(isItemInQueue).find((existing) =>
    sort === 'title-asc' ? compareTitles(existing, item) > 0 : compareTitles(existing, item) < 0
  )
  if (!insertBefore) {
    items.push(item)
    return
  }
  const index = items.findIndex((existing) => existing.id === insertBefore.id)
  items.splice(index, 0, item)
}

export interface AddResult {
  state: QueueState
  /** Aktif kuyruktaki ilk ekleme sonrası yüklenmesi gereken current item. */
  becameCurrent: QueueItem | null
}

export function addItem(state: QueueState, id: string, title: string, libraryId?: string): AddResult {
  const item: QueueItem = {
    id,
    title,
    addedAt: state.nextAddedAt,
    inQueue: true,
    ...(libraryId ? { libraryId } : {})
  }
  const items = [...state.items]
  insertSorted(items, item, state.sort)

  const firstAdd = getQueueItems(state).length === 0
  const next: QueueState = {
    items,
    currentId: firstAdd ? id : state.currentId,
    sort: state.sort,
    nextAddedAt: state.nextAddedAt + 1
  }
  return { state: next, becameCurrent: firstAdd ? item : null }
}

export function sortItems(state: QueueState, sort: SortMode): QueueState {
  const active = getQueueItems(state)
  switch (sort) {
    case 'added':
      active.sort((a, b) => a.addedAt - b.addedAt)
      break
    case 'title-asc':
      active.sort(compareTitles)
      break
    case 'title-desc':
      active.sort((a, b) => compareTitles(b, a))
      break
  }
  let activeIndex = 0
  const items = state.items.map((item) => isItemInQueue(item) ? active[activeIndex++]! : item)
  return { ...state, items, sort }
}

export function indexOfCurrent(state: QueueState): number {
  if (state.currentId === null) {
    return -1
  }
  return getQueueItems(state).findIndex((item) => item.id === state.currentId)
}

export interface StepResult {
  state: QueueState
  nextItem: QueueItem | null
}

/** Sonraki parça. `all` sonda başa sarar; `one` manuel adımda off sayılır. */
export function nextTrack(state: QueueState, repeat: RepeatMode = 'off'): StepResult {
  const items = getQueueItems(state)
  const index = indexOfCurrent(state)
  if (index === -1 || items.length === 0) {
    return { state, nextItem: null }
  }
  if (index >= items.length - 1) {
    if (repeat !== 'all') {
      return { state, nextItem: null }
    }
    const first = items[0]
    return first
      ? { state: { ...state, currentId: first.id }, nextItem: first }
      : { state, nextItem: null }
  }
  const nextItem = items[index + 1]
  if (!nextItem) {
    return { state, nextItem: null }
  }
  return { state: { ...state, currentId: nextItem.id }, nextItem }
}

/** Önceki parça. `all` başta sona sarar; `one` manuel adımda off sayılır. */
export function previousTrack(state: QueueState, repeat: RepeatMode = 'off'): StepResult {
  const items = getQueueItems(state)
  const index = indexOfCurrent(state)
  if (index === -1 || items.length === 0) {
    return { state, nextItem: null }
  }
  if (index === 0) {
    if (repeat !== 'all') {
      return { state, nextItem: null }
    }
    const last = items[items.length - 1]
    return last
      ? { state: { ...state, currentId: last.id }, nextItem: last }
      : { state, nextItem: null }
  }
  const nextItem = items[index - 1]
  if (!nextItem) {
    return { state, nextItem: null }
  }
  return { state: { ...state, currentId: nextItem.id }, nextItem }
}

export function selectItem(state: QueueState, id: string): QueueState {
  if (!getQueueItems(state).some((item) => item.id === id)) {
    return state
  }
  return { ...state, currentId: id }
}

export function canGoNext(state: QueueState, repeat: RepeatMode = 'off'): boolean {
  const items = getQueueItems(state)
  const index = indexOfCurrent(state)
  return index !== -1 && items.length > 0 && (index < items.length - 1 || repeat === 'all')
}

export function canGoPrevious(state: QueueState, repeat: RepeatMode = 'off'): boolean {
  const items = getQueueItems(state)
  const index = indexOfCurrent(state)
  return index > 0 || (index === 0 && items.length > 0 && repeat === 'all')
}

export interface RemoveResult {
  state: QueueState
  removed: QueueItem | null
  /** currentId değiştiyse yüklenmesi gereken yeni current item; aksi halde null. */
  newCurrent: QueueItem | null
}

/** Kaydı kitaplıktan kalıcı olarak siler. Normal kullanıcı akışı removeFromQueue kullanır. */
export function removeItem(state: QueueState, id: string): RemoveResult {
  const index = state.items.findIndex((item) => item.id === id)
  const removed = state.items[index]
  if (index === -1 || !removed) {
    return { state, removed: null, newCurrent: null }
  }

  const activeBefore = getQueueItems(state)
  const activeIndex = activeBefore.findIndex((item) => item.id === id)
  const items = state.items.filter((item) => item.id !== id)
  if (state.currentId !== id || activeIndex === -1) {
    return { state: { ...state, items }, removed, newCurrent: null }
  }

  const remaining = items.filter(isItemInQueue)
  const newCurrent = remaining[Math.min(activeIndex, remaining.length - 1)] ?? null
  return {
    state: { ...state, items, currentId: newCurrent?.id ?? null },
    removed,
    newCurrent
  }
}

/** Şarkıyı yalnız aktif kuyruktan çıkarır; ortak kitaplık kaydını ve sesini korur. */
export function removeFromQueue(state: QueueState, id: string): RemoveResult {
  const removed = state.items.find((item) => item.id === id && isItemInQueue(item))
  if (!removed) {
    return { state, removed: null, newCurrent: null }
  }

  const activeBefore = getQueueItems(state)
  const activeIndex = activeBefore.findIndex((item) => item.id === id)
  const items = state.items.map((item) => item.id === id ? { ...item, inQueue: false } : item)
  if (state.currentId !== id) {
    return { state: { ...state, items }, removed, newCurrent: null }
  }

  const remaining = items.filter(isItemInQueue)
  const newCurrent = remaining[Math.min(activeIndex, remaining.length - 1)] ?? null
  return {
    state: { ...state, items, currentId: newCurrent?.id ?? null },
    removed,
    newCurrent
  }
}

/** Kitaplık kaydını aktif kuyruğa ekler; zaten kuyruksa no-op. */
export function ensureItemInQueue(state: QueueState, id: string): QueueState {
  const existing = state.items.find((item) => item.id === id)
  if (!existing || isItemInQueue(existing)) {
    return state
  }
  const items = state.items.filter((item) => item.id !== id)
  const activated: QueueItem = { ...existing, inQueue: true, addedAt: state.nextAddedAt }
  insertSorted(items, activated, state.sort)
  return { ...state, items, nextAddedAt: state.nextAddedAt + 1 }
}

export function addItemsToQueue(state: QueueState, ids: readonly string[]): QueueState {
  let next = state
  for (const id of ids) {
    next = ensureItemInQueue(next, id)
  }
  return next
}

/** Aktif kuyruğu verilen kitaplık sırasıyla değiştirir; diğer kayıtları silmez. */
export function replaceQueueItems(state: QueueState, ids: readonly string[]): QueueState {
  const uniqueIds = [...new Set(ids)]
  const selected = uniqueIds.map((id) => state.items.find((item) => item.id === id)).filter((item): item is QueueItem => Boolean(item))
  const selectedIds = new Set(selected.map((item) => item.id))
  let nextAddedAt = state.nextAddedAt
  const active = selected.map((item) => ({ ...item, inQueue: true, addedAt: nextAddedAt++ }))
  const inactive = state.items
    .filter((item) => !selectedIds.has(item.id))
    .map((item) => ({ ...item, inQueue: false }))
  return {
    items: [...active, ...inactive],
    currentId: active[0]?.id ?? null,
    sort: 'added',
    nextAddedAt
  }
}

/** Aktif sıradaki bir kaydı hedef indekse taşır ve manuel sıraya geçer. */
export function moveItem(state: QueueState, id: string, targetIndex: number): QueueState {
  const active = getQueueItems(state)
  const fromIndex = active.findIndex((item) => item.id === id)
  if (fromIndex === -1 || targetIndex < 0 || targetIndex >= active.length || targetIndex === fromIndex) {
    return state
  }
  const moving = active[fromIndex]!
  const target = active[targetIndex]!
  const items = state.items.filter((item) => item.id !== id)
  const targetGlobalIndex = items.findIndex((item) => item.id === target.id)
  const insertIndex = targetGlobalIndex + (fromIndex < targetIndex ? 1 : 0)
  items.splice(insertIndex, 0, moving)
  return { ...state, items, sort: 'added' }
}

export function moveItemBy(state: QueueState, id: string, offset: number): QueueState {
  const active = getQueueItems(state)
  const fromIndex = active.findIndex((item) => item.id === id)
  return fromIndex === -1 ? state : moveItem(state, id, fromIndex + offset)
}

/** Arama yalnızca aktif kuyruğun görünümünü filtreler. */
export function filterItems(state: QueueState, query: string): QueueItem[] {
  const items = getQueueItems(state)
  const trimmed = query.trim()
  if (!trimmed) {
    return items
  }
  const lower = trimmed.toLocaleLowerCase('tr-TR')
  return items.filter((item) => item.title.toLocaleLowerCase('tr-TR').includes(lower))
}

let idCounter = 0

/** Test edilebilir unique ID üretimi. */
export function createQueueItemId(): string {
  idCounter += 1
  return `q-${idCounter}-${Date.now().toString(36)}`
}

export function resetQueueItemIdCounterForTests(): void {
  idCounter = 0
}
