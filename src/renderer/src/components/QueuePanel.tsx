import type { DragEvent, JSX } from 'react'
import type { QueueItem, SortMode } from '../queue/queue'

export interface QueuePanelProps {
  items: QueueItem[]
  totalItems: number
  currentId: string | null
  query: string
  sort: SortMode
  busy?: boolean
  dragActive?: boolean
  summaryError?: string | null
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
  onQueryChange,
  onSortChange,
  onSelectItem,
  onRemoveItem,
  onDragOver,
  onDragLeave,
  onDrop
}: QueuePanelProps): JSX.Element {
  const hasAnyItems = totalItems > 0

  return (
    <section
      className={dragActive ? 'panel queue-panel drag-active' : 'panel queue-panel'}
      aria-labelledby="queue-heading"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <h2 className="panel-heading" id="queue-heading">
        Çalma Kuyruğu
      </h2>

      <div className="queue-controls">
        <input
          type="search"
          className="queue-search"
          placeholder="Kuyrukta ara…"
          value={query}
          aria-label="Kuyrukta ara"
          title="Kuyrukta arama (yalnızca görünümü filtreler)"
          onChange={(event) => {
            onQueryChange(event.target.value)
          }}
        />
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

      {!hasAnyItems ? (
        <div className="queue-empty">
          <p className="empty-hint">Henüz şarkı eklenmedi.</p>
          <p className="empty-hint">MP3 dosyalarını veya bir klasörü buraya sürükleyip bırakabilirsin; Dosya Aç ve Klasör Aç da kullanılabilir.</p>
        </div>
      ) : items.length === 0 ? (
        <div className="queue-empty">
          <p className="empty-hint">Aramaya uygun şarkı yok.</p>
        </div>
      ) : (
        <ul className="queue-list" aria-label="Kuyruktaki şarkılar">
          {items.map((item) => {
            const isCurrent = item.id === currentId
            return (
              <li key={item.id} className={isCurrent ? 'queue-item queue-item--current' : 'queue-item'}>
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
