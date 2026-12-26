import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import HelpDialog from '@renderer/components/HelpDialog'

afterEach(() => {
  cleanup()
  document.querySelectorAll('[data-help-test-outside]').forEach((element) => element.remove())
})

describe('HelpDialog', () => {
  it('Türkçe kullanım içeriğini ve kısayol tablosunu gösterir', () => {
    render(<HelpDialog onClose={vi.fn()} />)

    const dialog = screen.getByRole('dialog', { name: 'NekoMusic Yardımı' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(within(dialog).getByText(/Yalnızca MP3 desteklenir/)).toBeDefined()
    expect(within(dialog).getByText(/Duraklatma süresi dinleme süresine eklenmez/)).toBeDefined()
    expect(within(dialog).getByText(/orijinal dosya yolları arayüze açılmaz/)).toBeDefined()
    expect(within(dialog).getByText(/aktif kuyruğun manuel sırasını değiştirmez/)).toBeDefined()
    expect(within(dialog).getByText(/Tek yalnızca şarkı kendiliğinden bittiğinde/)).toBeDefined()
    expect(within(dialog).getByText(/ortak kitaplık, aktif kuyruk ve ayarlar geri yüklenir/)).toBeDefined()
    expect(within(dialog).getByText(/Rahat\/Kompakt yoğunluğu/)).toBeDefined()
    expect(within(dialog).getByText(/çalma listesi oluştur/)).toBeDefined()
    expect(within(dialog).getByText(/koleksiyon detayını yine Listeler içinde açar/)).toBeDefined()
    expect(within(dialog).getByText(/Favoriler sekmesi doğrudan favori detayını açar/)).toBeDefined()
    expect(within(dialog).getByText(/Alt çalma çubuğundaki kalp düğmesiyle/)).toBeDefined()
    expect(within(dialog).getByText(/aktif kuyruğu koleksiyonla değiştirir/)).toBeDefined()
    expect(within(dialog).getByText(/Yardım veya Ayarlar açıkken/)).toBeDefined()
    expect(within(dialog).getByText(/Kitaplıkta kalan şarkılar depolama alanı kullanmaya devam eder/)).toBeDefined()

    const table = within(dialog).getByRole('table', { name: 'NekoMusic klavye kısayolları' })
    expect(within(table).getByText('Oynat / duraklat')).toBeDefined()
    expect(within(table).getByText('5 saniye geri / ileri sar')).toBeDefined()
    expect(within(table).getByText('Sonraki / önceki parça')).toBeDefined()
  })

  it('açılışta Kapat düğmesine odaklanır ve unmount’ta önceki odağı geri verir', () => {
    const outside = document.createElement('button')
    outside.dataset.helpTestOutside = 'true'
    outside.textContent = 'Dış düğme'
    document.body.appendChild(outside)
    outside.focus()

    const { unmount } = render(<HelpDialog onClose={vi.fn()} />)
    const close = screen.getByRole('button', { name: 'Yardımı kapat' })
    expect(document.activeElement).toBe(close)

    unmount()
    expect(document.activeElement).toBe(outside)
  })

  it('Escape kapatma isteği üretir', () => {
    const onClose = vi.fn()
    render(<HelpDialog onClose={onClose} />)

    expect(fireEvent.keyDown(document, { key: 'Escape' })).toBe(false)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('Tab ve Shift+Tab odağı diyalog içinde tutar', () => {
    render(<HelpDialog onClose={vi.fn()} />)
    const close = screen.getByRole('button', { name: 'Yardımı kapat' })

    expect(fireEvent.keyDown(document, { key: 'Tab' })).toBe(false)
    expect(document.activeElement).toBe(close)
    expect(fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })).toBe(false)
    expect(document.activeElement).toBe(close)
  })

  it('yalnızca arka plan tıklaması ve Kapat düğmesi kapatma ister', () => {
    const onClose = vi.fn()
    render(<HelpDialog onClose={onClose} />)
    const dialog = screen.getByRole('dialog')
    const backdrop = dialog.parentElement as HTMLElement

    fireEvent.click(dialog)
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(backdrop)
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Yardımı kapat' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
