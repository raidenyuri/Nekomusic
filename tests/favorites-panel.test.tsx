import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import NowPlayingPanel from '@renderer/components/NowPlayingPanel'
import QueuePanel from '@renderer/components/QueuePanel'
import type { FavoriteTrack } from '@renderer/favorites/favorites'
import type { QueueItem } from '@renderer/queue/queue'
import { createQueuePanelProps } from './helpers/queue-panel-props'

afterEach(cleanup)

const noop = (): void => {}
const LIBRARY_A = 'a'.repeat(64)
const LIBRARY_B = 'b'.repeat(64)
const ITEM_A: QueueItem = { id: 'q-a', libraryId: LIBRARY_A, title: 'Şarkı A', addedAt: 1 }
const ITEM_B: QueueItem = { id: 'q-b', libraryId: LIBRARY_B, title: 'Şarkı B', addedAt: 2, inQueue: false }
const FAVORITE_A: FavoriteTrack = { libraryId: LIBRARY_A, title: 'Şarkı A', favoritedAt: 1 }

function openLists(): void {
  fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))
}

describe('Favoriler ve ortak kitaplık bileşenleri', () => {
  it('Kuyruk satırında favori düğmesi olmaz; favoriteler yalnız Listeler detayında yönetilir', () => {
    const onOpenFavorites = vi.fn()
    const onToggleFavorite = vi.fn()
    const props = createQueuePanelProps({
      items: [ITEM_A],
      libraryItems: [ITEM_A],
      currentId: ITEM_A.id,
      favorites: [FAVORITE_A],
      onOpenFavorites,
      onToggleFavorite
    })
    const { rerender } = render(<QueuePanel {...props} />)

    expect(screen.queryByRole('button', { name: /parçasını favorilere ekle|parçasını favorilerden çıkar/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Favorileri göster' })).toBeNull()
    openLists()
    fireEvent.click(screen.getByRole('button', { name: 'Favoriler, 1 şarkı' }))
    expect(onOpenFavorites).toHaveBeenCalledTimes(1)

    rerender(<QueuePanel {...props} openCollection="favorites" />)
    expect(screen.getByRole('tab', { name: 'Listeler' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('heading', { level: 3, name: 'Favoriler' })).toBeDefined()
    expect(screen.queryByRole('list', { name: 'Kuyruktaki şarkılar' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Şarkı A parçasını Favoriler koleksiyonundan çıkar' }))
    expect(onToggleFavorite).toHaveBeenCalledWith(LIBRARY_A)
  })

  it('Favoriler detayında çal, tümünü çal ve kuyruğa ekle içerik kimliğini kullanır', () => {
    const onPlayTrack = vi.fn()
    const onPlayCollection = vi.fn()
    const onAddCollectionToQueue = vi.fn()
    render(
      <QueuePanel
        {...createQueuePanelProps({
          libraryItems: [ITEM_A, ITEM_B],
          favorites: [FAVORITE_A],
          openCollection: 'favorites',
          onPlayTrack,
          onPlayCollection,
          onAddCollectionToQueue
        })}
      />
    )
    openLists()

    fireEvent.click(screen.getByRole('button', { name: 'Şarkı A parçasını şimdi çal' }))
    expect(onPlayTrack).toHaveBeenCalledWith(LIBRARY_A)
    fireEvent.click(screen.getByRole('button', { name: 'Tümünü çal' }))
    expect(onPlayCollection).toHaveBeenCalledWith([LIBRARY_A])
    fireEvent.click(screen.getByRole('button', { name: 'Kuyruğa ekle' }))
    expect(onAddCollectionToQueue).toHaveBeenCalledWith([LIBRARY_A])
  })

  it('ortak kitaplıkta olmayan favori kaydı eksik dosya olarak görünür ve çalınamaz', () => {
    render(
      <QueuePanel
        {...createQueuePanelProps({ favorites: [FAVORITE_A], openCollection: 'favorites' })}
      />
    )
    openLists()

    expect(screen.getByText('Ses dosyası kitaplıkta yok; yeniden MP3 ekle')).toBeDefined()
    expect(screen.queryByRole('button', { name: 'Şarkı A parçasını şimdi çal' })).toBeNull()
    expect((screen.getByRole('button', { name: 'Tümünü çal' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Kuyruğa ekle' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('favori şarkı ekleme seçicisi yalnız ortak kitaplıktaki üye olmayan parçaları sunar', () => {
    const onToggleFavorite = vi.fn()
    render(
      <QueuePanel
        {...createQueuePanelProps({
          libraryItems: [ITEM_A, ITEM_B],
          favorites: [FAVORITE_A],
          openCollection: 'favorites',
          onToggleFavorite
        })}
      />
    )
    openLists()

    fireEvent.click(screen.getByRole('button', { name: 'Şarkı ekle' }))
    const select = screen.getByLabelText('Ortak kitaplıktan şarkı seç') as HTMLSelectElement
    expect([...select.options].map((option) => option.textContent)).toEqual(['Şarkı B'])
    fireEvent.click(screen.getByRole('button', { name: 'Koleksiyona ekle' }))
    expect(onToggleFavorite).toHaveBeenCalledWith(LIBRARY_B)
  })

  it('aktif kuyruk boşken kitaplıktaki şarkının korunduğunu açıklar', () => {
    render(
      <QueuePanel
        {...createQueuePanelProps({ libraryItems: [{ ...ITEM_A, inQueue: false }] })}
      />
    )
    expect(screen.getByText('Aktif kuyruk boş')).toBeDefined()
    expect(screen.getByText(/Kitaplıktaki şarkıların silinmedi/)).toBeDefined()
  })

  it('Now Playing favori düğmesi callback çalıştırır ve pressed durumunu değiştirir', () => {
    const onToggleFavorite = vi.fn()
    const track = { id: 'q-a', title: 'Şarkı A' }
    const { rerender } = render(
      <NowPlayingPanel track={track} onToggleFavorite={onToggleFavorite} />
    )
    const add = screen.getByRole('button', { name: 'Favorilere ekle' } as const)
    expect(add.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(add)
    expect(onToggleFavorite).toHaveBeenCalledTimes(1)

    rerender(<NowPlayingPanel track={track} isFavorite onToggleFavorite={onToggleFavorite} />)
    expect(screen.getByRole('button', { name: 'Favorilerden çıkar' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('track yoksa favori düğmesi gizlenir; callback yoksa disabled kalır', () => {
    const { rerender } = render(<NowPlayingPanel onToggleFavorite={noop} />)
    expect(screen.queryByRole('button', { name: 'Favorilere ekle' })).toBeNull()

    rerender(<NowPlayingPanel track={{ id: 'q-a', title: 'Şarkı A' }} />)
    expect((screen.getByRole('button', { name: 'Favorilere ekle' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
