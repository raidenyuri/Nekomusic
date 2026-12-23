import { describe, expect, it } from 'vitest'
import {
  addPlaylist,
  createPlaylistId,
  deletePlaylist,
  MAX_PLAYLIST_NAME_LENGTH,
  PLAYLISTS_STORAGE_KEY,
  readPlaylists,
  renamePlaylist,
  togglePlaylistTrack,
  writePlaylists,
  type Playlist
} from '@renderer/playlists/playlists'

const LIBRARY_A = 'a'.repeat(64)
const LIBRARY_B = 'b'.repeat(64)

function emptyPlaylist(): Playlist {
  return { id: 'p1', name: 'Akşam', createdAt: 1, updatedAt: 1, tracks: [] }
}

describe('Çalma listesi modeli', () => {
  it('listeyi normalize edilmiş ad ve boş şarkı listesiyle oluşturur', () => {
    const result = addPlaylist([], ' p1 ', '  Akşam   sürüşü  ', 10)
    expect(result).toEqual([{ id: 'p1', name: 'Akşam sürüşü', createdAt: 10, updatedAt: 10, tracks: [] }])
  })

  it('boş, uzun ve tekrarlanan adları reddeder', () => {
    expect(() => addPlaylist([], 'p1', '   ')).toThrow('boş olamaz')
    expect(() => addPlaylist([], 'p1', 'x'.repeat(MAX_PLAYLIST_NAME_LENGTH + 1))).toThrow('en fazla')
    expect(() => addPlaylist([emptyPlaylist()], 'p2', 'akşam')).toThrow('zaten var')
    expect(() => addPlaylist([emptyPlaylist()], 'p1', 'Başka')).toThrow('kimliği zaten')
  })

  it('yeniden adlandırma kaydı korur ve silme yalnızca hedef listeyi kaldırır', () => {
    const first: Playlist = { ...emptyPlaylist(), tracks: [{ libraryId: LIBRARY_A, title: 'A', addedAt: 2 }] }
    const original = [first]
    const renamed = renamePlaylist(original, 'p1', '  Yeni   ad ', 5)
    expect(renamed[0]?.name).toBe('Yeni ad')
    expect(renamed[0]?.tracks).toEqual(original[0]?.tracks)
    expect(renamed[0]?.updatedAt).toBe(5)
    expect(() => renamePlaylist(original, 'missing', 'Ad')).toThrow('bulunamadı')

    const second = { ...emptyPlaylist(), id: 'p2', name: 'İkinci' }
    expect(deletePlaylist([first, second], 'p1')).toEqual([second])
  })

  it('şarkıyı içerik kimliğiyle bir kez ekler ve ikinci toggle işleminde çıkarır', () => {
    const added = togglePlaylistTrack([emptyPlaylist()], 'p1', { libraryId: LIBRARY_A, title: ' Şarkı   A ' }, 7)
    expect(added[0]?.tracks).toEqual([{ libraryId: LIBRARY_A, title: 'Şarkı A', addedAt: 7 }])
    expect(added[0]?.updatedAt).toBe(7)

    const removed = togglePlaylistTrack(added, 'p1', { libraryId: LIBRARY_A, title: 'Şarkı A' }, 8)
    expect(removed[0]?.tracks).toEqual([])
    expect(removed[0]?.updatedAt).toBe(8)
  })

  it('farklı içerikleri korur; geçici kuyruk kimliğini ve eksik listeyi reddeder', () => {
    const withA = togglePlaylistTrack([emptyPlaylist()], 'p1', { libraryId: LIBRARY_A, title: 'A' }, 2)
    const withBoth = togglePlaylistTrack(withA, 'p1', { libraryId: LIBRARY_B, title: 'B' }, 3)
    expect(withBoth[0]?.tracks.map((track) => track.libraryId)).toEqual([LIBRARY_A, LIBRARY_B])
    expect(() => togglePlaylistTrack(withBoth, 'p1', { libraryId: 'q-1', title: 'Geçici' })).toThrow('içerik kimliği')
    expect(() => togglePlaylistTrack(withBoth, 'missing', { libraryId: LIBRARY_A, title: 'A' })).toThrow('bulunamadı')
  })

  it('güvenli ve farklı liste kimlikleri üretir', () => {
    const first = createPlaylistId()
    const second = createPlaylistId()
    expect(first).toMatch(/^[0-9a-f-]{36}$/)
    expect(second).not.toBe(first)
  })
})

describe('Çalma listesi depolama', () => {
  it('depolama turunda yalnızca opak kimlik, başlık ve zamanları korur', () => {
    const playlist = togglePlaylistTrack([emptyPlaylist()], 'p1', { libraryId: LIBRARY_A, title: 'A' }, 2)
    expect(writePlaylists(playlist)).toBeNull()
    const raw = window.localStorage.getItem(PLAYLISTS_STORAGE_KEY) ?? ''
    expect(raw).not.toContain('/home')
    expect(raw).not.toContain('q-1')
    expect(readPlaylists()).toEqual({ playlists: playlist, error: null })
  })

  it('bozuk JSON ve erişilemeyen depolamada çökmeden uyarı döner', () => {
    window.localStorage.setItem(PLAYLISTS_STORAGE_KEY, '{bozuk')
    expect(readPlaylists().playlists).toEqual([])
    expect(readPlaylists().error).toContain('okunamadı')

    const result = readPlaylists({ getItem: () => { throw new Error('engellendi') } })
    expect(result.playlists).toEqual([])
    expect(result.error).toContain('okunamadı')
  })

  it('geçersiz kayıtları, tekrarlanan adları ve şarkıları atlar', () => {
    const valid = emptyPlaylist()
    window.localStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify([
      valid,
      { ...valid, id: 'p2', name: 'akşam' },
      { ...valid, id: 'p3', name: 'Geçerli', tracks: [
        { libraryId: LIBRARY_A, title: 'A', addedAt: 1 },
        { libraryId: LIBRARY_A, title: 'Tekrar', addedAt: 2 },
        { libraryId: 'bozuk', title: 'Geçersiz', addedAt: 3 }
      ] }
    ]))
    const result = readPlaylists()
    expect(result.playlists.map((playlist) => playlist.id)).toEqual(['p1', 'p3'])
    expect(result.playlists[1]?.tracks).toHaveLength(1)
    expect(result.error).toContain('atlandı')
  })

  it('yazma hatasını Türkçe uyarıya çevirir', () => {
    const error = writePlaylists([], { setItem: () => { throw new Error('kota') } })
    expect(error).toContain('kaydedilemedi')
  })
})
