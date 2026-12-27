import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(import.meta.dirname, '..')
const PNG_SHA256 = '0dcfa6f893bf30def107724d779542c9dd91b33d67ab40fd9f77c81dee30c1b9'
const ICO_SHA256 = '319ebbada3bc1a0dadae416282fffbb2d122f81173391a2df6b2385ac85f4b5e'
const EXPECTED_ICON_SIZES = [16, 24, 32, 48, 64, 128, 256]

function readAsset(name: string): Buffer {
  const encoded = readFileSync(join(ROOT, 'branding', name), 'utf8').replace(/\s/g, '')
  const bytes = Buffer.from(encoded, 'base64')
  expect(bytes.toString('base64')).toBe(encoded)
  return bytes
}

function sha256(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex')
}

describe('NekoMusic marka varlıkları', () => {
  it('uygulama logosu 256x256 PNG ve beklenen hash değerindedir', () => {
    const png = readAsset('nekomusic-logo.png.base64')
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
    expect(png.readUInt32BE(16)).toBe(256)
    expect(png.readUInt32BE(20)).toBe(256)
    expect(sha256(png)).toBe(PNG_SHA256)
  })

  it('Windows ICO yedi boyutu içerir ve beklenen hash değerindedir', () => {
    const ico = readAsset('nekomusic-icon.ico.base64')
    expect(ico.readUInt16LE(0)).toBe(0)
    expect(ico.readUInt16LE(2)).toBe(1)
    const count = ico.readUInt16LE(4)
    expect(count).toBe(EXPECTED_ICON_SIZES.length)
    const sizes = Array.from({ length: count }, (_value, index) => {
      const entry = 6 + index * 16
      const width = ico.readUInt8(entry)
      const dataLength = ico.readUInt32LE(entry + 8)
      const dataOffset = ico.readUInt32LE(entry + 12)
      expect(dataOffset + dataLength).toBeLessThanOrEqual(ico.length)
      return width === 0 ? 256 : width
    })
    expect(sizes).toEqual(EXPECTED_ICON_SIZES)
    expect(sha256(ico)).toBe(ICO_SHA256)
  })
})
