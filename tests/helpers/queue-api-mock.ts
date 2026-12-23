import { vi } from 'vitest'
import {
  createEmptyQueueStateDto,
  parseQueueStateDto,
  type NekoQueueApi,
  type QueueStateDto,
  type QueueSyncFile
} from '../../src/shared/queue-persistence'

function cloneState(state: QueueStateDto): QueueStateDto {
  return { ...state, items: state.items.map((item) => ({ ...item })) }
}

/** NekoQueueApi sözleşmesinin testlerde kullanılan bellek içi implementasyonu. */
export function createQueueApiMock() {
  let state = createEmptyQueueStateDto()
  const bytesById = new Map<string, Uint8Array>()

  const load = vi.fn(async () => ({ state: cloneState(state), error: null as string | null }))
  const read = vi.fn(async (id: string): Promise<Uint8Array | null> => {
    const bytes = bytesById.get(id)
    return bytes ? new Uint8Array(bytes) : null
  })
  const sync = vi.fn(async (next: QueueStateDto, files: QueueSyncFile[]): Promise<boolean> => {
    const parsed = parseQueueStateDto(next)
    if (!parsed) {
      throw new Error('Geçersiz kuyruk')
    }
    const incoming = new Map(files.map((file) => [file.id, new Uint8Array(file.bytes)]))
    for (const item of parsed.items) {
      if (!bytesById.has(item.id) && !incoming.has(item.id)) {
        throw new Error('Ses verisi eksik')
      }
    }
    state = cloneState(parsed)
    for (const [id, bytes] of incoming) {
      bytesById.set(id, bytes)
    }
    const ids = new Set(state.items.map((item) => item.id))
    for (const id of [...bytesById.keys()]) {
      if (!ids.has(id)) {
        bytesById.delete(id)
      }
    }
    return true
  })
  const clear = vi.fn(async (): Promise<boolean> => {
    state = createEmptyQueueStateDto()
    bytesById.clear()
    return true
  })

  const api: NekoQueueApi = { load, read, sync, clear }
  return {
    api,
    load,
    read,
    sync,
    clear,
    getState: (): QueueStateDto => cloneState(state),
    getBytes: (id: string): Uint8Array | null => {
      const bytes = bytesById.get(id)
      return bytes ? new Uint8Array(bytes) : null
    }
  }
}

export type QueueApiMock = ReturnType<typeof createQueueApiMock>
