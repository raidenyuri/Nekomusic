export type Id3MajorVersion = 2 | 3 | 4

export const JPEG_BYTES = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x02, 0x03, 0xff, 0xd9
])

/** Gerçek Electron image decode testi için 16×16 RGB PNG. */
export const PNG_BYTES = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAJUlEQVR42mP8v92XARuonbYJqzgTA4lgVAMxgLHG9/9oKA28BgBMfAWvRXTxDQAAAABJRU5ErkJggg=='),
  (character) => character.charCodeAt(0)
)

export function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const length = parts.reduce((total, part) => total + part.byteLength, 0)
  const output = new Uint8Array(length)
  let offset = 0
  for (const part of parts) {
    output.set(part, offset)
    offset += part.byteLength
  }
  return output
}

export function asciiBytes(value: string): Uint8Array {
  return Uint8Array.from(value, (character) => character.charCodeAt(0) & 0xff)
}

export function uint32BE(value: number): Uint8Array {
  return new Uint8Array([
    Math.floor(value / 0x1000000) & 0xff,
    Math.floor(value / 0x10000) & 0xff,
    Math.floor(value / 0x100) & 0xff,
    value & 0xff
  ])
}

export function syncSafeBytes(value: number): Uint8Array {
  if (!Number.isSafeInteger(value) || value < 0 || value > 0x0fffffff) {
    throw new Error('Syncsafe boyut aralık dışında')
  }
  return new Uint8Array([
    Math.floor(value / 0x200000) & 0x7f,
    Math.floor(value / 0x4000) & 0x7f,
    Math.floor(value / 0x80) & 0x7f,
    value & 0x7f
  ])
}

export function makeFrame(
  majorVersion: Id3MajorVersion,
  id: string,
  body: Uint8Array,
  formatFlags = 0
): Uint8Array {
  if (majorVersion === 2) {
    const size = body.byteLength
    return concatBytes(
      asciiBytes(id),
      new Uint8Array([Math.floor(size / 0x10000) & 0xff, Math.floor(size / 0x100) & 0xff, size & 0xff]),
      body
    )
  }
  const size = majorVersion === 4 ? syncSafeBytes(body.byteLength) : uint32BE(body.byteLength)
  return concatBytes(asciiBytes(id), size, new Uint8Array([0, formatFlags]), body)
}

export interface Id3TagOptions {
  flags?: number
  prefix?: Uint8Array
  declaredSize?: number
}

export function makeTag(
  majorVersion: Id3MajorVersion,
  frames: readonly Uint8Array[],
  options: Id3TagOptions = {}
): Uint8Array {
  const bodyParts = options.prefix ? [options.prefix, ...frames] : [...frames]
  const body = concatBytes(...bodyParts)
  return concatBytes(
    asciiBytes('ID3'),
    new Uint8Array([majorVersion, 0, options.flags ?? 0]),
    syncSafeBytes(options.declaredSize ?? body.byteLength),
    body
  )
}

export interface ApicBodyOptions {
  encoding?: number
  mimeType?: string
  pictureType?: number
  description?: Uint8Array
}

export function makeApicBody(image: Uint8Array, options: ApicBodyOptions = {}): Uint8Array {
  const encoding = options.encoding ?? 0
  const description = options.description ?? new Uint8Array(encoding === 1 || encoding === 2 ? 2 : 1)
  return concatBytes(
    new Uint8Array([encoding]),
    asciiBytes(options.mimeType ?? 'image/jpeg'),
    new Uint8Array([0, options.pictureType ?? 3]),
    description,
    image
  )
}

export interface PicBodyOptions {
  encoding?: number
  format?: string
  pictureType?: number
  description?: Uint8Array
}

export function makePicBody(image: Uint8Array, options: PicBodyOptions = {}): Uint8Array {
  const encoding = options.encoding ?? 0
  const description = options.description ?? new Uint8Array(encoding === 1 || encoding === 2 ? 2 : 1)
  return concatBytes(
    new Uint8Array([encoding]),
    asciiBytes(options.format ?? 'JPG'),
    new Uint8Array([options.pictureType ?? 3]),
    description,
    image
  )
}
