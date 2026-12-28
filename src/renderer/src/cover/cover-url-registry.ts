import { MAX_COVER_BYTES, type CoverArt } from './id3-cover'

interface CoverUrlEntry {
  url: string
  revoked: boolean
}

/** Kapak blob URL'lerini ses URL registry'sinden bağımsız ve exactly-once yönetir. */
export class CoverUrlRegistry {
  private readonly urls = new Map<string, CoverUrlEntry>()

  create(itemId: string, cover: CoverArt): string {
    const existing = this.urls.get(itemId)
    if (existing && !existing.revoked) {
      return existing.url
    }
    if (cover.bytes.byteLength === 0 || cover.bytes.byteLength > MAX_COVER_BYTES) {
      throw new Error('Kapak boyutu sınırların dışında')
    }
    if (cover.mimeType !== 'image/jpeg' && cover.mimeType !== 'image/png') {
      throw new Error('Desteklenmeyen kapak MIME tipi')
    }
    const blob = new Blob([new Uint8Array(cover.bytes)], { type: cover.mimeType })
    const url = URL.createObjectURL(blob)
    this.urls.set(itemId, { url, revoked: false })
    return url
  }

  getUrl(itemId: string): string | null {
    const entry = this.urls.get(itemId)
    return entry && !entry.revoked ? entry.url : null
  }

  has(itemId: string): boolean {
    const entry = this.urls.get(itemId)
    return entry !== undefined && !entry.revoked
  }

  revoke(itemId: string): void {
    const entry = this.urls.get(itemId)
    if (!entry || entry.revoked) {
      return
    }
    entry.revoked = true
    URL.revokeObjectURL(entry.url)
  }

  revokeAll(): void {
    for (const itemId of [...this.urls.keys()]) {
      this.revoke(itemId)
    }
  }

  get size(): number {
    return this.urls.size
  }
}
