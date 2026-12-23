import { describe, expect, it } from 'vitest'
import {
  addItem,
  canGoNext,
  canGoPrevious,
  createQueueState,
  filterItems,
  indexOfCurrent,
  nextTrack,
  previousTrack,
  removeItem,
  selectItem,
  sortItems
} from '@renderer/queue/queue'

function titles(items: { title: string }[]): string[] {
  return items.map((item) => item.title)
}

describe('Queue: ekleme', () => {
  it('ilk ekleme current track olur', () => {
    const queue = createQueueState()
    const result = addItem(queue, 'a', 'Sarkı A')
    expect(result.becameCurrent?.id).toBe('a')
    expect(result.state.currentId).toBe('a')
    expect(result.state.items).toHaveLength(1)
  })

  it('sonraki eklemeler current track i değiştirmez', () => {
    let queue = createQueueState()
    queue = addItem(queue, 'a', 'Sarkı A').state
    const result = addItem(queue, 'b', 'Sarkı B')
    expect(result.becameCurrent).toBeNull()
    expect(result.state.currentId).toBe('a')
    expect(result.state.items).toHaveLength(2)
  })

  it('aynı dosya tekrar eklenebilir; her ekleme unique ID alır', () => {
    let queue = createQueueState()
    const first = addItem(queue, 'x', 'Sarkı A')
    queue = first.state
    const second = addItem(queue, 'y', 'Sarkı A')
    expect(second.state.items).toHaveLength(2)
    expect(second.state.items[0]?.id).not.toBe(second.state.items[1]?.id)
    expect(second.state.currentId).toBe('x')
  })
})

describe('Queue: sıralama', () => {
  function filledQueue() {
    let queue = createQueueState()
    queue = addItem(queue, 'a', 'Zeynep').state
    queue = addItem(queue, 'b', 'Ahmet').state
    queue = addItem(queue, 'c', 'Murat').state
    return queue
  }

  it('eklenme sırası', () => {
    const queue = sortItems(filledQueue(), 'added')
    expect(titles(queue.items)).toEqual(['Zeynep', 'Ahmet', 'Murat'])
  })

  it('ada göre A-Z ve Z-A; current ID korunur', () => {
    const asc = sortItems(filledQueue(), 'title-asc')
    expect(titles(asc.items)).toEqual(['Ahmet', 'Murat', 'Zeynep'])
    expect(asc.currentId).toBe('a')

    const desc = sortItems(filledQueue(), 'title-desc')
    expect(titles(desc.items)).toEqual(['Zeynep', 'Murat', 'Ahmet'])
    expect(desc.currentId).toBe('a')
  })

  it('yeni dosya eklenirken seçilmiş sıralama kuralı korunur', () => {
    let queue = sortItems(filledQueue(), 'title-asc')
    queue = addItem(queue, 'd', 'Burak').state
    expect(titles(queue.items)).toEqual(['Ahmet', 'Burak', 'Murat', 'Zeynep'])

    let desc = sortItems(filledQueue(), 'title-desc')
    desc = addItem(desc, 'd', 'Burak').state
    expect(titles(desc.items)).toEqual(['Zeynep', 'Murat', 'Burak', 'Ahmet'])
  })

  it('Türkçe locale ile sıralama', () => {
    let queue = createQueueState()
    queue = addItem(queue, 'a', 'İstanbul').state
    queue = addItem(queue, 'b', 'Izgara').state
    queue = addItem(queue, 'c', 'ımık').state
    // tr-TR collation: 'ı' harfi 'I' ile aynı primary harftir; 'İ' ise
    // 'i' harfinin büyük halidir ve alfabede daha sonra gelir.
    const asc = sortItems(queue, 'title-asc')
    expect(titles(asc.items)).toEqual(['ımık', 'Izgara', 'İstanbul'])
  })
})

describe('Queue: arama', () => {
  it('yalnızca görünümü filtreler; kuyruk, current ve sıra değişmez', () => {
    let queue = createQueueState()
    queue = addItem(queue, 'a', 'Ahmet Şarkı').state
    queue = addItem(queue, 'b', 'Burak Şarkı').state
    queue = addItem(queue, 'c', 'Ceylan Şarkı').state

    const filtered = filterItems(queue, 'burak')
    expect(filtered.map((item) => item.id)).toEqual(['b'])
    // Asıl kuyruk etkilenmez:
    expect(queue.items).toHaveLength(3)
    expect(queue.currentId).toBe('a')
    expect(titles(queue.items)).toEqual(['Ahmet Şarkı', 'Burak Şarkı', 'Ceylan Şarkı'])
  })

  it('Türkçe büyük/küçük harf duyarsızdır (tr-TR)', () => {
    let queue = createQueueState()
    queue = addItem(queue, 'a', 'İstanbul').state
    // tr-TR: 'İ' küçük harfe 'i' olarak iner.
    expect(filterItems(queue, 'istanbul')).toHaveLength(1)
    expect(filterItems(queue, 'İSTANBUL')).toHaveLength(1)
    expect(filterItems(queue, 'ıstanbul')).toHaveLength(0)
  })

  it('boş sorgu tüm kuyruğu döner', () => {
    let queue = createQueueState()
    queue = addItem(queue, 'a', 'A').state
    expect(filterItems(queue, '  ')).toHaveLength(1)
  })
})

describe('Queue: adım ve seçim', () => {
  function filled() {
    let queue = createQueueState()
    queue = addItem(queue, 'a', 'A').state
    queue = addItem(queue, 'b', 'B').state
    queue = addItem(queue, 'c', 'C').state
    return queue
  }

  it('next/previous döngüsüz ilerler', () => {
    let queue = filled()
    queue = nextTrack(queue).state
    expect(queue.currentId).toBe('b')
    queue = nextTrack(queue).state
    expect(queue.currentId).toBe('c')
    // Son parçada next yok.
    const last = nextTrack(queue)
    expect(last.nextItem).toBeNull()
    expect(last.state.currentId).toBe('c')

    queue = previousTrack(queue).state
    expect(queue.currentId).toBe('b')
    queue = previousTrack(queue).state
    expect(queue.currentId).toBe('a')
    // İlk parçada previous yok.
    const first = previousTrack(queue)
    expect(first.nextItem).toBeNull()
  })

  it('boundary yardımcıları', () => {
    const queue = filled()
    expect(canGoPrevious(queue)).toBe(false)
    expect(canGoNext(queue)).toBe(true)
    const middle = selectItem(queue, 'b')
    expect(canGoPrevious(middle)).toBe(true)
    expect(canGoNext(middle)).toBe(true)
    const last = selectItem(queue, 'c')
    expect(canGoNext(last)).toBe(false)
  })

  it('parça seçimi current yapar; sıra korunur', () => {
    const queue = filled()
    const selected = selectItem(queue, 'c')
    expect(selected.currentId).toBe('c')
    expect(titles(selected.items)).toEqual(['A', 'B', 'C'])
    expect(indexOfCurrent(selected)).toBe(2)
  })

  it('olmayan ID seçimi no-op', () => {
    const queue = filled()
    expect(selectItem(queue, 'yok')).toBe(queue)
  })
})

describe('Queue: çıkarma', () => {
  function filled() {
    let queue = createQueueState()
    queue = addItem(queue, 'a', 'A').state
    queue = addItem(queue, 'b', 'B').state
    queue = addItem(queue, 'c', 'C').state
    return queue
  }

  it('current olmayan çıkarma oynatmayı etkilemez', () => {
    const queue = filled()
    const result = removeItem(queue, 'c')
    expect(result.removed?.id).toBe('c')
    expect(result.newCurrent).toBeNull()
    expect(result.state.currentId).toBe('a')
    expect(result.state.items).toHaveLength(2)
  })

  it('current çıkarma: aynı indexedeki sonraki parça current olur', () => {
    const queue = selectItem(filled(), 'b')
    const result = removeItem(queue, 'b')
    expect(result.newCurrent?.id).toBe('c')
    expect(result.state.currentId).toBe('c')
    expect(titles(result.state.items)).toEqual(['A', 'C'])
  })

  it('current çıkarma: çıkarılan son parçaysa önceki parça current olur', () => {
    const queue = selectItem(filled(), 'c')
    const result = removeItem(queue, 'c')
    expect(result.newCurrent?.id).toBe('b')
    expect(result.state.currentId).toBe('b')
  })

  it('current çıkarma: ilk parça ve kalan yoksa önceki kural', () => {
    const queue = selectItem(filled(), 'a')
    const result = removeItem(queue, 'a')
    expect(result.newCurrent?.id).toBe('b')
    expect(result.state.currentId).toBe('b')
  })

  it('kuyrukta hiçbir parça kalmazsa current null olur', () => {
    let queue = filled()
    for (const id of ['a', 'b', 'c']) {
      queue = removeItem(queue, id).state
    }
    expect(queue.items).toHaveLength(0)
    expect(queue.currentId).toBeNull()
  })

  it('olmayan ID çıkarma no-op', () => {
    const queue = filled()
    expect(removeItem(queue, 'yok').removed).toBeNull()
  })
})

describe('Queue: monotonik addedAt (regresyon)', () => {
  it('çıkarmalardan sonra eklenme sırası bozulmaz', () => {
    let queue = createQueueState()
    queue = addItem(queue, 'a', 'A').state
    queue = addItem(queue, 'b', 'B').state
    queue = addItem(queue, 'c', 'C').state

    // A ve B çıkarılır; C'nin addedAt değeri 3 olarak kalır.
    queue = removeItem(queue, 'a').state
    queue = removeItem(queue, 'b').state

    // D eklenir: addedAt 4 olmalı (items.length + 1 = 2 DEĞİL).
    queue = addItem(queue, 'd', 'D').state

    // Eklenme sırası: C, D.
    const sorted = sortItems(queue, 'added')
    expect(titles(sorted.items)).toEqual(['C', 'D'])
    expect(sorted.items[0]?.addedAt).toBe(3)
    expect(sorted.items[1]?.addedAt).toBe(4)
  })

  it('sıralama sonrası önceki/sonraki davranışı doğru sırada ilerler', () => {
    let queue = createQueueState()
    queue = addItem(queue, 'a', 'A').state
    queue = addItem(queue, 'b', 'B').state
    queue = removeItem(queue, 'a').state
    queue = addItem(queue, 'c', 'C').state // B'den sonra, addedAt 3

    queue = sortItems(queue, 'added')
    expect(titles(queue.items)).toEqual(['B', 'C'])

    // B current (tek parça kalmıştı); next C olmalı.
    expect(canGoNext(queue)).toBe(true)
    const next = nextTrack(queue)
    expect(next.nextItem?.id).toBe('c')

    const afterNext = next.state
    expect(canGoNext(afterNext)).toBe(false)
    const prev = previousTrack(afterNext)
    expect(prev.nextItem?.id).toBe('b')
  })
})
