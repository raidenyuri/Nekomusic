import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import NowPlayingPanel from '@renderer/components/NowPlayingPanel'
import QueuePanel from '@renderer/components/QueuePanel'
import type { FavoriteTrack } from '@renderer/favorites/favorites'
import type { QueueItem } from '@renderer/queue/queue'
import { createQueuePanelProps } from './helpers/queue-panel-props'

afterEach(cleanup)

const LIBRARY_A = 'a'.repeat(64)
const ITEM_A: QueueItem = { id: 'q-a', libraryId: LIBRARY_A, title: 'Şarkı A', addedAt: 1 }
const FAVORITE_A: FavoriteTrack = { libraryId: LIBRARY_A, title: 'Şarkı A', favoritedAt: 1 }

describe('Üç sekmeli kütüphane ve alt çalma çubuğu', () => {
  it('Favoriler sekmesi doğrudan erişilebilir favori detayını açar ve Listeler’e döner', () => {
    const onOpenFavorites = vi.fn()
    const onCloseCollection = vi.fn()
    render(
      <QueuePanel
        {...createQueuePanelProps({
          items: [ITEM_A],
          libraryItems: [ITEM_A],
          currentId: ITEM_A.id,
          favorites: [FAVORITE_A],
          onOpenFavorites,
          onCloseCollection
        })}
      />
    )

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Kuyruk', 'Listeler', 'Favoriler'])
    fireEvent.click(screen.getByRole('tab', { name: 'Favoriler' }))

    expect(onOpenFavorites).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('tab', { name: 'Favoriler' }).getAttribute('aria-selected')).toBe('true')
    const panel = screen.getByRole('tabpanel', { name: 'Favoriler' })
    expect(panel.id).toBe('favorites-view')
    expect(within(panel).getByRole('heading', { level: 3, name: 'Favoriler' })).toBeDefined()
    expect(within(panel).getByRole('button', { name: 'Şarkı A parçasını çal', exact: true })).toBeDefined()
    expect(screen.queryByRole('list', { name: 'Kuyruktaki şarkılar' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Listelere dön' }))
    expect(onCloseCollection).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('tab', { name: 'Listeler' }).getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Listeler' }))
  })

  it('ok, Home ve End tuşları üç sekme arasında döner ve odağı taşır', () => {
    render(<QueuePanel {...createQueuePanelProps()} />)
    const queueTab = screen.getByRole('tab', { name: 'Kuyruk' })
    queueTab.focus()

    fireEvent.keyDown(queueTab, { key: 'End' })
    const favoritesTab = screen.getByRole('tab', { name: 'Favoriler' })
    expect(favoritesTab.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(favoritesTab)

    fireEvent.keyDown(favoritesTab, { key: 'ArrowRight' })
    expect(queueTab.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(queueTab)

    fireEvent.keyDown(queueTab, { key: 'ArrowRight' })
    const listsTab = screen.getByRole('tab', { name: 'Listeler' })
    fireEvent.keyDown(listsTab, { key: 'ArrowRight' })
    expect(favoritesTab.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(favoritesTab)

    fireEvent.keyDown(favoritesTab, { key: 'Home' })
    expect(queueTab.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(queueTab)
  })

  it('çalma çubuğu sol şarkı, orta transport/seek ve sağ ses/istatistik alanlarını korur', () => {
    const { container } = render(<NowPlayingPanel track={{ id: 'q-a', title: 'Şarkı A' }} />)
    const region = screen.getByRole('region', { name: 'Şimdi Çalınan' })
    const track = container.querySelector('.player-track')
    const center = container.querySelector('.player-center')
    const actions = container.querySelector('.player-actions')

    expect(region.classList.contains('player-bar')).toBe(true)
    expect(track?.querySelector('.player-cover')).not.toBeNull()
    expect(track?.nextElementSibling).toBe(center)
    expect(center?.nextElementSibling).toBe(actions)
    expect(center?.querySelector('.transport-row')).not.toBeNull()
    expect(center?.querySelector('.progress-row')).not.toBeNull()
    expect(actions?.querySelector('.volume-row')).not.toBeNull()
    expect(actions?.querySelector('.statistics-summary')?.textContent).toBe('İstatistik')
    expect(screen.queryByText('Dinleme istatistikleri')).toBeNull()
  })
})
