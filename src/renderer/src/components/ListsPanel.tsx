import { useMemo, type JSX } from 'react'
import { getTrackLibraryId, type FavoriteTrack } from '../favorites/favorites'
import type { Playlist } from '../playlists/playlists'
import type { QueueItem } from '../queue/queue'
import CollectionDetail, { type CollectionKind, type CollectionTrack } from './CollectionDetail'
import PlaylistControls from './PlaylistControls'

export interface ListsPanelProps {
  viewId?: string
  labelledBy?: string
  libraryItems: readonly QueueItem[]
  favorites: readonly FavoriteTrack[]
  playlists: readonly Playlist[]
  selectedPlaylist: Playlist | null
  openCollection: CollectionKind | null
  busy?: boolean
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
}

export default function ListsPanel({
  viewId = 'lists-view',
  labelledBy = 'lists-tab',
  libraryItems,
  favorites,
  playlists,
  selectedPlaylist,
  openCollection,
  busy = false,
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
  onTogglePlaylistTrack
}: ListsPanelProps): JSX.Element {
  const libraryTracks = useMemo<CollectionTrack[]>(() => {
    const byLibraryId = new Map<string, QueueItem>()
    for (const item of libraryItems) {
      const libraryId = getTrackLibraryId(item)
      const existing = byLibraryId.get(libraryId)
      if (!existing || (existing.inQueue === false && item.inQueue !== false)) {
        byLibraryId.set(libraryId, item)
      }
    }
    return [...byLibraryId.entries()].map(([libraryId, item]) => ({ libraryId, title: item.title }))
  }, [libraryItems])

  const showPlaylistTools = openCollection === null || (openCollection === 'playlist' && selectedPlaylist !== null)

  return (
    <div className="lists-view" id={viewId} role="tabpanel" aria-labelledby={labelledBy}>
      {showPlaylistTools ? (
        <PlaylistControls
          playlists={playlists}
          selectedPlaylist={selectedPlaylist}
          openCollection={openCollection}
          busy={busy}
          detailOpen={openCollection !== null}
          libraryCount={libraryTracks.length}
          favoriteCount={favorites.length}
          onOpenLibrary={onOpenLibrary}
          onOpenFavorites={onOpenFavorites}
          onSelect={onOpenPlaylist}
          onCreate={onCreatePlaylist}
          onRename={onRenamePlaylist}
          onDelete={onDeletePlaylist}
        />
      ) : null}

      {openCollection === 'library' ? (
        <CollectionDetail
          key="library"
          kind="library"
          title="Tüm şarkılar"
          tracks={libraryTracks}
          libraryItems={libraryItems}
          busy={busy}
          onClose={onCloseCollection}
          onPlayTrack={onPlayTrack}
          onPlayAll={onPlayCollection}
          onAddToQueue={onAddCollectionToQueue}
        />
      ) : null}

      {openCollection === 'favorites' ? (
        <CollectionDetail
          key="favorites"
          kind="favorites"
          title="Favoriler"
          tracks={favorites}
          libraryItems={libraryItems}
          busy={busy}
          onClose={onCloseCollection}
          onPlayTrack={onPlayTrack}
          onPlayAll={onPlayCollection}
          onAddToQueue={onAddCollectionToQueue}
          onToggleTrack={onToggleFavorite}
        />
      ) : null}

      {openCollection === 'playlist' && selectedPlaylist ? (
        <CollectionDetail
          key={selectedPlaylist.id}
          kind="playlist"
          title={selectedPlaylist.name}
          tracks={selectedPlaylist.tracks}
          libraryItems={libraryItems}
          busy={busy}
          onClose={onCloseCollection}
          onPlayTrack={onPlayTrack}
          onPlayAll={onPlayCollection}
          onAddToQueue={onAddCollectionToQueue}
          onToggleTrack={onTogglePlaylistTrack}
        />
      ) : null}
    </div>
  )
}
