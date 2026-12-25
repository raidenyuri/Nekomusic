import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PlaylistControls, { type PlaylistControlsProps } from '@renderer/components/PlaylistControls'
import QueuePanel from '@renderer/components/QueuePanel'
import type { Playlist } from '@renderer/playlists/playlists'
import type { QueueItem } from '@renderer/queue/queue'

afterEach(cleanup)

const noop = (): void => {}
const LIBRARY_A = 'a'.repeat(64)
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
    selectedPlaylist: PLAYLIST,
    filterActive: false,
    onSelect: noop,
    onCreate: () => true,
    onRename: () => true,
    onDelete: noop,
    onFilterChange: noop,
    ...overrides
  }
}

describe('PlaylistControls', () => {
  it('liste yokken seçim ve filtre disabled, oluşturma gerçektir', () => {
    const onCreate = vi.fn(() => true)
    render(<PlaylistControls {...controlProps({ playlists: [], selectedPlaylist: null, onCreate })} />)
    expect((screen.getByLabelText('Çalma listesi') as HTMLSelectElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Listeyi Filtrele' }) as HTMLButtonElement).disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Yeni Liste' }))
    fireEvent.change(screen.getByLabelText('Çalma listesi adı'), { target: { value: 'Yeni liste' } })
    fireEvent.click(screen.getByRole('button', { name: 'Oluştur' }))
    expect(onCreate).toHaveBeenCalledWith('Yeni liste')
    expect(screen.queryByLabelText('Çalma listesi adı')).toBeNull()
  })

  it('başarısız oluşturmada form ve girilen ad korunur', () => {
    render(<PlaylistControls {...controlProps({ onCreate: () => false })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Yeni Liste' }))
    fireEvent.change(screen.getByLabelText('Çalma listesi adı'), { target: { value: 'Kalacak ad' } })
    fireEvent.click(screen.getByRole('button', { name: 'Oluştur' }))
    expect((screen.getByLabelText('Çalma listesi adı') as HTMLInputElement).value).toBe('Kalacak ad')
  })

  it('liste seçimi ve iki yönlü filtre callbackelerini çağırır', () => {
    const second = { ...PLAYLIST, id: 'p2', name: 'İkinci', tracks: [] }
    const onSelect = vi.fn()
    const onFilterChange = vi.fn()
    const { rerender } = render(
      <PlaylistControls {...controlProps({ playlists: [PLAYLIST, second], onSelect, onFilterChange })} />
    )
    fireEvent.change(screen.getByLabelText('Çalma listesi'), { target: { value: 'p2' } })
    expect(onSelect).toHaveBeenCalledWith('p2')
    fireEvent.click(screen.getByRole('button', { name: 'Listeyi Filtrele' }))
    expect(onFilterChange).toHaveBeenCalledWith(true)

    rerender(<PlaylistControls {...controlProps({ playlists: [PLAYLIST, second], filterActive: true, onFilterChange })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Liste Filtresini Kapat' }))
    expect(onFilterChange).toHaveBeenCalledWith(false)
  })

  it('yeniden adlandırma mevcut adla açılır ve yeni adı gönderir', () => {
    const onRename = vi.fn(() => true)
    render(<PlaylistControls {...controlProps({ onRename })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Adı Değiştir' }))
    const input = screen.getByLabelText('Çalma listesi adı') as HTMLInputElement
    expect(input.value).toBe('Akşam')
    fireEvent.change(input, { target: { value: 'Gece' } })
    fireEvent.click(screen.getByRole('button', { name: 'Adı Kaydet' }))
    expect(onRename).toHaveBeenCalledWith('Gece')
  })

  it('silme ancak ayrı onaydan sonra callback çağırır', () => {
    const onDelete = vi.fn()
    render(<PlaylistControls {...controlProps({ onDelete })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Listeyi Sil' }))
    expect(onDelete).not.toHaveBeenCalled()
    expect(screen.getByText(/Kuyruk ve favoriler etkilenmez/)).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Silmeyi Onayla' }))
    expect(onDelete).toHaveBeenCalledTimes(1)
  })
})

const ITEM: QueueItem = { id: 'q1', libraryId: LIBRARY_A, title: 'Şarkı A', addedAt: 1 }
const queueProps = {
  items: [ITEM],
  totalItems: 1,
  currentId: 'q1',
  query: '',
  sort: 'added' as const,
  favoriteIds: new Set<string>(),
  favoritesOnly: false,
  favoriteCount: 0,
  playlists: [PLAYLIST],
  selectedPlaylist: PLAYLIST,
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

describe('Kuyruk çalma listesi kontrolleri', () => {
  it('satır düğmesi ekleme ve çıkarmayı doğru kuyruk kimliğiyle bildirir', () => {
    const onTogglePlaylistTrack = vi.fn()
    const { rerender } = render(<QueuePanel {...queueProps} onTogglePlaylistTrack={onTogglePlaylistTrack} />)
    const add = screen.getByRole('button', { name: 'Şarkı A parçasını Akşam listesine ekle' })
    expect(add.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(add)
    expect(onTogglePlaylistTrack).toHaveBeenCalledWith('q1')

    rerender(
      <QueuePanel
        {...queueProps}
        playlistTrackIds={new Set([LIBRARY_A])}
        onTogglePlaylistTrack={onTogglePlaylistTrack}
      />
    )
    const remove = screen.getByRole('button', { name: 'Şarkı A parçasını Akşam listesinden çıkar' })
    expect(remove.getAttribute('aria-pressed')).toBe('true')
  })

  it('boş kuyrukta kayıtlı liste şarkılarının neden görünmediğini açıklar', () => {
    render(
      <QueuePanel
        {...queueProps}
        items={[]}
        totalItems={0}
        currentId={null}
        playlistTrackIds={new Set([LIBRARY_A])}
        playlistFilterActive
      />
    )
    expect(screen.getByText('Kayıtlı çalma listen burada')).toBeDefined()
    expect(screen.getByText(/Dosyaları kuyruğa eklediğinde burada görünürler/)).toBeDefined()
  })
})

describe('Listeler kart görünümü', () => {
  it('Favoriler ve çalma listelerini ikonlu kartlar ve şarkı sayılarıyla gösterir', () => {
    render(<QueuePanel {...queueProps} favoriteCount={3} />)

    expect(screen.queryByRole('button', { name: 'Favorileri göster' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Tüm kuyruğu göster' })).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))

    expect(screen.getByRole('tab', { name: 'Listeler' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('button', { name: 'Favoriler, 3 şarkı' })).toBeDefined()
    expect(screen.getByRole('button', { name: 'Akşam, 1 şarkı' })).toBeDefined()
    expect(screen.getByRole('button', { name: 'Yeni liste' })).toBeDefined()
    expect(screen.getByText('ÇALMA LİSTELERİM')).toBeDefined()
    expect(screen.queryByRole('combobox', { name: 'Çalma listesi' })).toBeNull()
  })

  it('liste kartı seçimi filtreyi Kuyruk’ta açar ve odağı sekmeye verir', () => {
    const onSelectPlaylist = vi.fn()
    render(<QueuePanel {...queueProps} onSelectPlaylist={onSelectPlaylist} />)

    fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))
    fireEvent.click(screen.getByRole('button', { name: 'Akşam, 1 şarkı' }))

    expect(onSelectPlaylist).toHaveBeenCalledWith('p1', true)
    const queueTab = screen.getByRole('tab', { name: 'Kuyruk' })
    expect(queueTab.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(queueTab)
  })

  it('Favoriler kartı favori filtresini ister ve Kuyruk sekmesine döner', () => {
    const onFavoritesOnlyChange = vi.fn()
    render(<QueuePanel {...queueProps} onFavoritesOnlyChange={onFavoritesOnlyChange} />)

    fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))
    fireEvent.click(screen.getByRole('button', { name: 'Favoriler, 0 şarkı' }))

    expect(onFavoritesOnlyChange).toHaveBeenCalledWith(true)
    const queueTab = screen.getByRole('tab', { name: 'Kuyruk' })
    expect(queueTab.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(queueTab)
  })

  it('sekme ok tuşları görünümü değiştirir ve odağı taşır', () => {
    render(<QueuePanel {...queueProps} />)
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
    render(<QueuePanel {...queueProps} onCreatePlaylist={onCreatePlaylist} />)

    fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yeni liste' }))
    fireEvent.change(screen.getByLabelText('Çalma listesi adı'), { target: { value: 'Kalacak ad' } })
    fireEvent.click(screen.getByRole('button', { name: 'Oluştur' }))

    expect(onCreatePlaylist).toHaveBeenCalledWith('Kalacak ad')
    expect((screen.getByLabelText('Çalma listesi adı') as HTMLInputElement).value).toBe('Kalacak ad')
  })
})
