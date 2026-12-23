export const PLAYLISTS_STORAGE_KEY = 'nekomusic.playlists.v1'
export const MAX_PLAYLIST_NAME_LENGTH = 80

const LIBRARY_ID_PATTERN = /^[a-f0-9]{64}$/

export interface PlaylistTrack {
  /** Dosya içeriğinin SHA-256 kimliği; geçici kuyruk ID'si veya dosya yolu değildir. */
  libraryId: string
  title: string
  addedAt: number
}

export interface Playlist {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  tracks: PlaylistTrack[]
}

export interface PlaylistTrackInput {
  title: string
  libraryId?: string
}

export interface ReadPlaylistsResult {
  playlists: Playlist[]
  error: string | null
}

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

function validatedName(value: string): string {
  const name = normalizeName(value)
  if (!name) {
    throw new Error('Çalma listesi adı boş olamaz.')
  }
  if (name.length > MAX_PLAYLIST_NAME_LENGTH) {
    throw new Error(`Çalma listesi adı en fazla ${MAX_PLAYLIST_NAME_LENGTH} karakter olabilir.`)
  }
  return name
}

function assertUniqueName(playlists: readonly Playlist[], name: string, excludeId?: string): void {
  const folded = name.toLocaleLowerCase('tr-TR')
  if (playlists.some((playlist) => playlist.id !== excludeId && playlist.name.toLocaleLowerCase('tr-TR') === folded)) {
    throw new Error('Bu adda bir çalma listesi zaten var.')
  }
}

function validTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

export function createPlaylistId(): string {
  if (!globalThis.crypto?.randomUUID) {
    throw new Error('Çalma listesi kimliği oluşturulamadı. Lütfen tekrar deneyin.')
  }
  return globalThis.crypto.randomUUID()
}

export function addPlaylist(
  playlists: readonly Playlist[],
  id: string,
  name: string,
  now: number = Date.now()
): Playlist[] {
  const cleanId = id.trim()
  if (!cleanId) {
    throw new Error('Çalma listesi kimliği boş olamaz.')
  }
  if (playlists.some((playlist) => playlist.id === cleanId)) {
    throw new Error('Bu çalma listesi kimliği zaten kullanılıyor.')
  }
  const cleanName = validatedName(name)
  assertUniqueName(playlists, cleanName)
  return [...playlists, { id: cleanId, name: cleanName, createdAt: now, updatedAt: now, tracks: [] }]
}

export function renamePlaylist(
  playlists: readonly Playlist[],
  id: string,
  name: string,
  now: number = Date.now()
): Playlist[] {
  if (!playlists.some((playlist) => playlist.id === id)) {
    throw new Error('Çalma listesi bulunamadı.')
  }
  const cleanName = validatedName(name)
  assertUniqueName(playlists, cleanName, id)
  return playlists.map((playlist) => playlist.id === id
    ? { ...playlist, name: cleanName, updatedAt: now }
    : playlist)
}

export function deletePlaylist(playlists: readonly Playlist[], id: string): Playlist[] {
  if (!playlists.some((playlist) => playlist.id === id)) {
    throw new Error('Çalma listesi bulunamadı.')
  }
  return playlists.filter((playlist) => playlist.id !== id)
}

/** Aynı içerik kimliği listede varsa çıkarır, yoksa tek kayıt olarak ekler. */
export function togglePlaylistTrack(
  playlists: readonly Playlist[],
  playlistId: string,
  item: PlaylistTrackInput,
  now: number = Date.now()
): Playlist[] {
  const playlist = playlists.find((candidate) => candidate.id === playlistId)
  if (!playlist) {
    throw new Error('Çalma listesi bulunamadı.')
  }
  const libraryId = item.libraryId?.trim() ?? ''
  if (!LIBRARY_ID_PATTERN.test(libraryId)) {
    throw new Error('Geçerli şarkı içerik kimliği olmadan çalma listesine ekleme yapılamaz.')
  }
  const title = normalizeName(item.title)
  if (!title) {
    throw new Error('Şarkı başlığı boş olamaz.')
  }
  const exists = playlist.tracks.some((track) => track.libraryId === libraryId)
  const tracks = exists
    ? playlist.tracks.filter((track) => track.libraryId !== libraryId)
    : [...playlist.tracks, { libraryId, title, addedAt: now }]
  return playlists.map((candidate) => candidate.id === playlistId
    ? { ...candidate, tracks, updatedAt: now }
    : candidate)
}

function sanitizeTracks(value: unknown): { tracks: PlaylistTrack[]; skipped: boolean } {
  if (!Array.isArray(value)) {
    return { tracks: [], skipped: true }
  }
  const byLibraryId = new Map<string, PlaylistTrack>()
  let skipped = false
  for (const entry of value as unknown[]) {
    if (typeof entry !== 'object' || entry === null) {
      skipped = true
      continue
    }
    const candidate = entry as Record<string, unknown>
    const libraryId = typeof candidate.libraryId === 'string' ? candidate.libraryId.trim() : ''
    const title = typeof candidate.title === 'string' ? normalizeName(candidate.title) : ''
    const addedAt = candidate.addedAt
    if (!LIBRARY_ID_PATTERN.test(libraryId) || !title || !validTimestamp(addedAt)) {
      skipped = true
      continue
    }
    if (byLibraryId.has(libraryId)) {
      skipped = true
      continue
    }
    byLibraryId.set(libraryId, { libraryId, title, addedAt })
  }
  return { tracks: [...byLibraryId.values()], skipped }
}

function sanitizePlaylists(value: unknown): { playlists: Playlist[]; skipped: boolean } {
  if (!Array.isArray(value)) {
    return { playlists: [], skipped: true }
  }
  const playlists: Playlist[] = []
  const ids = new Set<string>()
  const names = new Set<string>()
  let skipped = false
  for (const entry of value as unknown[]) {
    if (typeof entry !== 'object' || entry === null) {
      skipped = true
      continue
    }
    const candidate = entry as Record<string, unknown>
    const id = typeof candidate.id === 'string' ? candidate.id.trim() : ''
    const name = typeof candidate.name === 'string' ? normalizeName(candidate.name) : ''
    const foldedName = name.toLocaleLowerCase('tr-TR')
    const createdAt = candidate.createdAt
    const updatedAt = candidate.updatedAt
    if (
      !id ||
      !name ||
      name.length > MAX_PLAYLIST_NAME_LENGTH ||
      !validTimestamp(createdAt) ||
      !validTimestamp(updatedAt) ||
      ids.has(id) ||
      names.has(foldedName)
    ) {
      skipped = true
      continue
    }
    const sanitizedTracks = sanitizeTracks(candidate.tracks)
    skipped = skipped || sanitizedTracks.skipped
    ids.add(id)
    names.add(foldedName)
    playlists.push({
      id,
      name,
      createdAt,
      updatedAt,
      tracks: sanitizedTracks.tracks
    })
  }
  return { playlists, skipped }
}

/** Bozuk veya erişilemeyen depolama uygulamayı çökertmez. */
export function readPlaylists(storage?: Pick<Storage, 'getItem'>): ReadPlaylistsResult {
  try {
    const target = storage ?? window.localStorage
    const raw = target.getItem(PLAYLISTS_STORAGE_KEY)
    if (raw === null) {
      return { playlists: [], error: null }
    }
    const parsed = sanitizePlaylists(JSON.parse(raw) as unknown)
    return {
      playlists: parsed.playlists,
      error: parsed.skipped ? 'Bazı kayıtlı çalma listeleri okunamadı ve geçersiz kayıtlar atlandı.' : null
    }
  } catch {
    return { playlists: [], error: 'Kayıtlı çalma listeleri okunamadı; yeni bir liste başlatıldı.' }
  }
}

/** Başarısızsa kullanıcıya gösterilecek Türkçe uyarı, başarılıysa null döner. */
export function writePlaylists(
  playlists: readonly Playlist[],
  storage?: Pick<Storage, 'setItem'>
): string | null {
  try {
    const target = storage ?? window.localStorage
    target.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(playlists))
    return null
  } catch {
    return 'Çalma listeleri kalıcı olarak kaydedilemedi; değişiklikler yalnızca bu oturumda geçerli.'
  }
}
