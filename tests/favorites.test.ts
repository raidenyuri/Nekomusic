import { describe, expect, it } from 'vitest'
import {
  FAVORITES_STORAGE_KEY,
  getTrackLibraryId,
  isFavorite,
  readFavorites,
  toggleFavorite,
  writeFavorites,
  type FavoriteTrack
} from '@renderer/favorites/favorites'

const FAVORITE: FavoriteTrack = { libraryId: 'hash-a', title: 'Şarkı A', favoritedAt: 123 }

describe('favoriler veri modeli', () => {
  it('geçici kuyruk ID\'si yerine içerik kimliğini kullanır', () => {
    const added = toggleFavorite([], { id: 'q-1', libraryId: 'hash-a', title: 'Şarkı A' }, 123)
    expect(added).toEqual([FAVORITE])
    expect(isFavorite(added, { id: 'q-2', libraryId: 'hash-a' })).toBe(true)
    expect(getTrackLibraryId({ id: 'q-2', libraryId: 'hash-a' })).toBe('hash-a')

    const removed = toggleFavorite(added, { id: 'q-2', libraryId: 'hash-a', title: 'Şarkı A' }, 456)
    expect(removed).toEqual([])
  })

  it('eski veya test girdisinde libraryId yoksa kuyruk ID sine düşer', () => {
    const added = toggleFavorite([], { id: 'q-1', title: 'Şarkı A' }, 123)
    expect(added[0]?.libraryId).toBe('q-1')
  })

  it('depolama turu favorileri korur', () => {
    const values = new Map<string, string>()
    const storage = {
      getItem: (key: string): string | null => values.get(key) ?? null,
      setItem: (key: string, value: string): void => {
        values.set(key, value)
      }
    }

    expect(writeFavorites([FAVORITE], storage)).toBeNull()
    expect(values.has(FAVORITES_STORAGE_KEY)).toBe(true)
    expect(readFavorites(storage)).toEqual({ favorites: [FAVORITE], error: null })
  })

  it('geçersiz kayıtları atlar ve aynı içeriği tekilleştirir', () => {
    const storage = {
      getItem: (): string => JSON.stringify([
        FAVORITE,
        FAVORITE,
        { libraryId: '', title: 'Geçersiz', favoritedAt: 1 },
        null
      ])
    }
    const result = readFavorites(storage)
    expect(result.favorites).toEqual([FAVORITE])
    expect(result.error).toContain('atlandı')
  })

  it('bozuk JSON ve depolama hatası uygulamayı çökertmez', () => {
    expect(readFavorites({ getItem: () => '{bozuk' })).toEqual({
      favorites: [],
      error: 'Kayıtlı favoriler okunamadı; yeni bir liste başlatıldı.'
    })
    expect(readFavorites({
      getItem: () => {
        throw new Error('erişim yok')
      }
    }).error).toContain('okunamadı')
  })

  it('yazma hatasında kullanıcıya gösterilecek uyarı döner', () => {
    const error = writeFavorites([FAVORITE], {
      setItem: () => {
        throw new Error('kota dolu')
      }
    })
    expect(error).toContain('kaydedilemedi')
    expect(error).toContain('yalnızca bu oturumda')
  })
})
