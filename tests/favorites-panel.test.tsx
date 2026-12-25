import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import NowPlayingPanel from '@renderer/components/NowPlayingPanel'
import QueuePanel from '@renderer/components/QueuePanel'
import type { QueueItem } from '@renderer/queue/queue'

afterEach(cleanup)

const noop = (): void => {}
const ITEM: QueueItem = { id: 'a', libraryId: 'hash-a', title: 'Şarkı A', addedAt: 1 }
const baseQueueProps = {
  items: [] as QueueItem[],
  totalItems: 0,
  currentId: null,
  query: '',
  sort: 'added' as const,
  favoriteIds: new Set<string>(),
  favoritesOnly: false,
  favoriteCount: 0,
  playlists: [],
  selectedPlaylist: null,
  playlistTrackIds: new Set<string>(),
  playlistFilterActive: false,
  onToggleFavorite: noop,
  onFavoritesOnlyChange: noop,
  onSelectPlaylist: noop,
  onCreatePlaylist: () => true,
  onRenamePlaylist: () => true,
  onDeletePlaylist: noop,
  onPlaylistFilterChange: noop,
  onTogglePlaylistTrack: noop,
  onQueryChange: noop,
  onSortChange: noop,
  onSelectItem: noop,
  onRemoveItem: noop,
  onDragOver: noop,
  onDragLeave: noop,
  onDrop: noop
}

describe('Favoriler bileşenleri', () => {
  it('kuyruk satırı favori callback ini ve pressed durumunu yansıtır', () => {
    const onToggleFavorite = vi.fn()
    const { rerender } = render(
      <QueuePanel
        {...baseQueueProps}
        items={[ITEM]}
        totalItems={1}
        onToggleFavorite={onToggleFavorite}
      />
    )

    const add = screen.getByRole('button', { name: 'Şarkı A parçasını favorilere ekle' })
    expect(add.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(add)
    expect(onToggleFavorite).toHaveBeenCalledWith('a')

    rerender(
      <QueuePanel
        {...baseQueueProps}
        items={[ITEM]}
        totalItems={1}
        favoriteIds={new Set(['hash-a'])}
        favoriteCount={1}
        onToggleFavorite={onToggleFavorite}
      />
    )
    const remove = screen.getByRole('button', { name: 'Şarkı A parçasını favorilerden çıkar' })
    expect(remove.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(remove)
    expect(onToggleFavorite).toHaveBeenCalledTimes(2)
  })

  it('Kuyruk başlığında kalıcı favori düğmesi olmaz; filtre karttan açılır ve aktifken kapatılır', () => {
    const onFavoritesOnlyChange = vi.fn()
    const { rerender } = render(
      <QueuePanel {...baseQueueProps} onFavoritesOnlyChange={onFavoritesOnlyChange} />
    )
    expect(screen.queryByRole('button', { name: 'Favorileri göster' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Tüm kuyruğu göster' })).toBeNull()

    fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))
    fireEvent.click(screen.getByRole('button', { name: 'Favoriler, 0 şarkı' }))
    expect(onFavoritesOnlyChange).toHaveBeenCalledWith(true)
    expect(screen.getByRole('tab', { name: 'Kuyruk' }).getAttribute('aria-selected')).toBe('true')

    rerender(
      <QueuePanel
        {...baseQueueProps}
        favoritesOnly
        onFavoritesOnlyChange={onFavoritesOnlyChange}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Tüm kuyruğu göster' }))
    expect(onFavoritesOnlyChange).toHaveBeenCalledWith(false)
    expect(screen.queryByRole('button', { name: 'Favorileri göster' })).toBeNull()
  })

  it('kuyrukta görünür favori yoksa dosyaların neden eklenmesi gerektiğini açıklar', () => {
    render(
      <QueuePanel
        {...baseQueueProps}
        totalItems={1}
        favoritesOnly
        favoriteCount={1}
      />
    )
    expect(screen.getByText('Kuyrukta favori şarkı yok.')).toBeDefined()
    expect(screen.getByText(/Dosyaları kuyruğa ekleyebilirsin/)).toBeDefined()
  })

  it('Now Playing favori düğmesi callback çalıştırır ve durumu değiştirir', () => {
    const onToggleFavorite = vi.fn()
    const track = { id: 'a', title: 'Şarkı A' }
    const { rerender } = render(
      <NowPlayingPanel track={track} onToggleFavorite={onToggleFavorite} />
    )
    const add = screen.getByRole('button', { name: 'Favorilere ekle' }) as HTMLButtonElement
    expect(add.disabled).toBe(false)
    expect(add.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(add)
    expect(onToggleFavorite).toHaveBeenCalledTimes(1)

    rerender(
      <NowPlayingPanel track={track} isFavorite onToggleFavorite={onToggleFavorite} />
    )
    const remove = screen.getByRole('button', { name: 'Favorilerden çıkar' })
    expect(remove.getAttribute('aria-pressed')).toBe('true')
  })

  it('track yoksa favori düğmesi gizlenir; callback yoksa disabled kalır', () => {
    const { rerender } = render(<NowPlayingPanel onToggleFavorite={noop} />)
    expect(screen.queryByRole('button', { name: 'Favorilere ekle' })).toBeNull()

    rerender(<NowPlayingPanel track={{ id: 'a', title: 'Şarkı A' }} />)
    expect((screen.getByRole('button', { name: 'Favorilere ekle' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
