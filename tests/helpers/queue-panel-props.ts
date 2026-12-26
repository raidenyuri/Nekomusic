import type { QueuePanelProps } from '@renderer/components/QueuePanel'

const noop = (): void => {}

/** QueuePanel'in yeni ortak kitaplık sözleşmesi için tek tip test varsayılanları. */
export function createQueuePanelProps(overrides: Partial<QueuePanelProps> = {}): QueuePanelProps {
  return {
    items: [],
    libraryItems: [],
    currentId: null,
    busy: false,
    dragActive: false,
    summaryError: null,
    feedback: null,
    shuffle: false,
    favorites: [],
    playlists: [],
    selectedPlaylist: null,
    openCollection: null,
    onSelectItem: noop,
    onRemoveItem: noop,
    onMoveItem: noop,
    onOpenLibrary: noop,
    onOpenFavorites: noop,
    onOpenPlaylist: noop,
    onCloseCollection: noop,
    onCreatePlaylist: () => true,
    onRenamePlaylist: () => true,
    onDeletePlaylist: noop,
    onPlayTrack: noop,
    onPlayCollection: noop,
    onAddCollectionToQueue: noop,
    onToggleFavorite: noop,
    onTogglePlaylistTrack: noop,
    onDragOver: noop,
    onDragLeave: noop,
    onDrop: noop,
    ...overrides
  }
}
