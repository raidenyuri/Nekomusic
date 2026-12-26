import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PlaylistControls, { type PlaylistControlsProps } from '@renderer/components/PlaylistControls'
import QueuePanel from '@renderer/components/QueuePanel'
import type { FavoriteTrack } from '@renderer/favorites/favorites'
import type { Playlist } from '@renderer/playlists/playlists'
import type { QueueItem } from '@renderer/queue/queue'
import { createQueuePanelProps } from './helpers/queue-panel-props'

afterEach(cleanup)

const noop = (): void => {}
const LIBRARY_A = 'a'.repeat(64)
const LIBRARY_B = 'b'.repeat(64)
const ITEM_A: QueueItem = { id: 'q-a', libraryId: LIBRARY_A, title: 'Şarkı A', addedAt: 1 }
const ITEM_B: QueueItem = { id: 'q-b', libraryId: LIBRARY_B, title: 'Şarkı B', addedAt: 2 }
const FAVORITE_A: FavoriteTrack = { libraryId: LIBRARY_A, title: 'Şarkı A', favoritedAt: 1 }
const PLAYLIST: Playlist = {
  id: 'p1',
  name: 'Akşam',
  createdAt: 1,
  updatedAt: 1,
  tracks: [{ libraryId: LIBRARY_A, title: 'Şarkı A', addedAt: 2 }]
}

function controlProps(overrides: Partial<PlaylistControlsProps> = {}): PlaylistControlsProps {
  return {
    playlists: [PLAYLIST],
    selectedPlaylist: null,
    openCollection: null,
    detailOpen: false,
    libraryCount: 2,
    favoriteCount: 1,
    onOpenLibrary: noop,
    onOpenFavorites: noop,
    onSelect: noop,
    onCreate: () => true,
    onRename: () => true,
    onDelete: noop,
    ...overrides
  }
}

function openLists(): void {
  fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))
}

describe('PlaylistControls kart ve detay görünümü', () => {
  it('liste yokken eski seçim ve filtre kontrolleri yerine kitaplık kartları gösterir', () => {
    render(<PlaylistControls {...controlProps({ playlists: [] })} />)

    expect(screen.getByRole('button', { name: 'Tüm şarkılar, 2 şarkı' })).toBeDefined()
    expect(screen.getByRole('button', { name: 'Favoriler, 1 şarkı' })).toBeDefined()
    expect(screen.getByRole('button', { name: 'Yeni liste' })).toBeDefined()
    expect(screen.getByText('Henüz çalma listen yok. Yeni liste düğmesiyle ilk listeni oluştur.')).toBeDefined()
    expect(screen.queryByRole('combobox', { name: 'Çalma listesi' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Listeyi Filtrele' })).toBeNull()
  })

  it('Tüm şarkılar kartı açık kitap yerine dekoratif çift nota simgesi kullanır', () => {
    render(<PlaylistControls {...controlProps({ playlists: [] })} />)

    const card = screen.getByRole('button', { name: 'Tüm şarkılar, 2 şarkı' })
    const icon = card.querySelector('svg.library-music-icon')
    expect(icon).not.toBeNull()
    expect(icon?.getAttribute('aria-hidden')).toBe('true')
    expect(icon?.getAttribute('viewBox')).toBe('0 0 24 24')
    expect(icon?.querySelector('path')?.getAttribute('d')).toBe('M9 18V5l12-2v13')
    expect(icon?.querySelectorAll('circle')).toHaveLength(2)
  })

  it('oluşturma gerçektir ve başarısızsa form ile girilen ad korunur', () => {
    const onCreate = vi.fn(() => false)
    render(<PlaylistControls {...controlProps({ playlists: [], onCreate })} />)

    fireEvent.click(screen.getByRole('button', { name: 'Yeni liste' }))
    fireEvent.change(screen.getByLabelText('Çalma listesi adı'), { target: { value: 'Kalacak ad' } })
    fireEvent.click(screen.getByRole('button', { name: 'Oluştur' }))
    expect(onCreate).toHaveBeenCalledWith('Kalacak ad')
    expect((screen.getByLabelText('Çalma listesi adı') as HTMLInputElement).value).toBe('Kalacak ad')
  })

  it('kitaplık, favori ve çalma listesi kartları kendi callbacklerini çağırır', () => {
    const second = { ...PLAYLIST, id: 'p2', name: 'İkinci', tracks: [] }
    const onOpenLibrary = vi.fn()
    const onOpenFavorites = vi.fn()
    const onSelect = vi.fn()
    render(
      <PlaylistControls
        {...controlProps({ playlists: [PLAYLIST, second], onOpenLibrary, onOpenFavorites, onSelect })}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Tüm şarkılar, 2 şarkı' }))
    expect(onOpenLibrary).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Favoriler, 1 şarkı' }))
    expect(onOpenFavorites).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'İkinci, 0 şarkı' }))
    expect(onSelect).toHaveBeenCalledWith('p2')
  })

  it('liste detayında kartlar gizlenir; yeniden adlandırma mevcut adla açılır', () => {
    const onRename = vi.fn(() => true)
    render(
      <PlaylistControls
        {...controlProps({ selectedPlaylist: PLAYLIST, openCollection: 'playlist', detailOpen: true, onRename })}
      />
    )

    expect(screen.queryByRole('button', { name: 'Yeni liste' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Tüm şarkılar, 2 şarkı' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Adı Değiştir' }))
    const input = screen.getByLabelText('Çalma listesi adı') as HTMLInputElement
    expect(input.value).toBe('Akşam')
    fireEvent.change(input, { target: { value: 'Gece' } })
    fireEvent.click(screen.getByRole('button', { name: 'Adı Kaydet' }))
    expect(onRename).toHaveBeenCalledWith('Gece')
  })

  it('silme ancak ayrı onaydan sonra callback çağırır ve ortak kitaplığı koruduğunu söyler', () => {
    const onDelete = vi.fn()
    render(
      <PlaylistControls
        {...controlProps({ selectedPlaylist: PLAYLIST, openCollection: 'playlist', detailOpen: true, onDelete })}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Listeyi Sil' }))
    expect(onDelete).not.toHaveBeenCalled()
    expect(screen.getByText(/Kuyruk, ortak kitaplık ve favoriler etkilenmez/)).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Silmeyi Onayla' }))
    expect(onDelete).toHaveBeenCalledTimes(1)
  })
})

describe('Listeler sekmesi ve koleksiyon detayları', () => {
  it('Favoriler ve çalma listelerini sayılarıyla gösterir; detay Listeler içinde kalır', () => {
    const onOpenPlaylist = vi.fn()
    const props = createQueuePanelProps({
      items: [ITEM_A, ITEM_B],
      libraryItems: [ITEM_A, ITEM_B],
      currentId: ITEM_A.id,
      favorites: [FAVORITE_A],
      playlists: [PLAYLIST],
      onOpenPlaylist
    })
    const { rerender } = render(<QueuePanel {...props} />)

    expect(screen.queryByRole('button', { name: 'Favorileri göster' })).toBeNull()
    openLists()
    expect(screen.getByRole('button', { name: 'Favoriler, 1 şarkı' })).toBeDefined()
    expect(screen.getByRole('button', { name: 'Akşam, 1 şarkı' })).toBeDefined()
    expect(screen.getByText('ÇALMA LİSTELERİM')).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: 'Akşam, 1 şarkı' }))
    expect(onOpenPlaylist).toHaveBeenCalledWith('p1')
    rerender(<QueuePanel {...props} openCollection="playlist" selectedPlaylist={PLAYLIST} />)

    expect(screen.getByRole('tab', { name: 'Listeler' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('region', { name: 'Listeler' })).toBeDefined()
    expect(screen.getByRole('heading', { level: 3, name: 'Akşam' })).toBeDefined()
    expect(screen.queryByRole('list', { name: 'Kuyruktaki şarkılar' })).toBeNull()

    fireEvent.click(screen.getByRole('tab', { name: 'Kuyruk' }))
    const queue = screen.getByRole('list', { name: 'Kuyruktaki şarkılar' })
    expect(within(queue).getByText('Şarkı A')).toBeDefined()
    expect(within(queue).getByText('Şarkı B')).toBeDefined()
  })

  it('liste üyeliğini çıkarma ve ekleme geçici kuyruk ID yerine libraryId ile bildirir', () => {
    const onTogglePlaylistTrack = vi.fn()
    render(
      <QueuePanel
        {...createQueuePanelProps({
          libraryItems: [ITEM_A, ITEM_B],
          playlists: [PLAYLIST],
          selectedPlaylist: PLAYLIST,
          openCollection: 'playlist',
          onTogglePlaylistTrack
        })}
      />
    )
    openLists()

    fireEvent.click(screen.getByRole('button', { name: 'Şarkı A parçasını Akşam koleksiyonundan çıkar' }))
    expect(onTogglePlaylistTrack).toHaveBeenCalledWith(LIBRARY_A)
    fireEvent.click(screen.getByRole('button', { name: 'Şarkı ekle' }))
    fireEvent.click(screen.getByRole('button', { name: 'Koleksiyona ekle' }))
    expect(onTogglePlaylistTrack).toHaveBeenCalledWith(LIBRARY_B)
  })

  it('Tüm şarkılar aynı içerik kimliğine sahip kayıtları tek kart ve tek satırda birleştirir', () => {
    const duplicateInactive = { ...ITEM_A, id: 'q-copy', inQueue: false, addedAt: 3 }
    const props = createQueuePanelProps({ libraryItems: [duplicateInactive, ITEM_A] })
    const { rerender } = render(<QueuePanel {...props} />)
    openLists()
    expect(screen.getByRole('button', { name: 'Tüm şarkılar, 1 şarkı' })).toBeDefined()

    rerender(<QueuePanel {...props} openCollection="library" />)
    const list = screen.getByRole('list', { name: 'Tüm şarkılar şarkıları' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(1)
    expect(within(list).getByText('Aktif kuyrukta')).toBeDefined()
  })

  it('sekme ok tuşları görünümü değiştirir ve odağı taşır', () => {
    render(<QueuePanel {...createQueuePanelProps()} />)
    const queueTab = screen.getByRole('tab', { name: 'Kuyruk' })
    queueTab.focus()

    fireEvent.keyDown(queueTab, { key: 'ArrowRight' })
    const listsTab = screen.getByRole('tab', { name: 'Listeler' })
    expect(listsTab.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(listsTab)

    fireEvent.keyDown(listsTab, { key: 'ArrowLeft' })
    expect(queueTab.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(queueTab)
  })

  it('kart görünümünde başarısız oluşturma formu ve girilen adı korur', () => {
    const onCreatePlaylist = vi.fn(() => false)
    render(<QueuePanel {...createQueuePanelProps({ onCreatePlaylist })} />)

    openLists()
    fireEvent.click(screen.getByRole('button', { name: 'Yeni liste' }))
    fireEvent.change(screen.getByLabelText('Çalma listesi adı'), { target: { value: 'Kalacak ad' } })
    fireEvent.click(screen.getByRole('button', { name: 'Oluştur' }))

    expect(onCreatePlaylist).toHaveBeenCalledWith('Kalacak ad')
    expect((screen.getByLabelText('Çalma listesi adı') as HTMLInputElement).value).toBe('Kalacak ad')
  })
})
