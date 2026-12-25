import { useState, type FormEvent, type JSX } from 'react'
import { MAX_PLAYLIST_NAME_LENGTH, type Playlist } from '../playlists/playlists'
import { HeartIcon, PlaylistIcon, PlusIcon } from './LibraryIcons'

export interface PlaylistControlsProps {
  playlists: Playlist[]
  selectedPlaylist: Playlist | null
  filterActive: boolean
  busy?: boolean
  variant?: 'toolbar' | 'cards'
  favoriteCount?: number
  onOpenFavorites?: () => void
  onSelect: (id: string | null) => void
  onCreate: (name: string) => boolean
  onRename: (name: string) => boolean
  onDelete: () => void
  onFilterChange: (active: boolean) => void
}

type FormMode = 'closed' | 'create' | 'rename'

export default function PlaylistControls({
  playlists,
  selectedPlaylist,
  filterActive,
  busy = false,
  variant = 'toolbar',
  favoriteCount = 0,
  onOpenFavorites,
  onSelect,
  onCreate,
  onRename,
  onDelete,
  onFilterChange
}: PlaylistControlsProps): JSX.Element {
  const [mode, setMode] = useState<FormMode>('closed')
  const [name, setName] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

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

  if (variant === 'cards') {
    return (
      <div className="playlist-controls playlist-library" role="group" aria-label="Favoriler ve çalma listeleri">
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

        {mode === 'create' ? (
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
              Oluştur
            </button>
            <button type="button" className="icon-button playlist-action" disabled={busy} onClick={closeForm}>
              Vazgeç
            </button>
          </form>
        ) : null}

        <div className="library-card-list">
          <button
            type="button"
            className="library-card library-card--favorites"
            aria-label={`Favoriler, ${favoriteCount} şarkı`}
            disabled={!onOpenFavorites}
            onClick={onOpenFavorites}
          >
            <span className="library-card-icon library-card-icon--favorites" aria-hidden="true">
              <HeartIcon filled />
            </span>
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
              const selected = selectedPlaylist?.id === playlist.id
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

        <p className="playlist-hint playlist-library-hint">
          Bir kartı seçtiğinde ilgili filtre Kuyruk görünümünde açılır. Yeniden adlandırma ve silme araçları Kuyruk’ta kalır.
        </p>
      </div>
    )
  }

  return (
    <div className="playlist-controls" role="group" aria-label="Çalma listesi yönetimi">
      <div className="playlist-toolbar">
        <select
          className="playlist-select"
          aria-label="Çalma listesi"
          value={selectedPlaylist?.id ?? ''}
          disabled={busy || playlists.length === 0}
          title={playlists.length === 0 ? 'Önce bir çalma listesi oluştur' : 'Şarkı eklemek veya filtrelemek için çalma listesi seç'}
          onChange={(event) => {
            onSelect(event.target.value || null)
            closeForm()
            setConfirmDelete(false)
          }}
        >
          <option value="">{playlists.length === 0 ? 'Önce liste oluştur' : 'Liste seç'}</option>
          {playlists.map((playlist) => (
            <option key={playlist.id} value={playlist.id}>
              {playlist.name} ({playlist.tracks.length})
            </option>
          ))}
        </select>
        <button
          type="button"
          className="icon-button playlist-action"
          disabled={busy}
          onClick={() => {
            setMode('create')
            setName('')
            setConfirmDelete(false)
          }}
        >
          Yeni Liste
        </button>
        {selectedPlaylist ? (
          <>
            <button
              type="button"
              className="icon-button playlist-action"
              disabled={busy}
              onClick={() => {
                setMode('rename')
                setName(selectedPlaylist.name)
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
          </>
        ) : null}
        <button
          type="button"
          className={filterActive ? 'icon-button playlist-action playlist-filter playlist-filter--active' : 'icon-button playlist-action playlist-filter'}
          aria-pressed={filterActive}
          disabled={busy || !selectedPlaylist}
          title={selectedPlaylist ? 'Filtre yalnızca görünür satırları değiştirir' : 'Filtrelemek için önce çalma listesi seç'}
          onClick={() => {
            onFilterChange(!filterActive)
          }}
        >
          {filterActive ? 'Liste Filtresini Kapat' : 'Listeyi Filtrele'}
        </button>
      </div>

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

      {confirmDelete && selectedPlaylist ? (
        <div className="playlist-delete-confirm" role="group" aria-label="Çalma listesini silme onayı">
          <span>‘{selectedPlaylist.name}’ listesi silinsin mi? Kuyruk ve favoriler etkilenmez.</span>
          <button
            type="button"
            className="icon-button playlist-action playlist-action--danger"
            disabled={busy}
            onClick={onDelete}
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

      <p className="playlist-hint">
        {selectedPlaylist
          ? filterActive
            ? 'Filtre yalnızca görünümü değiştirir; kuyruk ve oynatma sırası korunur.'
            : 'Satırlardaki liste düğmesiyle şarkı ekle veya çıkar. Filtreleme ayrı düğmededir.'
          : 'Bir liste oluştur veya seç; şarkıları satırlardaki liste düğmesiyle yönet.'}
      </p>
    </div>
  )
}
