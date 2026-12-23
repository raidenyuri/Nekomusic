import { webcrypto } from 'node:crypto'
import { beforeEach } from 'vitest'

// jsdom her Node sürümünde Web Crypto expose etmez; renderer'ın kullandığı
// standart subtle API'sini test ortamında Node'un aynı implementasyonuyla sağla.
if (!globalThis.crypto?.subtle) {
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: webcrypto })
}

beforeEach(() => {
  window.localStorage.clear()
})
