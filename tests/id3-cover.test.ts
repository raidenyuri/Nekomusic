import { describe, expect, it } from 'vitest'
import { extractCoverArt, MAX_COVER_BYTES } from '@renderer/cover/id3-cover'
import {
  JPEG_BYTES,
  PNG_BYTES,
  asciiBytes,
  concatBytes,
  makeApicBody,
  makeFrame,
  makePicBody,
  makeTag,
  syncSafeBytes,
  uint32BE
} from './helpers/id3-fixtures'

function withAudio(tag: Uint8Array): Uint8Array {
  return concatBytes(tag, new Uint8Array([0xff, 0xfb, 0x90, 0x64, 0x00]))
}

function apicTag(
  majorVersion: 3 | 4,
  image: Uint8Array,
  options: Parameters<typeof makeApicBody>[1] = {},
  formatFlags = 0
): Uint8Array {
  return makeTag(majorVersion, [makeFrame(majorVersion, 'APIC', makeApicBody(image, options), formatFlags)])
}

function unsynchronize(bytes: Uint8Array): Uint8Array {
  const output: number[] = []
  for (const byte of bytes) {
    output.push(byte)
    if (byte === 0xff) {
      output.push(0)
    }
  }
  return new Uint8Array(output)
}

describe('ID3 cover art parser', () => {
  it('ID3v2.3 APIC içindeki JPEG verisini ve diğer frame sınırlarını okur', () => {
    const tag = makeTag(3, [
      makeFrame(3, 'TIT2', asciiBytes('Baslik')),
      makeFrame(3, 'APIC', makeApicBody(JPEG_BYTES))
    ])
    const cover = extractCoverArt(withAudio(tag))
    expect(cover?.mimeType).toBe('image/jpeg')
    expect(cover?.bytes).toEqual(JPEG_BYTES)
  })

  it('ID3v2.4 syncsafe APIC içindeki PNG ve UTF-8 description verisini okur', () => {
    const tag = apicTag(4, PNG_BYTES, {
      encoding: 3,
      mimeType: 'image/png',
      description: concatBytes(asciiBytes('Cover'), new Uint8Array([0]))
    })
    const cover = extractCoverArt(withAudio(tag))
    expect(cover?.mimeType).toBe('image/png')
    expect(cover?.bytes).toEqual(PNG_BYTES)
  })

  it('ID3v2.2 PIC frame ini JPEG ve PNG formatıyla okur', () => {
    const jpegTag = makeTag(2, [makeFrame(2, 'PIC', makePicBody(JPEG_BYTES))])
    const pngTag = makeTag(2, [makeFrame(2, 'PIC', makePicBody(PNG_BYTES, { format: 'PNG' }))])
    expect(extractCoverArt(jpegTag)?.mimeType).toBe('image/jpeg')
    expect(extractCoverArt(pngTag)?.mimeType).toBe('image/png')
  })

  it('önceki diğer picture type yerine front cover type 3 ü tercih eder', () => {
    const tag = makeTag(3, [
      makeFrame(3, 'APIC', makeApicBody(JPEG_BYTES, { pictureType: 1 })),
      makeFrame(3, 'APIC', makeApicBody(PNG_BYTES, { mimeType: 'image/png', pictureType: 3 }))
    ])
    expect(extractCoverArt(tag)?.bytes).toEqual(PNG_BYTES)
  })

  it('front cover yoksa geçerli ilk picture frame ini fallback olarak kullanır', () => {
    const tag = makeTag(3, [
      makeFrame(3, 'APIC', makeApicBody(JPEG_BYTES, { pictureType: 1 }))
    ])
    expect(extractCoverArt(tag)?.bytes).toEqual(JPEG_BYTES)
  })

  it('UTF-16LE ve UTF-16BE description terminator larını code unit sınırında okur', () => {
    const utf16le = apicTag(3, JPEG_BYTES, {
      encoding: 1,
      description: new Uint8Array([0xff, 0xfe, 0x4b, 0x00, 0x00, 0x00])
    })
    const utf16be = apicTag(4, PNG_BYTES, {
      encoding: 2,
      mimeType: 'image/png',
      description: new Uint8Array([0x00, 0x4b, 0x00, 0x00])
    })
    expect(extractCoverArt(utf16le)?.bytes).toEqual(JPEG_BYTES)
    expect(extractCoverArt(utf16be)?.bytes).toEqual(PNG_BYTES)
  })

  it('v2.3 ve v2.4 extended header uzunluklarını doğru atlar', () => {
    const v23Prefix = concatBytes(uint32BE(6), new Uint8Array(6))
    const v23 = makeTag(3, [makeFrame(3, 'APIC', makeApicBody(JPEG_BYTES))], {
      flags: 0x40,
      prefix: v23Prefix
    })
    const v24Prefix = concatBytes(syncSafeBytes(6), new Uint8Array(2))
    const v24 = makeTag(4, [makeFrame(4, 'APIC', makeApicBody(PNG_BYTES, { mimeType: 'image/png' }))], {
      flags: 0x40,
      prefix: v24Prefix
    })
    expect(extractCoverArt(v23)?.bytes).toEqual(JPEG_BYTES)
    expect(extractCoverArt(v24)?.bytes).toEqual(PNG_BYTES)
  })

  it('v2.4 frame-level unsynchronisation sonrası JPEG magic verisini geri yükler', () => {
    const tag = apicTag(4, unsynchronize(JPEG_BYTES), {}, 0x02)
    expect(extractCoverArt(tag)?.bytes).toEqual(JPEG_BYTES)
  })

  it('MIME etiketi ne olursa olsun gerçek image magic doğrulaması yapar', () => {
    const invalid = apicTag(3, asciiBytes('not-an-image'), { mimeType: 'image/png' })
    const linked = apicTag(3, JPEG_BYTES, { mimeType: '-->' })
    expect(extractCoverArt(invalid)).toBeNull()
    expect(extractCoverArt(linked)).toBeNull()
  })

  it('8 MiB üzeri kapağı blob oluşturmadan reddeder', () => {
    const oversized = new Uint8Array(MAX_COVER_BYTES + 1)
    oversized.set(JPEG_BYTES)
    expect(extractCoverArt(apicTag(3, oversized))).toBeNull()
  })

  it('geçersiz syncsafe, truncated tag ve frame sınırını null fallback ile reddeder', () => {
    const invalidSyncsafe = apicTag(4, PNG_BYTES, { mimeType: 'image/png' })
    invalidSyncsafe[6] = 0x80
    expect(extractCoverArt(invalidSyncsafe)).toBeNull()

    const truncatedTag = makeTag(3, [makeFrame(3, 'APIC', makeApicBody(JPEG_BYTES))], {
      declaredSize: 4096
    })
    expect(extractCoverArt(truncatedTag)).toBeNull()

    const frame = makeFrame(3, 'APIC', makeApicBody(JPEG_BYTES))
    frame[7] = 0xff
    expect(extractCoverArt(makeTag(3, [frame]))).toBeNull()

    const invalidFrameSyncsafe = makeFrame(4, 'APIC', makeApicBody(PNG_BYTES, { mimeType: 'image/png' }))
    invalidFrameSyncsafe[4] = 0x80
    expect(extractCoverArt(makeTag(4, [invalidFrameSyncsafe]))).toBeNull()
  })

  it('description terminator ü yoksa ve tag-level unsync desteklenmiyorsa güvenli fallback verir', () => {
    const noZeroImage = new Uint8Array([0xff, 0xd8, 0xff, 0x01, 0x02, 0x03, 0xff, 0xd9])
    const missingTerminator = apicTag(3, noZeroImage, {
      description: new Uint8Array([1, 2, 3])
    })
    expect(extractCoverArt(missingTerminator)).toBeNull()

    const unsynchronizedTag = makeTag(3, [makeFrame(3, 'APIC', makeApicBody(JPEG_BYTES))], {
      flags: 0x80
    })
    expect(extractCoverArt(unsynchronizedTag)).toBeNull()
  })

  it('ID3 dışı, kısa ve desteklenmeyen sürüm verilerinde throw etmez', () => {
    expect(extractCoverArt(new Uint8Array())).toBeNull()
    expect(extractCoverArt(asciiBytes('not-an-mp3'))).toBeNull()
    const unsupported = makeTag(3, [makeFrame(3, 'APIC', makeApicBody(JPEG_BYTES))])
    unsupported[3] = 5
    expect(extractCoverArt(unsupported)).toBeNull()
  })
})
