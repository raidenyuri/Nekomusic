export type CoverMimeType = 'image/jpeg' | 'image/png'

export interface CoverArt {
  bytes: Uint8Array
  mimeType: CoverMimeType
}

interface PictureFrame {
  cover: CoverArt
  pictureType: number
}

/** Blob belleğini sınırlamak için tek kapak en fazla 8 MiB olabilir. */
export const MAX_COVER_BYTES = 8 * 1024 * 1024

const ID3_HEADER_BYTES = 10
const FRONT_COVER = 3

function readUint32BE(bytes: Uint8Array, offset: number): number | null {
  if (offset < 0 || offset + 4 > bytes.length) {
    return null
  }
  return (
    bytes[offset]! * 0x1000000 +
    bytes[offset + 1]! * 0x10000 +
    bytes[offset + 2]! * 0x100 +
    bytes[offset + 3]!
  )
}

function readUint24BE(bytes: Uint8Array, offset: number): number | null {
  if (offset < 0 || offset + 3 > bytes.length) {
    return null
  }
  return bytes[offset]! * 0x10000 + bytes[offset + 1]! * 0x100 + bytes[offset + 2]!
}

function readSyncSafe(bytes: Uint8Array, offset: number): number | null {
  if (offset < 0 || offset + 4 > bytes.length) {
    return null
  }
  let value = 0
  for (let index = 0; index < 4; index += 1) {
    const byte = bytes[offset + index]!
    if ((byte & 0x80) !== 0) {
      return null
    }
    value = value * 0x80 + byte
  }
  return value
}

function asciiAt(bytes: Uint8Array, offset: number, length: number): string {
  let value = ''
  for (let index = 0; index < length; index += 1) {
    value += String.fromCharCode(bytes[offset + index] ?? 0)
  }
  return value
}

function isValidFrameId(id: string): boolean {
  return /^[A-Z0-9]+$/.test(id)
}

function indexOfZero(bytes: Uint8Array, offset: number): number {
  for (let index = offset; index < bytes.length; index += 1) {
    if (bytes[index] === 0) {
      return index
    }
  }
  return -1
}

/** Description sonlandırıcısını encoding'e göre bulur ve image başlangıcını döndürür. */
function imageStartAfterDescription(bytes: Uint8Array, offset: number, encoding: number): number | null {
  if (encoding === 0 || encoding === 3) {
    const terminator = indexOfZero(bytes, offset)
    return terminator === -1 ? null : terminator + 1
  }
  if (encoding === 1 || encoding === 2) {
    // UTF-16 terminator iki byte'tır; tek byte kaydırmak yanlış eşleşme üretir.
    for (let index = offset; index + 1 < bytes.length; index += 2) {
      if (bytes[index] === 0 && bytes[index + 1] === 0) {
        return index + 2
      }
    }
  }
  return null
}

function detectMimeType(bytes: Uint8Array): CoverMimeType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }
  const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (
    bytes.length >= pngSignature.length &&
    pngSignature.every((byte, index) => bytes[index] === byte)
  ) {
    return 'image/png'
  }
  return null
}

function parsePictureFrame(majorVersion: number, body: Uint8Array): PictureFrame | null {
  if (body.length < 2) {
    return null
  }
  const encoding = body[0]!
  if (encoding > 3) {
    return null
  }

  let offset = 1
  if (majorVersion === 2) {
    // PIC: encoding + üç harfli image format + picture type.
    if (body.length < 5) {
      return null
    }
    offset = 4
  } else {
    // APIC MIME tipi her encoding'de Latin-1 ve tek zero ile biter.
    const mimeEnd = indexOfZero(body, offset)
    if (mimeEnd === -1) {
      return null
    }
    const mimeType = asciiAt(body, offset, mimeEnd - offset)
    if (mimeType === '-->') {
      return null
    }
    offset = mimeEnd + 1
  }

  if (offset >= body.length) {
    return null
  }
  const pictureType = body[offset]!
  offset += 1
  const imageStart = imageStartAfterDescription(body, offset, encoding)
  if (imageStart === null || imageStart >= body.length) {
    return null
  }

  const imageBytes = body.length - imageStart
  if (imageBytes > MAX_COVER_BYTES) {
    return null
  }
  const image = body.slice(imageStart)
  const mimeType = detectMimeType(image)
  if (!mimeType) {
    return null
  }
  return { cover: { bytes: image, mimeType }, pictureType }
}

/** ID3v2.4 frame-level unsynchronisation yalnız frame gövdesine uygulanır. */
function removeUnsynchronization(bytes: Uint8Array): Uint8Array {
  const output = new Uint8Array(bytes.length)
  let outputLength = 0
  for (let index = 0; index < bytes.length; index += 1) {
    const byte = bytes[index]!
    output[outputLength] = byte
    outputLength += 1
    if (byte === 0xff && bytes[index + 1] === 0x00) {
      index += 1
    }
  }
  return output.slice(0, outputLength)
}

function normalizeFrameBody(majorVersion: number, formatFlags: number, body: Uint8Array): Uint8Array | null {
  if (majorVersion === 2) {
    return body
  }
  if (majorVersion === 3) {
    // Compression/encryption/grouping ek byte'lar içerir; kapak için atlanır.
    return formatFlags === 0 ? body : null
  }

  const unknownFlags = formatFlags & 0xb0
  const compressedOrEncrypted = formatFlags & 0x0c
  if (unknownFlags !== 0 || compressedOrEncrypted !== 0) {
    return null
  }
  let offset = 0
  if ((formatFlags & 0x40) !== 0) {
    offset += 1
  }
  if ((formatFlags & 0x01) !== 0) {
    if (readSyncSafe(body, offset) === null) {
      return null
    }
    offset += 4
  }
  if (offset > body.length) {
    return null
  }
  const normalized = body.slice(offset)
  return (formatFlags & 0x02) !== 0 ? removeUnsynchronization(normalized) : normalized
}

function parseCoverArt(bytes: Uint8Array): CoverArt | null {
  if (bytes.length < ID3_HEADER_BYTES || asciiAt(bytes, 0, 3) !== 'ID3') {
    return null
  }
  const majorVersion = bytes[3]!
  if (majorVersion !== 2 && majorVersion !== 3 && majorVersion !== 4) {
    return null
  }
  const flags = bytes[5]!
  // Tag-level unsync ve v2.2 compression güvenli biçimde fallback'e bırakılır.
  if ((flags & 0x80) !== 0 || (majorVersion === 2 && (flags & 0x40) !== 0)) {
    return null
  }
  const tagSize = readSyncSafe(bytes, 6)
  if (tagSize === null || tagSize === 0) {
    return null
  }
  const tagEnd = ID3_HEADER_BYTES + tagSize
  if (tagEnd > bytes.length) {
    return null
  }

  let offset = ID3_HEADER_BYTES
  if ((flags & 0x40) !== 0) {
    if (majorVersion === 2) {
      return null
    }
    if (majorVersion === 3) {
      const extendedSize = readUint32BE(bytes, offset)
      if (extendedSize === null || extendedSize < 6) {
        return null
      }
      // v2.3 extended header size kendisini içeren dört byte'ı hariç tutar.
      offset += 4 + extendedSize
    } else {
      const extendedSize = readSyncSafe(bytes, offset)
      if (extendedSize === null || extendedSize < 6) {
        return null
      }
      // v2.4 extended header size dört boyut byte'ını da içerir.
      offset += extendedSize
    }
    if (offset > tagEnd) {
      return null
    }
  }

  let frontCover: CoverArt | null = null
  let fallbackCover: CoverArt | null = null
  while (offset < tagEnd) {
    if (bytes[offset] === 0) {
      break
    }
    const headerBytes = majorVersion === 2 ? 6 : 10
    if (offset + headerBytes > tagEnd) {
      return null
    }
    const idLength = majorVersion === 2 ? 3 : 4
    const id = asciiAt(bytes, offset, idLength)
    if (!isValidFrameId(id)) {
      return null
    }

    let frameSize: number | null
    let formatFlags = 0
    if (majorVersion === 2) {
      frameSize = readUint24BE(bytes, offset + 3)
    } else if (majorVersion === 3) {
      frameSize = readUint32BE(bytes, offset + 4)
      formatFlags = bytes[offset + 9]!
    } else {
      frameSize = readSyncSafe(bytes, offset + 4)
      formatFlags = bytes[offset + 9]!
    }
    if (frameSize === null || frameSize <= 0) {
      return null
    }
    const bodyStart = offset + headerBytes
    const nextOffset = bodyStart + frameSize
    if (nextOffset > tagEnd) {
      return null
    }

    const isPicture = majorVersion === 2 ? id === 'PIC' : id === 'APIC'
    if (isPicture) {
      const body = normalizeFrameBody(majorVersion, formatFlags, bytes.slice(bodyStart, nextOffset))
      const picture = body ? parsePictureFrame(majorVersion, body) : null
      if (picture) {
        if (picture.pictureType === FRONT_COVER) {
          if (!frontCover) {
            frontCover = picture.cover
          }
        } else if (!fallbackCover) {
          fallbackCover = picture.cover
        }
      }
    }
    offset = nextOffset
  }
  return frontCover ?? fallbackCover
}

/**
 * MP3 başındaki ID3v2.2 PIC veya v2.3/v2.4 APIC içinden JPEG/PNG kapak okur.
 * Network erişimi yoktur. Malformed/desteklenmeyen veri asla playback'i bozmaz.
 */
export function extractCoverArt(bytes: Uint8Array): CoverArt | null {
  try {
    return parseCoverArt(bytes)
  } catch {
    return null
  }
}
