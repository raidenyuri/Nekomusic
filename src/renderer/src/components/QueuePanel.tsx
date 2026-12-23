import type { DragEvent, JSX } from 'react'
import type { QueueItem, SortMode } from '../queue/queue'
import { getTrackLibraryId } from '../favorites/favorites'

function SearchIcon(): JSX.Element {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </svg>
  )
}

function ImportIcon(): JSX.Element {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  )
}

function MusicNoteIcon(): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  )
}

function HeartIcon({ filled }: { filled: boolean }): JSX.Element {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  )
}

export interface QueuePanelProps {
  items: QueueItem[]
  totalItems: number
  currentId: string | null
  query: string
  sort: SortMode
  busy?: boolean
  dragActive?: boolean
  summaryError?: string | null
  favoriteIds: ReadonlySet<string>
  favoritesOnly: boolean
  favoriteCount: number
  onToggleFavorite: (id: string) => void
  onFavoritesOnlyChange: (only: boolean) => void
  onQueryChange: (query: string) => void
  onSortChange: (sort: SortMode) => void
  onSelectItem: (id: string) => void
  onRemoveItem: (id: string) => void
  onDragOver: (event: DragEvent<HTMLElement>) => void
  onDragLeave: () => void
  onDrop: (event: DragEvent<HTMLElement>) => void
}

export default function QueuePanel({
  items,
  totalItems,
  currentId,
  query,
  sort,
  busy = false,
  dragActive = false,
  summaryError = null,
  favoriteIds,
  favoritesOnly,
  favoriteCount,
  onToggleFavorite,
  onFavoritesOnlyChange,
  onQueryChange,
  onSortChange,
  onSelectItem,
  onRemoveItem,
  onDragOver,
  onDragLeave,
  onDrop
}: QueuePanelProps): JSX.Element {
  const hasAnyItems = totalItems > 0
  const initialEmpty = !hasAnyItems && !favoritesOnly

  let emptyTitle = 'Aramaya uygun şarkı yok.'
  let emptyHint = 'Farklı bir şarkı adı deneyebilirsin.'
  if (initialEmpty) {
    emptyTitle = 'Müziklerini buraya bırak'
    emptyHint = 'MP3 dosyalarını veya bir klasörü buraya sürükleyip bırakabilirsin.'
  } else if (favoritesOnly && !hasAnyItems) {
    emptyTitle = favoriteCount > 0 ? 'Kayıtlı favorilerin burada' : 'Henüz favori şarkı yok'
    emptyHint = favoriteCount > 0
      ? 'Kuyruk henüz kalıcı olmadığı için favori dosyalarını tekrar eklediğinde burada görünürler.'
      : 'Bir şarkının kalp düğmesini kullanarak favorilere ekleyebilirsin.'
  } else if (favoritesOnly && query.trim()) {
    emptyTitle = 'Aramaya uygun favori şarkı yok.'
    emptyHint = 'Aramayı temizlemeyi veya farklı bir şarkı adı denemeyi deneyebilirsin.'
  } else if (favoritesOnly) {
    emptyTitle = 'Kuyrukta favori şarkı yok.'
    emptyHint = favoriteCount > 0
      ? 'Kayıtlı favorilerinin dosyaları bu kuyrukta değil. Dosyaları tekrar ekleyebilirsin.'
      : 'Şarkı satırlarındaki kalp düğmesiyle favori ekleyebilirsin.'
  }

  return (
    <section
      className={dragActive ? 'panel queue-panel drag-active' : 'panel queue-panel'}
      aria-labelledby="queue-heading"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <div className="queue-heading-row">
        <h2 className="panel-heading" id="queue-heading">
          Çalma Kuyruğu
        </h2>
        <div className="queue-heading-actions">
          <button
            type="button"
            className={favoritesOnly ? 'icon-button favorites-filter favorites-filter--active' : 'icon-button favorites-filter'}
            aria-pressed={favoritesOnly}
            aria-label={favoritesOnly ? 'Tüm kuyruğu göster' : 'Favorileri göster'}
            title={favoritesOnly ? 'Tüm kuyruğu göster' : 'Yalnızca kuyruktaki favorileri göster'}
            onClick={() => {
              onFavoritesOnlyChange(!favoritesOnly)
            }}
          >
            <HeartIcon filled={favoritesOnly} />
            <span aria-hidden="true">Favoriler</span>
            <span className="favorites-count" aria-hidden="true">{favoriteCount}</span>
          </button>
          <span className="queue-count">{totalItems} şarkı</span>
        </div>
      </div>

      <div className="queue-controls">
        <div className="queue-search-wrap">
          <SearchIcon />
          <input
            type="search"
            className="queue-search"
            placeholder="Şarkı adına göre ara…"
            value={query}
            aria-label="Kuyrukta ara"
            title="Kuyrukta arama (yalnızca görünümü filtreler)"
            onChange={(event) => {
              onQueryChange(event.target.value)
            }}
          />
        </div>
        <label className="sort-label" htmlFor="queue-sort">
          Sıralama
        </label>
        <select
          id="queue-sort"
          className="queue-sort"
          value={sort}
          aria-label="Sıralama"
          title="Kuyruk sıralaması"
          onChange={(event) => {
            onSortChange(event.target.value as SortMode)
          }}
        >
          <option value="added">Eklenme sırası</option>
          <option value="title-asc">Ada göre A-Z</option>
          <option value="title-desc">Ada göre Z-A</option>
        </select>
      </div>

      {summaryError ? (
        <p className="queue-error" role="alert">
          {summaryError}
        </p>
      ) : null}

      {items.length === 0 ? (
        <div className={initialEmpty ? 'queue-empty' : 'queue-empty queue-empty--search'}>
          <span className="queue-empty-icon">
            {initialEmpty ? <ImportIcon /> : favoritesOnly ? <HeartIcon filled={favoriteCount > 0} /> : <SearchIcon />}
          </span>
          <h3 className="queue-empty-title">{emptyTitle}</h3>
          <p className="empty-hint">{emptyHint}</p>
          {initialEmpty ? (
            <p className="queue-empty-hint">Üstteki Dosya Aç ve Klasör Aç düğmelerini de kullanabilirsin.</p>
          ) : null}
        </div>
      ) : (
        <ul className="queue-list" aria-label="Kuyruktaki şarkılar">
          {items.map((item) => {
            const isCurrent = item.id === currentId
            const favorite = favoriteIds.has(getTrackLibraryId(item))
            return (
              <li key={item.id} className={isCurrent ? 'queue-item queue-item--current' : 'queue-item'}>
                <span className="queue-item-marker" aria-hidden="true">
                  <MusicNoteIcon />
                </span>
                <button
                  type="button"
                  className="queue-item-title"
                  aria-current={isCurrent ? 'true' : undefined}
                  onClick={() => {
                    onSelectItem(item.id)
                  }}
                >
                  {item.title}
                </button>
                <button
                  type="button"
                  className={favorite ? 'icon-button queue-item-favorite queue-item-favorite--active' : 'icon-button queue-item-favorite'}
                  disabled={busy}
                  aria-pressed={favorite}
                  aria-label={`${item.title} parçasını ${favorite ? 'favorilerden çıkar' : 'favorilere ekle'}`}
                  title={`${item.title} parçasını ${favorite ? 'favorilerden çıkar' : 'favorilere ekle'}`}
                  onClick={() => {
                    onToggleFavorite(item.id)
                  }}
                >
                  <HeartIcon filled={favorite} />
                </button>
                <button
                  type="button"
                  className="icon-button queue-item-remove"
                  disabled={busy}
                  aria-label={`${item.title} parçasını çıkar`}
                  title={`${item.title} parçasını çıkar`}
                  onClick={() => {
                    onRemoveItem(item.id)
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {dragActive ? (
        <p className="drop-hint" role="status">
          Dosyaları bırakarak kuyruğa ekle
        </p>
      ) : null}
    </section>
  )
}
