import { describe, expect, it } from 'vitest'
import { createShuffleOrder, ShuffleOrder } from '@renderer/playback/playback-modes'
import {
  addItem,
  canGoNext,
  canGoPrevious,
  createQueueState,
  nextTrack,
  previousTrack,
  selectItem,
  type QueueItem
} from '@renderer/queue/queue'
import { nextRepeatMode } from '@renderer/settings/settings'

const ITEMS: QueueItem[] = [
  { id: 'a', title: 'A', addedAt: 1 },
  { id: 'b', title: 'B', addedAt: 2 },
  { id: 'c', title: 'C', addedAt: 3 },
  { id: 'd', title: 'D', addedAt: 4 }
]

function filledQueue() {
  let queue = createQueueState()
  queue = addItem(queue, 'a', 'A').state
  queue = addItem(queue, 'b', 'B').state
  queue = addItem(queue, 'c', 'C').state
  return queue
}

describe('karışık oynatma sırası', () => {
  it('current ilk kalır, diğer ID’ler deterministik biçimde ve girdi değiştirilmeden karışır', () => {
    const snapshot = ITEMS.map((item) => ({ ...item }))
    expect(createShuffleOrder(ITEMS, 'a', () => 0)).toEqual(['a', 'c', 'd', 'b'])
    expect(ITEMS).toEqual(snapshot)
    expect(createShuffleOrder(ITEMS, null, () => 0)).toHaveLength(4)
    expect(createShuffleOrder(ITEMS, 'yok', () => Number.NaN)).toHaveLength(4)
  })

  it('next ve previous aynı karışık sıra üzerinde çalışır, off sınırda durur', () => {
    const shuffle = new ShuffleOrder(() => 0)
    expect(shuffle.canPrevious(ITEMS, 'a', 'off')).toBe(false)
    expect(shuffle.getOrder()).toEqual(['a', 'c', 'd', 'b'])
    expect(shuffle.canNext(ITEMS, 'a', 'off')).toBe(true)

    expect(shuffle.next(ITEMS, 'a', 'off')?.id).toBe('c')
    expect(shuffle.next(ITEMS, 'c', 'off')?.id).toBe('d')
    expect(shuffle.next(ITEMS, 'd', 'off')?.id).toBe('b')
    expect(shuffle.next(ITEMS, 'b', 'off')).toBeNull()
    expect(shuffle.previous(ITEMS, 'b', 'off')?.id).toBe('d')
    expect(shuffle.previous(ITEMS, 'd', 'off')?.id).toBe('c')
    expect(shuffle.previous(ITEMS, 'c', 'off')?.id).toBe('a')
    expect(shuffle.previous(ITEMS, 'a', 'off')).toBeNull()
  })

  it('repeat all iki yönde de sarar', () => {
    const shuffle = new ShuffleOrder(() => 0)
    expect(shuffle.previous(ITEMS, 'a', 'all')?.id).toBe('b')
    expect(shuffle.next(ITEMS, 'b', 'all')?.id).toBe('a')
    expect(shuffle.canPrevious(ITEMS, 'a', 'all')).toBe(true)
    expect(shuffle.canNext(ITEMS, 'b', 'all')).toBe(true)
  })

  it('elle current seçimi aynı karışık sıra içindeki konumu taşır', () => {
    const shuffle = new ShuffleOrder(() => 0)
    expect(shuffle.canNext(ITEMS, 'a', 'off')).toBe(true)
    expect(shuffle.canNext(ITEMS, 'd', 'off')).toBe(true)
    expect(shuffle.previous(ITEMS, 'd', 'off')?.id).toBe('c')
    expect(shuffle.next(ITEMS, 'c', 'off')?.id).toBe('d')
  })

  it('kuyruk ID sırası değişirse yeni ID dahil sıra yeniden kurulur', () => {
    const shuffle = new ShuffleOrder(() => 0)
    shuffle.canNext(ITEMS, 'a', 'off')
    const expanded = [...ITEMS, { id: 'e', title: 'E', addedAt: 5 }]
    expect(shuffle.canNext(expanded, 'a', 'off')).toBe(true)
    expect(shuffle.getOrder()).toEqual(['a', 'c', 'd', 'e', 'b'])
  })

  it('tek parçalık kuyrukta yalnız repeat all aynı parçayı yeniden seçer', () => {
    const single = [ITEMS[0]]
    const shuffle = new ShuffleOrder(() => 0)
    expect(shuffle.next(single, 'a', 'off')).toBeNull()
    expect(shuffle.canNext(single, 'a', 'all')).toBe(true)
    expect(shuffle.next(single, 'a', 'all')?.id).toBe('a')
    expect(shuffle.previous(single, 'a', 'all')?.id).toBe('a')
  })

  it('aktif kayıt filtresi yeni dizi ürettiğinde karışık sırayı ve konumu korur', () => {
    const shuffle = new ShuffleOrder(() => 0)
    shuffle.sync(ITEMS, 'a')
    const order = shuffle.getOrder()
    const derived = ITEMS.map((item) => ({ ...item }))
    expect(shuffle.peekCanNext(derived, 'a', 'off')).toBe(true)
    expect(shuffle.next(derived, 'a', 'off')?.id).toBe('c')
    expect(shuffle.previous(ITEMS.map((item) => ({ ...item })), 'c', 'off')?.id).toBe('a')
    expect(shuffle.getOrder()).toEqual(order)
  })

  it('panel peek okuması sırayı değiştirmez ve kayıt ID sırasını karşılaştırır', () => {
    const shuffle = new ShuffleOrder(() => 0)
    expect(shuffle.peekCanNext(ITEMS, 'a', 'off')).toBe(false)
    shuffle.sync(ITEMS, 'a')
    const order = shuffle.getOrder()
    expect(shuffle.peekCanNext(ITEMS, 'a', 'off')).toBe(true)
    expect(shuffle.peekCanPrevious(ITEMS, 'a', 'off')).toBe(false)
    expect(shuffle.peekCanPrevious(ITEMS, 'a', 'all')).toBe(true)
    expect(shuffle.peekCanNext(ITEMS, 'c', 'off')).toBe(true)
    expect(shuffle.getOrder()).toEqual(order)
    expect(shuffle.peekCanNext([...ITEMS], 'a', 'off')).toBe(true)
    expect(shuffle.peekCanNext([...ITEMS].reverse(), 'a', 'off')).toBe(false)
    expect(shuffle.getOrder()).toEqual(order)
  })
})

describe('lineer kuyrukta tekrar modu', () => {
  it('off ve one manuel sınırda durur, all iki yönde sarar', () => {
    const last = selectItem(filledQueue(), 'c')
    expect(nextTrack(last).nextItem).toBeNull()
    expect(nextTrack(last, 'one').nextItem).toBeNull()
    expect(nextTrack(last, 'all').nextItem?.id).toBe('a')
    expect(canGoNext(last, 'off')).toBe(false)
    expect(canGoNext(last, 'all')).toBe(true)

    const first = selectItem(filledQueue(), 'a')
    expect(previousTrack(first).nextItem).toBeNull()
    expect(previousTrack(first, 'one').nextItem).toBeNull()
    expect(previousTrack(first, 'all').nextItem?.id).toBe('c')
    expect(canGoPrevious(first, 'off')).toBe(false)
    expect(canGoPrevious(first, 'all')).toBe(true)
  })

  it('mod düğmesi off → all → one → off döngüsünü izler', () => {
    expect(nextRepeatMode('off')).toBe('all')
    expect(nextRepeatMode('all')).toBe('one')
    expect(nextRepeatMode('one')).toBe('off')
  })
})
