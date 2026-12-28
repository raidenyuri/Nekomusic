import { useState, type DragEvent, type JSX, type KeyboardEvent } from 'react'
import type { FavoriteTrack } from '../favorites/favorites'
import type { Playlist } from '../playlists/playlists'
import type { QueueItem } from '../queue/queue'
import type { QueueFeedbackContent } from '../queue/queue-feedback'
import ListsPanel from './ListsPanel'
import TrackCover from './TrackCover'
import type { CollectionKind } from './CollectionDetail'

const LIBRARY_VIEWS = ['queue', 'lists', 'favorites'] as const
type LibraryView = (typeof LIBRARY_VIEWS)[number]

function libraryTabId(view: LibraryView): string {
  return `${view}-tab`
}

function libraryViewId(view: LibraryView): string {
  return `${view}-view`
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

export interface QueueFeedback extends QueueFeedbackContent {
  id: number
}

export interface QueuePanelProps {
  items: readonly QueueItem[]
  libraryItems: readonly QueueItem[]
  currentId: string | null
  busy?: boolean
  dragActive?: boolean
  summaryError?: string | null
  feedback?: QueueFeedback | null
  shuffle: boolean
  favorites: readonly FavoriteTrack[]
  playlists: readonly Playlist[]
  selectedPlaylist: Playlist | null
  openCollection: CollectionKind | null
  onSelectItem: (id: string) => void
  onRemoveItem: (id: string) => void
  onMoveItem: (id: string, offset: number) => void
  onOpenLibrary: () => void
  onOpenFavorites: () => void
  onOpenPlaylist: (id: string | null) => void
  onCloseCollection: () => void
  onCreatePlaylist: (name: string) => boolean
  onRenamePlaylist: (name: string) => boolean
  onDeletePlaylist: () => void
  onPlayTrack: (libraryId: string) => void
  onPlayCollection: (libraryIds: readonly string[]) => void
  onAddCollectionToQueue: (libraryIds: readonly string[]) => void
  onToggleFavorite: (libraryId: string) => void
  onTogglePlaylistTrack: (libraryId: string) => void
  onDragOver: (event: DragEvent<HTMLElement>) => void
  onDragLeave: () => void
  onDrop: (event: DragEvent<HTMLElement>) => void
}

export default function QueuePanel({
  items,
  libraryItems,
  currentId,
  busy = false,
  dragActive = false,
  summaryError = null,
  feedback = null,
  shuffle,
  favorites,
  playlists,
  selectedPlaylist,
  openCollection,
  onSelectItem,
  onRemoveItem,
  onMoveItem,
  onOpenLibrary,
  onOpenFavorites,
  onOpenPlaylist,
  onCloseCollection,
  onCreatePlaylist,
  onRenamePlaylist,
  onDeletePlaylist,
  onPlayTrack,
  onPlayCollection,
  onAddCollectionToQueue,
  onToggleFavorite,
  onTogglePlaylistTrack,
  onDragOver,
  onDragLeave,
  onDrop
}: QueuePanelProps): JSX.Element {
  const [activeView, setActiveView] = useState<LibraryView>('queue')
  const currentIndex = items.findIndex((item) => item.id === currentId)
  const initialEmpty = items.length === 0 && libraryItems.length === 0

  const selectView = (nextView: LibraryView): void => {
    setActiveView(nextView)
    if (nextView === 'favorites') {
      onOpenFavorites()
    } else if (activeView === 'favorites') {
      onCloseCollection()
    }
  }

  const handleViewKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    const activeIndex = LIBRARY_VIEWS.indexOf(activeView)
    let nextIndex = activeIndex
    if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = LIBRARY_VIEWS.length - 1
    } else if (event.key === 'ArrowRight') {
      nextIndex = (activeIndex + 1) % LIBRARY_VIEWS.length
    } else {
      nextIndex = (activeIndex - 1 + LIBRARY_VIEWS.length) % LIBRARY_VIEWS.length
    }
    const nextView = LIBRARY_VIEWS[nextIndex] ?? 'queue'
    selectView(nextView)
    document.getElementById(libraryTabId(nextView))?.focus()
  }

  const closeCollection = (): void => {
    onCloseCollection()
    if (activeView === 'favorites') {
      setActiveView('lists')
    }
    document.getElementById('lists-tab')?.focus()
  }

  return (
    <section
      className={dragActive ? 'panel queue-panel drag-active' : 'panel queue-panel'}
      aria-labelledby={activeView === 'queue' ? 'queue-heading' : libraryTabId(activeView)}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <div className="library-tabs" role="tablist" aria-label="Kütüphane görünümü" onKeyDown={handleViewKeyDown}>
        <button
          type="button"
          id="queue-tab"
          className={activeView === 'queue' ? 'library-tab library-tab--active' : 'library-tab'}
          role="tab"
          aria-selected={activeView === 'queue'}
          aria-controls="queue-view"
          tabIndex={activeView === 'queue' ? 0 : -1}
          onClick={() => {
            selectView('queue')
          }}
        >
          Kuyruk
        </button>
        <button
          type="button"
          id="lists-tab"
          className={activeView === 'lists' ? 'library-tab library-tab--active' : 'library-tab'}
          role="tab"
          aria-selected={activeView === 'lists'}
          aria-controls="lists-view"
          tabIndex={activeView === 'lists' ? 0 : -1}
          onClick={() => {
            selectView('lists')
          }}
        >
          Listeler
        </button>
        <button
          type="button"
          id="favorites-tab"
          className={activeView === 'favorites' ? 'library-tab library-tab--active' : 'library-tab'}
          role="tab"
          aria-selected={activeView === 'favorites'}
          aria-controls="favorites-view"
          tabIndex={activeView === 'favorites' ? 0 : -1}
          onClick={() => {
            selectView('favorites')
          }}
        >
          Favoriler
        </button>
      </div>

      {summaryError ? (
        <p className="queue-error" role="alert">
          {summaryError}
        </p>
      ) : null}

      {feedback ? (
        <p
          key={feedback.id}
          className={`queue-feedback queue-feedback--${feedback.kind}`}
          role="status"
          aria-atomic="true"
        >
          <span className="queue-feedback-dot" aria-hidden="true" />
          {feedback.message}
        </p>
      ) : null}

      <div
        className="queue-view"
        id="queue-view"
        role="tabpanel"
        aria-labelledby="queue-tab"
        hidden={activeView !== 'queue'}
      >
        <div className="queue-heading-row">
          <div className="queue-heading-copy">
            <h2 className="panel-heading" id="queue-heading">Çalma Akışı</h2>
            <p className="queue-subtitle">
              {shuffle
                ? 'Karışık çalma açık; numaralar manuel kuyruk sırasını gösterir, gerçek çalma sırası farklı olabilir.'
                : 'Önceki, şimdi ve sıradaki parçalar aynı manuel çalma sırasını izler.'}
            </p>
          </div>
          <span className="queue-count">{items.length} şarkı</span>
        </div>

        {items.length === 0 ? (
          <div className={initialEmpty ? 'queue-empty' : 'queue-empty queue-empty--library'}>
            <span className="queue-empty-icon"><ImportIcon /></span>
            <h3 className="queue-empty-title">{initialEmpty ? 'Müziklerini buraya bırak' : 'Aktif kuyruk boş'}</h3>
            <p className="empty-hint">
              {initialEmpty
                ? 'MP3 dosyalarını veya bir klasörü buraya sürükleyip bırakabilirsin.'
                : 'Listeler’deki Tüm şarkılar kartından bir parçayı çal veya kuyruğa ekle. Kitaplıktaki şarkıların silinmedi.'}
            </p>
            {initialEmpty ? <p className="queue-empty-hint">Üstteki Dosya Aç ve Klasör Aç düğmelerini de kullanabilirsin.</p> : null}
          </div>
        ) : (
          <ol className="queue-list" aria-label="Kuyruktaki şarkılar">
            {items.map((item, index) => {
              const isCurrent = item.id === currentId
              const position = isCurrent
                ? 'Şimdi'
                : shuffle
                  ? `${index + 1}. sıra`
                  : index < currentIndex
                    ? 'Önceki'
                    : 'Sıradaki'
              return (
                <li key={item.id} className={isCurrent ? 'queue-item queue-item--current' : 'queue-item'}>
                  <TrackCover coverUrl={item.coverUrl} className="queue-item-marker">
                    {isCurrent ? <MusicNoteIcon /> : <span className="queue-item-index">{index + 1}</span>}
                  </TrackCover>
                  <button
                    type="button"
                    className="queue-item-title"
                    aria-current={isCurrent ? 'true' : undefined}
                    disabled={busy}
                    onClick={() => {
                      onSelectItem(item.id)
                    }}
                  >
                    {item.title}
                  </button>
                  <span className={isCurrent ? 'queue-item-position queue-item-position--current' : 'queue-item-position'}>
                    {position}
                  </span>
                  <div className="queue-item-actions">
                    <button
                      type="button"
                      className="icon-button queue-move"
                      disabled={busy || index === 0}
                      aria-label={`${item.title} parçasını yukarı taşı`}
                      title="Manuel kuyrukta bir sıra yukarı taşı"
                      onClick={() => {
                        onMoveItem(item.id, -1)
                      }}
                    >
                      <span aria-hidden="true">↑</span>
                    </button>
                    <button
                      type="button"
                      className="icon-button queue-move"
                      disabled={busy || index === items.length - 1}
                      aria-label={`${item.title} parçasını aşağı taşı`}
                      title="Manuel kuyrukta bir sıra aşağı taşı"
                      onClick={() => {
                        onMoveItem(item.id, 1)
                      }}
                    >
                      <span aria-hidden="true">↓</span>
                    </button>
                    <button
                      type="button"
                      className="icon-button queue-item-remove"
                      disabled={busy}
                      aria-label={`${item.title} parçasını kuyruktan çıkar`}
                      title="Yalnızca aktif kuyruktan çıkarır; ortak kitaplıkta kalır"
                      onClick={() => {
                        onRemoveItem(item.id)
                      }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                        <path d="M18 6 6 18M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                </li>
              )
            })}
          </ol>
        )}

        {items.length > 0 ? (
          <p className="playlist-hint queue-footer-hint">
            Ok düğmeleriyle manuel sırayı değiştir. Kuyruktan çıkarmak şarkıyı ortak kitaplıktan ve koleksiyonlardan silmez.
          </p>
        ) : null}

      </div>

      {dragActive ? (
        <p className="drop-hint" role="status">Dosyaları bırakarak ortak kitaplığa ve kuyruğa ekle</p>
      ) : null}

      {activeView !== 'queue' ? (
        <ListsPanel
          viewId={libraryViewId(activeView)}
          labelledBy={libraryTabId(activeView)}
          libraryItems={libraryItems}
          favorites={favorites}
          playlists={playlists}
          selectedPlaylist={selectedPlaylist}
          openCollection={activeView === 'favorites' ? 'favorites' : openCollection}
          busy={busy}
          onOpenLibrary={onOpenLibrary}
          onOpenFavorites={onOpenFavorites}
          onOpenPlaylist={onOpenPlaylist}
          onCloseCollection={closeCollection}
          onCreatePlaylist={onCreatePlaylist}
          onRenamePlaylist={onRenamePlaylist}
          onDeletePlaylist={onDeletePlaylist}
          onPlayTrack={onPlayTrack}
          onPlayCollection={onPlayCollection}
          onAddCollectionToQueue={onAddCollectionToQueue}
          onToggleFavorite={onToggleFavorite}
          onTogglePlaylistTrack={onTogglePlaylistTrack}
        />
      ) : null}
    </section>
  )
}
