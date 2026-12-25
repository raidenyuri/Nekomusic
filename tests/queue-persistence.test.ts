import { describe, expect, it } from 'vitest'
import {
  createEmptyQueueStateDto,
  parseQueueItemDto,
  parseQueueStateDto,
  type QueueStateDto
} from '../src/shared/queue-persistence'

const LIBRARY_A = 'a'.repeat(64)

function validState(): QueueStateDto {
  return {
    items: [
      { id: 'q-1', title: 'Aktif', libraryId: LIBRARY_A, addedAt: 1 },
      { id: 'q-2', title: 'Kitaplıkta', libraryId: 'b'.repeat(64), addedAt: 2, inQueue: false }
    ],
    currentId: 'q-1',
    sort: 'added',
    nextAddedAt: 3
  }
}

describe('queue persistence DTO', () => {
  it('boş state ve geriye dönük uyumlu aktif/kitaplık kayıtlarını kabul eder', () => {
    expect(parseQueueStateDto(createEmptyQueueStateDto())).toEqual(createEmptyQueueStateDto())
    const state = validState()
    expect(parseQueueStateDto(state)).toEqual(state)
    expect(parseQueueStateDto(state)?.items[0]?.inQueue).toBeUndefined()
    expect(parseQueueStateDto(state)?.items[1]?.inQueue).toBe(false)
  })

  it('inQueue false current kaydını reddeder', () => {
    const state = validState()
    state.currentId = 'q-2'
    expect(parseQueueStateDto(state)).toBeNull()
  })

  it('bilinmeyen current, duplicate ID ve geçersiz inQueue tipini reddeder', () => {
    const unknownCurrent = { ...validState(), currentId: 'missing' }
    expect(parseQueueStateDto(unknownCurrent)).toBeNull()

    const duplicate = validState()
    duplicate.items[1] = { ...duplicate.items[0]!, inQueue: false }
    expect(parseQueueStateDto(duplicate)).toBeNull()

    expect(parseQueueItemDto({ id: 'q-1', title: 'A', addedAt: 1, inQueue: 'false' })).toBeNull()
  })

  it('geçersiz libraryId ve monotonik sayaç ihlalini reddeder', () => {
    expect(parseQueueItemDto({ id: 'q-1', title: 'A', addedAt: 1, libraryId: 'hash-a' })).toBeNull()
    expect(parseQueueStateDto({ ...validState(), nextAddedAt: 2 })).toBeNull()
    expect(parseQueueStateDto({ ...validState(), sort: 'random' })).toBeNull()
  })
})
