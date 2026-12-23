export type SortMode = 'added' | 'title-asc' | 'title-desc'

export interface QueueItem {
  /** Kuyruk girdisinin unique kimliği; aynı dosya tekrar eklendiğinde yeni ID alır. */
  id: string
  /** Gösterilecek başlık (genellikle uzantısız dosya adı). */
  title: string
  /** Dosya içeriğinden türetilen kalıcı kimlik; favoriler ve sonraki kütüphane özellikleri bunu kullanır. */
  libraryId?: string
  addedAt: number
}

export interface QueueState {
  items: QueueItem[]
  currentId: string | null
  sort: SortMode
  /**
   * Monotonik artan eklenme sayacı. addedAt değerleri items.length'ten değil
   * bu sayaçtan üretilir; böylece çıkarmalardan sonra da eklenme sırası
   * korunur.
   */
  nextAddedAt: number
}

export function createQueueState(sort: SortMode = 'added'): QueueState {
  return { items: [], currentId: null, sort, nextAddedAt: 1 }
}

function compareTitles(a: QueueItem, b: QueueItem): number {
  return a.title.localeCompare(b.title, 'tr')
}

function insertSorted(items: QueueItem[], item: QueueItem, sort: SortMode): void {
  if (sort === 'added') {
    items.push(item)
    return
  }
  let index = items.findIndex((existing) =>
    sort === 'title-asc' ? compareTitles(existing, item) > 0 : compareTitles(existing, item) < 0
  )
  if (index === -1) {
    index = items.length
  }
  items.splice(index, 0, item)
}

export interface AddResult {
  state: QueueState
  /** İlk ekleme sonrası yüklenmesi gereken current item. */
  becameCurrent: QueueItem | null
}

export function addItem(state: QueueState, id: string, title: string, libraryId?: string): AddResult {
  const item: QueueItem = {
    id,
    title,
    addedAt: state.nextAddedAt,
    ...(libraryId ? { libraryId } : {})
  }
  const items = [...state.items]
  insertSorted(items, item, state.sort)

  const firstAdd = state.items.length === 0
  const next: QueueState = {
    items,
    currentId: firstAdd ? id : state.currentId,
    sort: state.sort,
    nextAddedAt: state.nextAddedAt + 1
  }
  return { state: next, becameCurrent: firstAdd ? item : null }
}

export function sortItems(state: QueueState, sort: SortMode): QueueState {
  const items = [...state.items]
  switch (sort) {
    case 'added':
      items.sort((a, b) => a.addedAt - b.addedAt)
      break
    case 'title-asc':
      items.sort(compareTitles)
      break
    case 'title-desc':
      items.sort((a, b) => compareTitles(b, a))
      break
  }
  // Current track ID'si korunur; sıralama oynatma sırasını da değiştirir.
  return { items, currentId: state.currentId, sort, nextAddedAt: state.nextAddedAt }
}

export function indexOfCurrent(state: QueueState): number {
  if (state.currentId === null) {
    return -1
  }
  return state.items.findIndex((item) => item.id === state.currentId)
}

export interface StepResult {
  state: QueueState
  nextItem: QueueItem | null
}

/** Sonraki parça; döngü yok. Son parçada nextItem null. */
export function nextTrack(state: QueueState): StepResult {
  const index = indexOfCurrent(state)
  if (index === -1 || index >= state.items.length - 1) {
    return { state, nextItem: null }
  }
  const nextItem = state.items[index + 1]
  if (!nextItem) {
    return { state, nextItem: null }
  }
  return { state: { ...state, currentId: nextItem.id }, nextItem }
}

/** Önceki parça; döngü yok. İlk parçada nextItem null. */
export function previousTrack(state: QueueState): StepResult {
  const index = indexOfCurrent(state)
  if (index <= 0) {
    return { state, nextItem: null }
  }
  const nextItem = state.items[index - 1]
  if (!nextItem) {
    return { state, nextItem: null }
  }
  return { state: { ...state, currentId: nextItem.id }, nextItem }
}

export function selectItem(state: QueueState, id: string): QueueState {
  if (!state.items.some((item) => item.id === id)) {
    return state
  }
  return { ...state, currentId: id }
}

export function canGoNext(state: QueueState): boolean {
  const index = indexOfCurrent(state)
  return index !== -1 && index < state.items.length - 1
}

export function canGoPrevious(state: QueueState): boolean {
  return indexOfCurrent(state) > 0
}

export interface RemoveResult {
  state: QueueState
  removed: QueueItem | null
  /** currentId değiştiyse yüklenmesi gereken yeni current item; aksi halde null. */
  newCurrent: QueueItem | null
}

export function removeItem(state: QueueState, id: string): RemoveResult {
  const index = state.items.findIndex((item) => item.id === id)
  if (index === -1) {
    return { state, removed: null, newCurrent: null }
  }

  const removed = state.items[index]
  if (!removed) {
    return { state, removed: null, newCurrent: null }
  }

  const items = state.items.filter((item) => item.id !== id)

  if (state.currentId !== id) {
    // Current olmayan satır çıkarılırsa oynatma etkilenmez.
    return { state: { ...state, items }, removed, newCurrent: null }
  }

  // Current track çıkarıldı: aynı indexedeki sonraki parça, yoksa önceki
  // parça current olur. Kuyrukta hiçbir parça kalmazsa currentId null olur.
  const nextSameIndex = items[index] ?? null
  const newCurrent = nextSameIndex ?? (items[index - 1] ?? null)

  return {
    state: { ...state, items, currentId: newCurrent?.id ?? null },
    removed,
    newCurrent
  }
}

/**
 * Arama yalnızca görünür satırları filtreler; asıl kuyruğu, current track'i
 * veya oynatma sırasını değiştirmez. Büyük/küçük harf duyarsız, Türkçe.
 */
export function filterItems(state: QueueState, query: string): QueueItem[] {
  const trimmed = query.trim()
  if (!trimmed) {
    return state.items
  }
  const lower = trimmed.toLocaleLowerCase('tr-TR')
  return state.items.filter((item) => item.title.toLocaleLowerCase('tr-TR').includes(lower))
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
