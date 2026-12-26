import { describe, expect, it } from 'vitest'
import { describeQueueChange } from '@renderer/queue/queue-feedback'
import type { QueueItem, QueueState } from '@renderer/queue/queue'

function item(id: string, inQueue?: boolean): QueueItem {
  return {
    id,
    title: id.toUpperCase(),
    libraryId: `${id}-library`,
    addedAt: Number(id.replace(/\D/g, '')) || 1,
    ...(inQueue === undefined ? {} : { inQueue })
  }
}

function state(items: QueueItem[], currentId: string | null = null): QueueState {
  return {
    items,
    currentId,
    sort: 'added',
    nextAddedAt: items.length + 1
  }
}

describe('describeQueueChange', () => {
  it('current, manuel sıra ve inactive metadata değişiminde bildirim üretmez', () => {
    const previous = state([item('1'), item('2'), item('3', false)], '1')
    const reordered = state([item('2'), item('1'), item('3', false)], '2')
    const metadata = state([item('1'), item('2'), { ...item('3', false), title: 'Yeni ad' }], '1')

    expect(describeQueueChange(previous, reordered)).toBeNull()
    expect(describeQueueChange(previous, metadata)).toBeNull()
    expect(describeQueueChange(previous, previous)).toBeNull()
  })

  it('yalnız aktif eklemeyi tekil ve çoğul mesajla bildirir', () => {
    const empty = state([])
    const one = state([item('1')], '1')
    const three = state([item('1'), item('2'), item('3')], '1')

    expect(describeQueueChange(empty, one)).toEqual({
      kind: 'added',
      message: '1 şarkı kuyruğa eklendi.'
    })
    expect(describeQueueChange(one, three)).toEqual({
      kind: 'added',
      message: '2 şarkı kuyruğa eklendi.'
    })
  })

  it('inactive kaydı yeniden etkinleştirme ekleme, aktifken pasifleştirme silmeyen çıkarma sayılır', () => {
    const inactive = state([item('1'), item('2', false)], '1')
    const active = state([item('1'), item('2')], '1')

    expect(describeQueueChange(inactive, active)?.kind).toBe('added')
    expect(describeQueueChange(active, inactive)).toEqual({
      kind: 'removed',
      message: 'Şarkı kuyruktan çıkarıldı; ortak kitaplıkta kaldı.'
    })
  })

  it('çıkarma çoğul mesajı kitaplığın korunduğunu açıklar', () => {
    const previous = state([item('1'), item('2'), item('3')], '1')
    const next = state([item('1', false), item('2', false), item('3')], '3')

    expect(describeQueueChange(previous, next)).toEqual({
      kind: 'removed',
      message: '2 şarkı kuyruktan çıkarıldı; ortak kitaplıkta kaldı.'
    })
  })

  it('ekleme ve çıkarma birlikteyse nötr akış güncellendi mesajı verir', () => {
    const previous = state([item('1'), item('2')], '1')
    const next = state([item('1', false), item('2', false), item('3')], '3')

    expect(describeQueueChange(previous, next)).toEqual({
      kind: 'updated',
      message: 'Çalma akışı güncellendi; ortak kitaplık korundu.'
    })
  })
})
