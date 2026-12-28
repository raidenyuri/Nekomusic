import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CoverUrlRegistry } from '@renderer/cover/cover-url-registry'
import { MAX_COVER_BYTES, type CoverArt } from '@renderer/cover/id3-cover'
import { PNG_BYTES } from './helpers/id3-fixtures'

const createdUrls: string[] = []
let createSpy: ReturnType<typeof vi.fn> = vi.fn()
let revokeSpy: ReturnType<typeof vi.fn> = vi.fn()

function cover(): CoverArt {
  return { bytes: PNG_BYTES, mimeType: 'image/png' }
}

describe('CoverUrlRegistry', () => {
  beforeEach(() => {
    createdUrls.length = 0
    createSpy = vi.fn((blob: Blob) => {
      expect(blob.type).toBe('image/png')
      const url = `blob:cover-${createdUrls.length + 1}`
      createdUrls.push(url)
      return url
    })
    revokeSpy = vi.fn()
    vi.stubGlobal('URL', {
      ...(URL as unknown as object),
      createObjectURL: createSpy,
      revokeObjectURL: revokeSpy
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('aynı şarkı için idempotent URL üretir ve PNG MIME tipini korur', () => {
    const registry = new CoverUrlRegistry()
    const first = registry.create('item-1', cover())
    const second = registry.create('item-1', cover())
    expect(second).toBe(first)
    expect(createSpy).toHaveBeenCalledTimes(1)
    expect(registry.getUrl('item-1')).toBe(first)
    expect(registry.has('item-1')).toBe(true)
  })

  it('revoke ve revokeAll bütün kapak URL lerini tam bir kez serbest bırakır', () => {
    const registry = new CoverUrlRegistry()
    const first = registry.create('item-1', cover())
    registry.create('item-2', cover())
    registry.revoke('item-1')
    registry.revoke('item-1')
    registry.revokeAll()
    registry.revokeAll()
    expect(revokeSpy).toHaveBeenCalledTimes(2)
    expect(revokeSpy).toHaveBeenNthCalledWith(1, first)
    expect(registry.getUrl('item-1')).toBeNull()
    expect(registry.getUrl('item-2')).toBeNull()
  })

  it('boş, büyük veya yanlış MIME kapak için URL üretmez', () => {
    const registry = new CoverUrlRegistry()
    expect(() => registry.create('empty', { bytes: new Uint8Array(), mimeType: 'image/png' })).toThrow()
    expect(() => registry.create('large', {
      bytes: new Uint8Array(MAX_COVER_BYTES + 1),
      mimeType: 'image/png'
    })).toThrow()
    expect(() => registry.create('mime', {
      bytes: PNG_BYTES,
      mimeType: 'image/gif' as unknown as CoverArt['mimeType']
    })).toThrow()
    expect(createSpy).not.toHaveBeenCalled()
    expect(registry.size).toBe(0)
  })
})
