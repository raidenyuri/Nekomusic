import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ObjectUrlRegistry } from '@renderer/queue/object-urls'

let counter = 0
const createdUrls: string[] = []

describe('ObjectUrlRegistry', () => {
  beforeEach(() => {
    counter = 0
    createdUrls.length = 0
    vi.stubGlobal('URL', {
      ...(URL as unknown as object),
      createObjectURL: vi.fn((blob: Blob) => {
        expect(blob.type).toBe('audio/mpeg')
        counter += 1
        const url = `blob:test-${counter}`
        createdUrls.push(url)
        return url
      }),
      revokeObjectURL: vi.fn()
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  function bytes(): Uint8Array {
    return new Uint8Array([1, 2, 3])
  }

  it('create URL üretir ve aynı item için idempotent tir', () => {
    const registry = new ObjectUrlRegistry()
    const url1 = registry.create('item-1', bytes())
    const url2 = registry.create('item-1', bytes())
    expect(url2).toBe(url1)
    expect(createdUrls).toHaveLength(1)
    expect(registry.getUrl('item-1')).toBe(url1)
    expect(registry.has('item-1')).toBe(true)
  })

  it('revoke exactly-once çalışır', () => {
    const registry = new ObjectUrlRegistry()
    const url = registry.create('item-1', bytes())
    registry.revoke('item-1')
    registry.revoke('item-1')
    registry.revoke('item-1')

    const revokeSpy = URL.revokeObjectURL as unknown as ReturnType<typeof vi.fn>
    expect(revokeSpy).toHaveBeenCalledTimes(1)
    expect(revokeSpy).toHaveBeenCalledWith(url)
    expect(registry.getUrl('item-1')).toBeNull()
    expect(registry.has('item-1')).toBe(false)
  })

  it('kuyrukta kalan itemlerin URL leri revoke edilmez', () => {
    const registry = new ObjectUrlRegistry()
    registry.create('item-1', bytes())
    registry.create('item-2', bytes())

    registry.revoke('item-1')
    const revokeSpy = URL.revokeObjectURL as unknown as ReturnType<typeof vi.fn>
    expect(revokeSpy).toHaveBeenCalledTimes(1)
    expect(registry.has('item-2')).toBe(true)
  })

  it('revokeAll kalan tüm URL leri birer kez revoke eder', () => {
    const registry = new ObjectUrlRegistry()
    registry.create('item-1', bytes())
    registry.create('item-2', bytes())
    registry.create('item-3', bytes())
    registry.revoke('item-2')

    registry.revokeAll()
    const revokeSpy = URL.revokeObjectURL as unknown as ReturnType<typeof vi.fn>
    // item-2 bir kez (önceki), item-1 ve item-3 birer kez: toplam 3.
    expect(revokeSpy).toHaveBeenCalledTimes(3)
    expect(registry.has('item-1')).toBe(false)
    expect(registry.has('item-2')).toBe(false)
    expect(registry.has('item-3')).toBe(false)

    // Tekrar revokeAll ekstra çağrı yapmaz.
    registry.revokeAll()
    expect(revokeSpy).toHaveBeenCalledTimes(3)
  })

  it('olmayan item revoke no-op', () => {
    const registry = new ObjectUrlRegistry()
    registry.revoke('yok')
    const revokeSpy = URL.revokeObjectURL as unknown as ReturnType<typeof vi.fn>
    expect(revokeSpy).not.toHaveBeenCalled()
  })
})
