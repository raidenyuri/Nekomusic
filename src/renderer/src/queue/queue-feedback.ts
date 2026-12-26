import { getQueueItems, type QueueState } from './queue'

export type QueueFeedbackKind = 'added' | 'removed' | 'updated'

export interface QueueFeedbackContent {
  kind: QueueFeedbackKind
  message: string
}

/**
 * Yalnız aktif üyelik değişimini görsel geri bildirime çevirir. Current,
 * manuel sıra ve inactive metadata değişiklikleri bildirim üretmez.
 */
export function describeQueueChange(previous: QueueState, next: QueueState): QueueFeedbackContent | null {
  const previousItems = getQueueItems(previous)
  const nextItems = getQueueItems(next)
  const previousIds = new Set(previousItems.map((item) => item.id))
  const nextIds = new Set(nextItems.map((item) => item.id))
  const added = nextItems.filter((item) => !previousIds.has(item.id)).length
  const removed = previousItems.filter((item) => !nextIds.has(item.id)).length

  if (added === 0 && removed === 0) {
    return null
  }
  if (removed === 0) {
    return {
      kind: 'added',
      message: added === 1 ? '1 şarkı kuyruğa eklendi.' : `${added} şarkı kuyruğa eklendi.`
    }
  }
  if (added === 0) {
    return {
      kind: 'removed',
      message: removed === 1
        ? 'Şarkı kuyruktan çıkarıldı; ortak kitaplıkta kaldı.'
        : `${removed} şarkı kuyruktan çıkarıldı; ortak kitaplıkta kaldı.`
    }
  }
  return {
    kind: 'updated',
    message: 'Çalma akışı güncellendi; ortak kitaplık korundu.'
  }
}
