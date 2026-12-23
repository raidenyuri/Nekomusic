import { describe, expect, it } from 'vitest'
import { createTrackIdentity } from '@renderer/library/track-identity'

describe('createTrackIdentity', () => {
  it('SHA-256 bilinen test vektörünü üretir', async () => {
    const bytes = new TextEncoder().encode('abc')
    await expect(createTrackIdentity(bytes)).resolves.toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    )
  })

  it('yalnızca view içindeki byte aralığını hashler', async () => {
    const backing = new Uint8Array([0, 97, 98, 99, 0])
    const view = backing.subarray(1, 4)
    await expect(createTrackIdentity(view)).resolves.toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    )
  })

  it('aynı içerik aynı, farklı içerik farklı kimlik alır', async () => {
    const first = await createTrackIdentity(new Uint8Array([1, 2, 3]))
    const same = await createTrackIdentity(new Uint8Array([1, 2, 3]))
    const different = await createTrackIdentity(new Uint8Array([3, 2, 1]))
    expect(same).toBe(first)
    expect(different).not.toBe(first)
  })
})
