export const FAVORITES_STORAGE_KEY = 'nekomusic.favorites.v1'

export interface FavoriteTrack {
  /** Dosya içeriğinin SHA-256 kimliği; kuyruk satırının geçici ID'si değildir. */
  libraryId: string
  title: string
  favoritedAt: number
}

export interface FavoriteItem {
  id: string
  title: string
  libraryId?: string
}

export interface ReadFavoritesResult {
  favorites: FavoriteTrack[]
  error: string | null
}

export function getTrackLibraryId(item: { id: string; libraryId?: string }): string {
  const libraryId = item.libraryId?.trim()
  return libraryId || item.id
}

export function isFavorite(favorites: readonly FavoriteTrack[], item: { id: string; libraryId?: string }): boolean {
  const libraryId = getTrackLibraryId(item)
  return favorites.some((favorite) => favorite.libraryId === libraryId)
}

/** Favori ekler veya aynı içerik zaten favoriyse çıkarır. */
export function toggleFavorite(
  favorites: readonly FavoriteTrack[],
  item: FavoriteItem,
  favoritedAt: number = Date.now()
): FavoriteTrack[] {
  const libraryId = getTrackLibraryId(item)
  if (favorites.some((favorite) => favorite.libraryId === libraryId)) {
    return favorites.filter((favorite) => favorite.libraryId !== libraryId)
  }
  return [...favorites, { libraryId, title: item.title, favoritedAt }]
}

function sanitizeFavorites(value: unknown): { favorites: FavoriteTrack[]; skipped: boolean } {
  if (!Array.isArray(value)) {
    return { favorites: [], skipped: true }
  }

  const byLibraryId = new Map<string, FavoriteTrack>()
  let skipped = false
  for (const entry of value as unknown[]) {
    if (typeof entry !== 'object' || entry === null) {
      skipped = true
      continue
    }
    const candidate = entry as Record<string, unknown>
    const libraryId = typeof candidate.libraryId === 'string' ? candidate.libraryId.trim() : ''
    const title = typeof candidate.title === 'string' ? candidate.title.trim() : ''
    const favoritedAt = candidate.favoritedAt
    if (
      !libraryId ||
      !title ||
      typeof favoritedAt !== 'number' ||
      !Number.isFinite(favoritedAt) ||
      favoritedAt < 0
    ) {
      skipped = true
      continue
    }
    if (!byLibraryId.has(libraryId)) {
      byLibraryId.set(libraryId, { libraryId, title, favoritedAt })
    }
  }
  return { favorites: [...byLibraryId.values()], skipped }
}

/** Bozuk veya erişilemeyen depolama uygulamayı çökertmez. */
export function readFavorites(storage?: Pick<Storage, 'getItem'>): ReadFavoritesResult {
  try {
    const target = storage ?? window.localStorage
    const raw = target.getItem(FAVORITES_STORAGE_KEY)
    if (raw === null) {
      return { favorites: [], error: null }
    }
    const parsed = sanitizeFavorites(JSON.parse(raw) as unknown)
    return {
      favorites: parsed.favorites,
      error: parsed.skipped ? 'Bazı kayıtlı favoriler okunamadı ve atlandı.' : null
    }
  } catch {
    return { favorites: [], error: 'Kayıtlı favoriler okunamadı; yeni bir liste başlatıldı.' }
  }
}

/** Başarısızsa kullanıcıya gösterilecek Türkçe uyarı, başarılıysa null döner. */
export function writeFavorites(
  favorites: readonly FavoriteTrack[],
  storage?: Pick<Storage, 'setItem'>
): string | null {
  try {
    const target = storage ?? window.localStorage
    target.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites))
    return null
  } catch {
    return 'Favoriler kalıcı olarak kaydedilemedi; değişiklikler yalnızca bu oturumda geçerli.'
  }
}
