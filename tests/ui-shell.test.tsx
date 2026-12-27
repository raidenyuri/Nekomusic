
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Header from '@renderer/components/Header'
import NowPlayingPanel from '@renderer/components/NowPlayingPanel'
import QueuePanel from '@renderer/components/QueuePanel'
import type { QueueItem } from '@renderer/queue/queue'
import { createQueuePanelProps } from './helpers/queue-panel-props'

afterEach(cleanup)

const noop = (): void => {}

describe('Header', () => {
  it('marka adını gösterir', () => {
    render(<Header />)
    expect(screen.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeDefined()
  })

  it('marka logosunu gömülü Neko görseliyle gösterir', () => {
    const { container } = render(<Header />)
    const logo = container.querySelector('img.header-logo')
    expect(logo).toBeInstanceOf(HTMLImageElement)
    if (!(logo instanceof HTMLImageElement)) {
      throw new Error('NekoMusic marka logosu img elementi değil')
    }
    expect(logo.getAttribute('src')?.startsWith('data:image/png;base64,')).toBe(true)
    expect(logo.getAttribute('width')).toBe('40')
    expect(logo.getAttribute('height')).toBe('40')
    expect(logo.getAttribute('alt')).toBe('')
  })

  it('callback verilirse dosya kontrolleri, Renk, Ayarlar ve Yardım etkin olur', () => {
    render(<Header onOpenFiles={noop} onOpenFolder={noop} onAccentChange={noop} onHelp={noop} onSettings={noop} />)

    expect((screen.getByRole('button', { name: 'Dosya Aç' }) as HTMLButtonElement).disabled).toBe(false)
    expect((screen.getByRole('button', { name: 'Klasör Aç' }) as HTMLButtonElement).disabled).toBe(false)
    expect((screen.getByRole('combobox', { name: 'Renk' }) as HTMLSelectElement).disabled).toBe(false)
    expect((screen.getByRole('button', { name: 'Ayarlar' }) as HTMLButtonElement).disabled).toBe(false)
    expect((screen.getByRole('button', { name: 'Yardım' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('callback yoksa tüm üst kontroller disabled kalır', () => {
    render(<Header />)

    for (const label of ['Dosya Aç', 'Klasör Aç', 'Ayarlar', 'Yardım']) {
      expect((screen.getByRole('button', { name: label }) as HTMLButtonElement).disabled).toBe(true)
    }
    expect((screen.getByRole('combobox', { name: 'Renk' }) as HTMLSelectElement).disabled).toBe(true)
  })

  it('beş gerçek accent seçeneğini listeler ve değişikliği bildirir', () => {
    const onAccentChange = vi.fn()
    render(<Header accent="purple" onAccentChange={onAccentChange} />)

    const select = screen.getByRole('combobox', { name: 'Renk' }) as HTMLSelectElement
    expect(within(select).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Mor',
      'Mavi',
      'Pembe',
      'Kırmızı',
      'Yeşil'
    ])
    fireEvent.change(select, { target: { value: 'blue' } })
    expect(onAccentChange).toHaveBeenCalledWith('blue')
  })

  it('busy durumunda dosya, Ayarlar ve Yardım kontrolleri disabled olur; accent bağımsız kalır', () => {
    render(<Header onOpenFiles={noop} onOpenFolder={noop} onAccentChange={noop} onHelp={noop} onSettings={noop} busy />)

    for (const label of ['Dosya Aç', 'Klasör Aç']) {
      const button = screen.getByRole('button', { name: label }) as HTMLButtonElement
      expect(button.disabled).toBe(true)
      expect(button.getAttribute('aria-busy')).toBe('true')
    }
    expect((screen.getByRole('button', { name: 'Ayarlar' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Yardım' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('combobox', { name: 'Renk' }) as HTMLSelectElement).disabled).toBe(false)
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


describe('QueuePanel', () => {
  it('ilk boş durumda Çalma Akışı ve dürüst ekleme önerisini gösterir', () => {
    render(<QueuePanel {...createQueuePanelProps()} />)

    expect(screen.getByRole('heading', { level: 2, name: 'Çalma Akışı' })).toBeDefined()
    expect(screen.getByText('Müziklerini buraya bırak')).toBeDefined()
    expect(screen.getByText(/MP3 dosyalarını veya bir klasörü/)).toBeDefined()
    expect(screen.getByText('0 şarkı')).toBeDefined()
  })

  it('ortak kitaplık dolu ama aktif kuyruk boşsa silinmediğini açıklar', () => {
    const libraryItem: QueueItem = { id: 'a', libraryId: 'a'.repeat(64), title: 'Ahmet', addedAt: 1, inQueue: false }
    render(<QueuePanel {...createQueuePanelProps({ libraryItems: [libraryItem] })} />)

    expect(screen.getByText('Aktif kuyruk boş')).toBeDefined()
    expect(screen.getByText(/Kitaplıktaki şarkıların silinmedi/)).toBeDefined()
    expect(screen.queryByText('Müziklerini buraya bırak')).toBeNull()
  })

  it('aktif sıra, previous/current/upcoming etiketleri ve satır callbacklerini gösterir', () => {
    const items: QueueItem[] = [
      { id: 'a', libraryId: 'a'.repeat(64), title: 'Ahmet Şarkısı', addedAt: 1 },
      { id: 'b', libraryId: 'b'.repeat(64), title: 'Burak Şarkısı', addedAt: 2 },
      { id: 'c', libraryId: 'c'.repeat(64), title: 'Ceylan Şarkısı', addedAt: 3 }
    ]
    const onSelectItem = vi.fn()
    const onRemoveItem = vi.fn()
    const onMoveItem = vi.fn()
    render(
      <QueuePanel
        {...createQueuePanelProps({ items, libraryItems: items, currentId: 'b', onSelectItem, onRemoveItem, onMoveItem })}
      />
    )

    expect(screen.getByText('Önceki')).toBeDefined()
    expect(screen.getByText('Şimdi')).toBeDefined()
    expect(screen.getByText('Sıradaki')).toBeDefined()
    expect(screen.getByText('Burak Şarkısı').getAttribute('aria-current')).toBe('true')

    fireEvent.click(screen.getByText('Ahmet Şarkısı'))
    expect(onSelectItem).toHaveBeenCalledWith('a')
    fireEvent.click(screen.getByRole('button', { name: 'Burak Şarkısı parçasını kuyruktan çıkar' }))
    expect(onRemoveItem).toHaveBeenCalledWith('b')
    fireEvent.click(screen.getByRole('button', { name: 'Ceylan Şarkısı parçasını yukarı taşı' }))
    expect(onMoveItem).toHaveBeenCalledWith('c', -1)
  })

  it('kuyruk listesi tek şarkıda bile dekoratif timeline sınıfı taşımaz', () => {
    const item: QueueItem = { id: 'a', libraryId: 'a'.repeat(64), title: 'Ahmet', addedAt: 1 }
    render(<QueuePanel {...createQueuePanelProps({ items: [item], libraryItems: [item], currentId: 'a' })} />)

    const queue = screen.getByRole('list', { name: 'Kuyruktaki şarkılar' })
    expect(queue.className).toBe('queue-list')
    expect(queue.classList.contains('queue-timeline')).toBe(false)
  })

  it('eski arama, sıralama, favori filtresi ve satır koleksiyon kontrollerini render etmez', () => {
    const item: QueueItem = { id: 'a', libraryId: 'a'.repeat(64), title: 'Ahmet', addedAt: 1 }
    render(<QueuePanel {...createQueuePanelProps({ items: [item], libraryItems: [item], currentId: 'a' })} />)

    expect(screen.queryByPlaceholderText('Şarkı adına göre ara…')).toBeNull()
    expect(screen.queryByLabelText('Kuyrukta ara')).toBeNull()
    expect(screen.queryByLabelText('Sıralama')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Favorileri göster' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Tüm kuyruğu göster' })).toBeNull()
    expect(screen.queryByRole('button', { name: /favorilere ekle|listesine ekle/ })).toBeNull()
  })

  it('kuyruk geri bildirimini erişilebilir status ve dekoratif işaretle gösterir', () => {
    render(
      <QueuePanel
        {...createQueuePanelProps({
          feedback: {
            id: 7,
            kind: 'removed',
            message: 'Şarkı kuyruktan çıkarıldı; ortak kitaplıkta kaldı.'
          }
        })}
      />
    )

    const status = screen.getByRole('status')
    expect(status.textContent).toContain('ortak kitaplıkta kaldı')
    expect(status.getAttribute('aria-atomic')).toBe('true')
    expect(status.classList.contains('queue-feedback--removed')).toBe(true)
    expect(status.querySelector('.queue-feedback-dot')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('sürükle bırak ipucunu üç sekmenin hepsinde gösterir', () => {
    render(<QueuePanel {...createQueuePanelProps({ dragActive: true })} />)

    expect(screen.getByRole('status').textContent).toContain('ortak kitaplığa ve kuyruğa ekle')
    fireEvent.click(screen.getByRole('tab', { name: 'Listeler' }))
    expect(screen.getByRole('status').textContent).toContain('ortak kitaplığa ve kuyruğa ekle')
    fireEvent.click(screen.getByRole('tab', { name: 'Favoriler' }))
    expect(screen.getByRole('status').textContent).toContain('ortak kitaplığa ve kuyruğa ekle')
  })

  it('özet hata mesajını alert içinde görünür', () => {
    render(
      <QueuePanel
        {...createQueuePanelProps({ summaryError: 'Şu dosyalar eklenmedi (yalnızca MP3 desteklenir): c.txt' })}
      />
    )
    expect(screen.getByRole('alert').textContent).toContain('c.txt')
  })
})
