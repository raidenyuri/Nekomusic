/**
 * Kuyruk girdilerine ait object URL registry. Her URL bir kuyruk girdisine
 * aittir ve en fazla bir kez revoke edilir. Bir track hâlâ kuyruktaysa
 * URL'si revoke edilmez; yalnızca girdi kuyruktan çıktığında serbest kalır.
 */
export class ObjectUrlRegistry {
  private readonly urls = new Map<string, { url: string; revoked: boolean }>()

  create(itemId: string, bytes: Uint8Array, mimeType = 'audio/mpeg'): string {
    const existing = this.urls.get(itemId)
    if (existing && !existing.revoked) {
      return existing.url
    }
    const blob = new Blob([new Uint8Array(bytes)], { type: mimeType })
    const url = URL.createObjectURL(blob)
    this.urls.set(itemId, { url, revoked: false })
    return url
  }

  getUrl(itemId: string): string | null {
    const entry = this.urls.get(itemId)
    if (!entry || entry.revoked) {
      return null
    }
    return entry.url
  }

  has(itemId: string): boolean {
    const entry = this.urls.get(itemId)
    return entry !== undefined && !entry.revoked
  }

  /** Exactly-once revoke; ikinci çağrı no-op'tir. */
  revoke(itemId: string): void {
    const entry = this.urls.get(itemId)
    if (!entry || entry.revoked) {
      return
    }
    entry.revoked = true
    URL.revokeObjectURL(entry.url)
  }

  /** Kalan tüm URL'ler revoke edilir (unmount cleanup; exactly-once). */
  revokeAll(): void {
    for (const itemId of [...this.urls.keys()]) {
      this.revoke(itemId)
    }
  }

  get size(): number {
    return this.urls.size
  }
}
