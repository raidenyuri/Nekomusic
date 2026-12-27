import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(import.meta.dirname, '..')
const OUTPUT_DIR = join(ROOT, 'build', 'branding')
const EXPECTED_ICON_SIZES = [16, 24, 32, 48, 64, 128, 256]
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function readBase64Asset(relativePath) {
  const encoded = readFileSync(join(ROOT, relativePath), 'utf8').replace(/\s/g, '')
  if (encoded.length === 0 || encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) {
    throw new Error(`Geçersiz base64 marka varlığı: ${relativePath}`)
  }
  const bytes = Buffer.from(encoded, 'base64')
  if (bytes.toString('base64') !== encoded) {
    throw new Error(`Base64 kanonik değil: ${relativePath}`)
  }
  return bytes
}

function verifyPng(bytes) {
  if (bytes.length < 24 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('NekoMusic logo PNG imzası geçersiz')
  }
  const width = bytes.readUInt32BE(16)
  const height = bytes.readUInt32BE(20)
  if (width !== 256 || height !== 256) {
    throw new Error(`NekoMusic logo boyutu 256x256 olmalı; bulunan: ${width}x${height}`)
  }
}

function verifyIco(bytes, png) {
  if (bytes.length < 6 || bytes.readUInt16LE(0) !== 0 || bytes.readUInt16LE(2) !== 1) {
    throw new Error('NekoMusic ICO başlığı geçersiz')
  }
  const count = bytes.readUInt16LE(4)
  if (count !== EXPECTED_ICON_SIZES.length) {
    throw new Error(`ICO içinde ${EXPECTED_ICON_SIZES.length} boyut bekleniyordu; bulunan: ${count}`)
  }
  const sizes = []
  for (let index = 0; index < count; index += 1) {
    const entry = 6 + index * 16
    if (entry + 16 > bytes.length) {
      throw new Error(`ICO girdi ${index} başlığı eksik`)
    }
    const width = bytes.readUInt8(entry)
    const height = bytes.readUInt8(entry + 1)
    const dataLength = bytes.readUInt32LE(entry + 8)
    const dataOffset = bytes.readUInt32LE(entry + 12)
    const size = width === 0 ? 256 : width
    if (height !== width || dataLength < 8 || dataOffset + dataLength > bytes.length) {
      throw new Error(`ICO girdi ${index} boyut veya veri aralığı geçersiz`)
    }
    const data = bytes.subarray(dataOffset, dataOffset + dataLength)
    if (size === 256) {
      if (!data.equals(png)) {
        throw new Error('ICO içindeki 256x256 PNG, uygulama logosuyla aynı değil')
      }
    } else if (dataLength < 40 || data.readUInt32LE(0) !== 40) {
      throw new Error(`ICO girdi ${index} BMP başlığı geçersiz`)
    }
    sizes.push(size)
  }
  if (JSON.stringify(sizes) !== JSON.stringify(EXPECTED_ICON_SIZES)) {
    throw new Error(`ICO boyutları beklenenden farklı: ${sizes.join(', ')}`)
  }
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}

const png = readBase64Asset('branding/nekomusic-logo.png.base64')
const ico = readBase64Asset('branding/nekomusic-icon.ico.base64')
verifyPng(png)
verifyIco(ico, png)

mkdirSync(OUTPUT_DIR, { recursive: true })
writeFileSync(join(OUTPUT_DIR, 'nekomusic-icon.png'), png)
writeFileSync(join(OUTPUT_DIR, 'nekomusic-icon.ico'), ico)

console.log(`NekoMusic marka varlıkları hazır: PNG ${png.length} bayt, ICO ${ico.length} bayt`)
console.log(`PNG SHA-256: ${sha256(png)}`)
console.log(`ICO SHA-256: ${sha256(ico)}`)
