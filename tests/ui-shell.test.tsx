import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Header from '@renderer/components/Header'
import NowPlayingPanel from '@renderer/components/NowPlayingPanel'
import QueuePanel from '@renderer/components/QueuePanel'
import type { QueueItem } from '@renderer/queue/queue'

afterEach(cleanup)

const noop = (): void => {}

const emptyQueuePanelProps = {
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

describe('Header', () => {
  it('marka adını gösterir', () => {
    render(<Header />)
    expect(screen.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeDefined()
  })

  it('callback verilirse dosya kontrolleri, Tema, Ayarlar ve Yardım etkin olur', () => {
    render(<Header onOpenFiles={noop} onOpenFolder={noop} onThemeChange={noop} onHelp={noop} onSettings={noop} />)

    expect((screen.getByRole('button', { name: 'Dosya Aç' }) as HTMLButtonElement).disabled).toBe(false)
    expect((screen.getByRole('button', { name: 'Klasör Aç' }) as HTMLButtonElement).disabled).toBe(false)
    expect((screen.getByRole('combobox', { name: 'Tema' }) as HTMLSelectElement).disabled).toBe(false)
    expect((screen.getByRole('button', { name: 'Ayarlar' }) as HTMLButtonElement).disabled).toBe(false)
    expect((screen.getByRole('button', { name: 'Yardım' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('callback yoksa tüm üst kontroller disabled kalır', () => {
    render(<Header />)

    for (const label of ['Dosya Aç', 'Klasör Aç', 'Ayarlar', 'Yardım']) {
      expect((screen.getByRole('button', { name: label }) as HTMLButtonElement).disabled).toBe(true)
    }
    expect((screen.getByRole('combobox', { name: 'Tema' }) as HTMLSelectElement).disabled).toBe(true)
  })

  it('yedi gerçek tema seçeneğini listeler ve değişikliği bildirir', () => {
    const onThemeChange = vi.fn()
    render(<Header theme="dark" onThemeChange={onThemeChange} />)

    const select = screen.getByRole('combobox', { name: 'Tema' }) as HTMLSelectElement
    expect(within(select).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Neko Koyu',
      'Gece Mavisi',
      'Açık',
      'Gece',
      'Sakura',
      'Matcha',
      'Karamel'
    ])
    fireEvent.change(select, { target: { value: 'midnight' } })
    expect(onThemeChange).toHaveBeenCalledWith('midnight')
  })

  it('busy durumunda dosya, Ayarlar ve Yardım kontrolleri disabled olur; tema bağımsız kalır', () => {
    render(<Header onOpenFiles={noop} onOpenFolder={noop} onThemeChange={noop} onHelp={noop} onSettings={noop} busy />)

    for (const label of ['Dosya Aç', 'Klasör Aç']) {
      const button = screen.getByRole('button', { name: label }) as HTMLButtonElement
      expect(button.disabled).toBe(true)
      expect(button.getAttribute('aria-busy')).toBe('true')
    }
    expect((screen.getByRole('button', { name: 'Ayarlar' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Yardım' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('combobox', { name: 'Tema' }) as HTMLSelectElement).disabled).toBe(false)
  })

  it('Dosya Aç callback gerçekten çağrılır', () => {
    const onOpenFiles = vi.fn()
    render(<Header onOpenFiles={onOpenFiles} onOpenFolder={noop} />)

    fireEvent.click(screen.getByRole('button', { name: 'Dosya Aç' }))
    expect(onOpenFiles).toHaveBeenCalledTimes(1)
  })

  it('Yardım callback çalışır ve dialog durumunu aria-expanded ile taşır', () => {
    const onHelp = vi.fn()
    const { rerender } = render(<Header onHelp={onHelp} />)
    const help = screen.getByRole('button', { name: 'Yardım' })
    expect(help.getAttribute('aria-haspopup')).toBe('dialog')
    expect(help.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(help)
    expect(onHelp).toHaveBeenCalledTimes(1)
    rerender(<Header onHelp={onHelp} helpOpen />)
    expect(screen.getByRole('button', { name: 'Yardım' }).getAttribute('aria-expanded')).toBe('true')
  })

  it('Ayarlar callback çalışır ve dialog durumunu aria-expanded ile taşır', () => {
    const onSettings = vi.fn()
    const { rerender } = render(<Header onSettings={onSettings} />)
    const settings = screen.getByRole('button', { name: 'Ayarlar' })
    expect(settings.getAttribute('aria-haspopup')).toBe('dialog')
    expect(settings.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(settings)
    expect(onSettings).toHaveBeenCalledTimes(1)
    rerender(<Header onSettings={onSettings} settingsOpen />)
    expect(screen.getByRole('button', { name: 'Ayarlar' }).getAttribute('aria-expanded')).toBe('true')
  })
})

describe('NowPlayingPanel', () => {
  it('boş durum başlığını ve dürüst açıklamayı gösterir', () => {
    render(<NowPlayingPanel />)
    expect(screen.getByText('Çalan şarkı yok')).toBeDefined()
    expect(screen.getByText(/Dosya aç, klasör seç veya MP3 dosyalarını/)).toBeDefined()
  })

  it('oynatma ve ses kontrolleri track yokken disabled durumdadır', () => {
    render(<NowPlayingPanel />)
    const panel = screen.getByRole('region')

    for (const label of ['Önceki şarkı', 'Oynat', 'Sonraki şarkı']) {
      const button = within(panel).getByRole('button', { name: label })
      expect((button as HTMLButtonElement).disabled).toBe(true)
    }

    for (const label of ['Şarkı ilerlemesi', 'Ses düzeyi']) {
      const control = within(panel).getByLabelText(label)
      expect((control as HTMLInputElement).disabled).toBe(true)
    }
  })

  it('önceki/sonraki boundary tabanlı disabled olur', () => {
    render(
      <NowPlayingPanel
        track={{ id: 'a', title: 'A' }}
        playback={{ status: 'ready', track: null, currentTime: 0, duration: 100, volume: 1, muted: false, error: null }}
        onTogglePlay={noop}
        onPrevious={noop}
        onNext={noop}
        canGoPrevious={false}
        canGoNext={true}
      />
    )

    const prev = screen.getByRole('button', { name: 'Önceki şarkı' }) as HTMLButtonElement
    const next = screen.getByRole('button', { name: 'Sonraki şarkı' }) as HTMLButtonElement
    expect(prev.disabled).toBe(true)
    expect(next.disabled).toBe(false)
  })

  it('tüm dekoratif SVG ikonları aria-hidden taşır', () => {
    render(<NowPlayingPanel />)
    const svgs = document.querySelectorAll('svg')
    expect(svgs.length).toBeGreaterThan(0)
    for (const svg of svgs) {
      expect(svg.getAttribute('aria-hidden')).toBe('true')
    }
  })
})


describe('QueuePanel', () => {  it('boş kuyrukta dürüst mesaj ve öneri gösterir', () => {
    const { container } = render(<QueuePanel {...emptyQueuePanelProps} />)
    expect(container.querySelectorAll('.pixel-decor')).toHaveLength(0)
    expect(screen.getByText(/MP3 dosyalarını veya bir klasörü/)).toBeDefined()
    expect(screen.getByText('Müziklerini buraya bırak')).toBeDefined()
    expect(screen.queryByText('Aramaya uygun şarkı yok.')).toBeNull()
  })

  it('arama sonucu yoksa ayrı mesaj gösterir', () => {
    render(
      <QueuePanel
        {...emptyQueuePanelProps}
        items={[]}
        totalItems={2}
        currentId="a"
        query="ceylan"
      />
    )
    expect(screen.getByText('Aramaya uygun şarkı yok.')).toBeDefined()
    expect(screen.queryByText('Müziklerini buraya bırak')).toBeNull()
  })

  it('liste itemleri, current vurgusu ve çıkarma erişilebilir adları', () => {
    const items: QueueItem[] = [
      { id: 'a', title: 'Ahmet Şarkısı', addedAt: 1 },
      { id: 'b', title: 'Burak Şarkısı', addedAt: 2 }
    ]
    const onSelectItem = vi.fn()
    const onRemoveItem = vi.fn()
    render(
      <QueuePanel
        {...emptyQueuePanelProps}
        items={items}
        totalItems={2}
        currentId="b"
        onSelectItem={onSelectItem}
        onRemoveItem={onRemoveItem}
      />
    )

    expect(screen.getByText('Ahmet Şarkısı')).toBeDefined()
    const current = screen.getByText('Burak Şarkısı')
    expect(current.getAttribute('aria-current')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Burak Şarkısı parçasını çıkar' }))
    expect(onRemoveItem).toHaveBeenCalledWith('b')

    fireEvent.click(screen.getByText('Ahmet Şarkısı'))
    expect(onSelectItem).toHaveBeenCalledWith('a')
  })

  it('arama ve sıralama kontrolleri değişiklikleri bildirir', () => {
    const onQueryChange = vi.fn()
    const onSortChange = vi.fn()
    render(<QueuePanel {...emptyQueuePanelProps} onQueryChange={onQueryChange} onSortChange={onSortChange} />)

    fireEvent.change(screen.getByLabelText('Kuyrukta ara'), { target: { value: 'ah' } })
    expect(onQueryChange).toHaveBeenCalledWith('ah')

    fireEvent.change(screen.getByLabelText('Sıralama'), { target: { value: 'title-asc' } })
    expect(onSortChange).toHaveBeenCalledWith('title-asc')
  })

  it('özet hata mesajı görünür', () => {
    render(
      <QueuePanel
        {...emptyQueuePanelProps}
        summaryError="Şu dosyalar eklenmedi (yalnızca MP3 desteklenir): c.txt"
      />
    )
    expect(screen.getByRole('alert').textContent).toContain('c.txt')
  })
})
