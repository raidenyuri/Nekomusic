import { webcrypto } from 'node:crypto'
import { beforeEach } from 'vitest'

// jsdom her Node sürümünde Web Crypto expose etmez; renderer'ın kullandığı
// subtle ve randomUUID API'lerini Node'un aynı implementasyonuyla sağla.
if (!globalThis.crypto?.subtle || !globalThis.crypto.randomUUID) {
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: webcrypto })
}

beforeEach(() => {
  window.localStorage.clear()
})
