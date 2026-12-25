import { useState, type FormEvent, type JSX } from 'react'
import { MAX_PLAYLIST_NAME_LENGTH, type Playlist } from '../playlists/playlists'
import type { CollectionKind } from './CollectionDetail'
import { HeartIcon, LibraryIcon, PlaylistIcon, PlusIcon } from './LibraryIcons'

export interface PlaylistControlsProps {
  playlists: readonly Playlist[]
  selectedPlaylist: Playlist | null
  openCollection: CollectionKind | null
  busy?: boolean
  detailOpen?: boolean
  libraryCount: number
  favoriteCount: number
  onOpenLibrary: () => void
  onOpenFavorites: () => void
  onSelect: (id: string | null) => void
  onCreate: (name: string) => boolean
  onRename: (name: string) => boolean
  onDelete: () => void
}

type FormMode = 'closed' | 'create' | 'rename'

export default function PlaylistControls({
  playlists,
  selectedPlaylist,
  openCollection,
  busy = false,
  detailOpen = false,
  libraryCount,
  favoriteCount,
  onOpenLibrary,
  onOpenFavorites,
  onSelect,
  onCreate,
  onRename,
  onDelete
}: PlaylistControlsProps): JSX.Element {
  const [mode, setMode] = useState<FormMode>('closed')
  const [name, setName] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const selectedPlaylistDetail = openCollection === 'playlist' ? selectedPlaylist : null
  const showCards = !detailOpen

  const closeForm = (): void => {
    setMode('closed')
    setName('')
  }

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const succeeded = mode === 'create' ? onCreate(name) : onRename(name)
    if (succeeded) {
      closeForm()
    }
  }

  return (
    <div
      className={detailOpen ? 'playlist-controls playlist-library playlist-library--detail' : 'playlist-controls playlist-library'}
      role="group"
      aria-label="Ortak kitaplık, favoriler ve çalma listeleri"
    >
      {showCards ? (
        <button
          type="button"
          className="playlist-new-button"
          disabled={busy}
          onClick={() => {
            setMode('create')
            setName('')
            setConfirmDelete(false)
          }}
        >
          <PlusIcon />
          Yeni liste
        </button>
      ) : null}

      {mode !== 'closed' ? (
        <form className="playlist-form" onSubmit={submit}>
          <label className="sr-only" htmlFor="playlist-name">Çalma listesi adı</label>
          <input
            id="playlist-name"
            className="playlist-name-input"
            aria-label="Çalma listesi adı"
            value={name}
            maxLength={MAX_PLAYLIST_NAME_LENGTH}
            placeholder="Örn. Akşam sürüşü"
            autoFocus
            disabled={busy}
            onChange={(event) => {
              setName(event.target.value)
            }}
          />
          <button type="submit" className="icon-button playlist-action" disabled={busy}>
            {mode === 'create' ? 'Oluştur' : 'Adı Kaydet'}
          </button>
          <button type="button" className="icon-button playlist-action" disabled={busy} onClick={closeForm}>
            Vazgeç
          </button>
        </form>
      ) : null}

      {showCards ? (
        <>
          <div className="library-card-list library-card-list--primary">
            <button
              type="button"
              className={openCollection === 'library' ? 'library-card library-card--selected' : 'library-card'}
              aria-label={`Tüm şarkılar, ${libraryCount} şarkı`}
              aria-current={openCollection === 'library' ? 'true' : undefined}
              disabled={busy}
              onClick={() => {
                onOpenLibrary()
                closeForm()
                setConfirmDelete(false)
              }}
            >
              <span className="library-card-icon" aria-hidden="true"><LibraryIcon /></span>
              <span className="library-card-copy">
                <span className="library-card-name">Tüm şarkılar</span>
                <span className="library-card-count">{libraryCount} şarkı</span>
              </span>
            </button>

            <button
              type="button"
              className={openCollection === 'favorites' ? 'library-card library-card--favorites library-card--selected' : 'library-card library-card--favorites'}
              aria-label={`Favoriler, ${favoriteCount} şarkı`}
              aria-current={openCollection === 'favorites' ? 'true' : undefined}
              disabled={busy}
              onClick={() => {
                onOpenFavorites()
                closeForm()
                setConfirmDelete(false)
              }}
            >
              <span className="library-card-icon library-card-icon--favorites" aria-hidden="true"><HeartIcon filled /></span>
              <span className="library-card-copy">
                <span className="library-card-name">Favoriler</span>
                <span className="library-card-count">{favoriteCount} şarkı</span>
              </span>
            </button>
          </div>

          <h3 className="library-section-title">ÇALMA LİSTELERİM</h3>
          {playlists.length > 0 ? (
            <div className="library-card-list">
              {playlists.map((playlist) => {
                const selected = selectedPlaylistDetail?.id === playlist.id
                return (
                  <button
                    type="button"
                    key={playlist.id}
                    className={selected ? 'library-card library-card--selected' : 'library-card'}
                    aria-label={`${playlist.name}, ${playlist.tracks.length} şarkı`}
                    aria-current={selected ? 'true' : undefined}
                    disabled={busy}
                    onClick={() => {
                      onSelect(playlist.id)
                      closeForm()
                      setConfirmDelete(false)
                    }}
                  >
                    <span className="library-card-icon library-card-icon--playlist" aria-hidden="true">
                      <PlaylistIcon active={selected} />
                    </span>
                    <span className="library-card-copy">
                      <span className="library-card-name">{playlist.name}</span>
                      <span className="library-card-count">{playlist.tracks.length} şarkı</span>
                    </span>
                  </button>
                )
              })}
            </div>
          ) : (
            <p className="playlist-hint">Henüz çalma listen yok. Yeni liste düğmesiyle ilk listeni oluştur.</p>
          )}
        </>
      ) : null}

      {selectedPlaylistDetail ? (
        <div className="playlist-card-actions" role="group" aria-label={`${selectedPlaylistDetail.name} liste işlemleri`}>
          <button
            type="button"
            className="icon-button playlist-action"
            disabled={busy}
            onClick={() => {
              setMode('rename')
              setName(selectedPlaylistDetail.name)
              setConfirmDelete(false)
            }}
          >
            Adı Değiştir
          </button>
          <button
            type="button"
            className="icon-button playlist-action playlist-action--danger"
            disabled={busy}
            onClick={() => {
              closeForm()
              setConfirmDelete(true)
            }}
          >
            Listeyi Sil
          </button>
        </div>
      ) : null}

      {confirmDelete && selectedPlaylistDetail ? (
        <div className="playlist-delete-confirm" role="group" aria-label="Çalma listesini silme onayı">
          <span>‘{selectedPlaylistDetail.name}’ listesi silinsin mi? Kuyruk, ortak kitaplık ve favoriler etkilenmez.</span>
          <button
            type="button"
            className="icon-button playlist-action playlist-action--danger"
            disabled={busy}
            onClick={() => {
              setConfirmDelete(false)
              onDelete()
            }}
          >
            Silmeyi Onayla
          </button>
          <button
            type="button"
            className="icon-button playlist-action"
            disabled={busy}
            onClick={() => {
              setConfirmDelete(false)
            }}
          >
            Vazgeç
          </button>
        </div>
      ) : null}

      {showCards ? (
        <p className="playlist-hint playlist-library-hint">
          Bir kart koleksiyon detayını bu sekmede açar. Şarkılar ortak kitaplıktan çalınır veya aktif kuyruğa eklenir.
        </p>
      ) : null}
    </div>
  )
}
