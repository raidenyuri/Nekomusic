import { mkdtempSync, readdirSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { QueueStore } from '../src/main/queue-store'
import type { QueueStateDto } from '../src/shared/queue-persistence'

function makeState(ids: string[] = ['q-1']): QueueStateDto {
  return {
    items: ids.map((id, index) => ({
      id,
      title: `Şarkı ${id}`,
      libraryId: (index + 1).toString(16).padStart(64, '0'),
      addedAt: index + 1
    })),
    currentId: ids[0] ?? null,
    sort: 'added',
    nextAddedAt: ids.length + 1
  }
}

describe('QueueStore', () => {
  let directory: string

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'neko-queue-store-'))
  })

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true })
  })

  it('sync, load ve read aynı veriyi döner; yeni store diskindeki kuyruğu geri yükler', async () => {
    const store = new QueueStore(directory)
    const state = makeState()
    const bytes = new Uint8Array([1, 2, 3, 4])
    expect(await store.sync(state, [{ id: 'q-1', bytes }])).toBe(true)

    const loaded = await store.load()
    expect(loaded).toEqual({ state, error: null })
    expect(JSON.stringify(loaded)).not.toContain(directory)
    expect(JSON.stringify(loaded)).not.toContain('path')
    expect([...(await store.read('q-1') ?? [])]).toEqual([...bytes])

    const restarted = new QueueStore(directory)
    expect(await restarted.load()).toEqual({ state, error: null })
    expect([...(await restarted.read('q-1') ?? [])]).toEqual([...bytes])
  })

  it('sıralama/current güncellenir; çıkarılan şarkının ses kopyası silinir', async () => {
    const store = new QueueStore(directory)
    const initial = makeState(['q-1', 'q-2'])
    await store.sync(initial, [
      { id: 'q-1', bytes: new Uint8Array([1]) },
      { id: 'q-2', bytes: new Uint8Array([2]) }
    ])

    const reordered: QueueStateDto = {
      ...initial,
      items: [initial.items[1]!, initial.items[0]!],
      currentId: 'q-2',
      sort: 'title-desc'
    }
    await store.sync(reordered, [])
    expect((await store.load()).state).toEqual(reordered)

    const remaining: QueueStateDto = {
      ...reordered,
      items: [reordered.items[0]!],
      currentId: 'q-2'
    }
    await store.sync(remaining, [])
    expect(await store.read('q-1')).toBeNull()
    expect([...(await store.read('q-2') ?? [])]).toEqual([2])
    expect(readdirSync(join(directory, 'items'))).toHaveLength(1)

    await store.clear()
    expect((await store.load()).state.items).toEqual([])
    expect(readdirSync(join(directory, 'items'))).toHaveLength(0)
  })

  it('yeni kayıt byte olmadan, geçersiz ID ve allowlist dışı okuma reddedilir', async () => {
    const store = new QueueStore(directory)
    await expect(store.sync(makeState(), [])).rejects.toThrow('ses verisi')
    await expect(store.sync(makeState(['../secret']), [{ id: '../secret', bytes: new Uint8Array([1]) }])).rejects.toThrow()
    expect(await store.read('../secret')).toBeNull()
    expect(await store.read('bilinmiyor')).toBeNull()
    expect((await store.load()).state.items).toEqual([])
  })

  it('bozuk metadata yeni kuyruk başlatır ve bozuk dosyayı korur', async () => {
    mkdirSync(join(directory, 'items'), { recursive: true })
    writeFileSync(join(directory, 'queue.json'), '{bozuk json')
    const store = new QueueStore(directory)

    const loaded = await store.load()
    expect(loaded.state.items).toEqual([])
    expect(loaded.error).toContain('Bozuk kayıt korundu')
    expect(readdirSync(directory).some((name) => name.startsWith('queue.corrupt-'))).toBe(true)

    const state = makeState()
    await store.sync(state, [{ id: 'q-1', bytes: new Uint8Array([9]) }])
    expect((await store.load()).state).toEqual(state)
  })
})

describe('QueueStore: ortak kitaplık byte kalıcılığı', () => {
  it('inQueue false kaydın MP3 kopyasını sync ve process restart sonrası da okur', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'neko-library-store-'))
    try {
      const store = new QueueStore(directory)
      const state = makeState(['q-1', 'q-2'])
      state.items[1] = { ...state.items[1]!, inQueue: false }
      await store.sync(state, [
        { id: 'q-1', bytes: new Uint8Array([1, 2]) },
        { id: 'q-2', bytes: new Uint8Array([3, 4, 5]) }
      ])

      await store.sync(state, [])
      expect([...(await store.read('q-2') ?? [])]).toEqual([3, 4, 5])
      expect(readdirSync(join(directory, 'items'))).toHaveLength(2)

      const restarted = new QueueStore(directory)
      expect((await restarted.load()).state).toEqual(state)
      expect([...(await restarted.read('q-2') ?? [])]).toEqual([3, 4, 5])
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })
})
