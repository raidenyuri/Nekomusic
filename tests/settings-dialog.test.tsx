import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SettingsDialog from '@renderer/components/SettingsDialog'
import type { AppearanceSettings } from '@renderer/settings/settings'

const defaults: AppearanceSettings = {
  theme: 'dark',
  density: 'comfortable',
  layout: 'fluid',
  motion: 'system'
}

afterEach(() => {
  cleanup()
  document.querySelectorAll('[data-settings-test-outside]').forEach((element) => element.remove())
})

describe('SettingsDialog', () => {
  it('görünüm kontrollerini, seçenekleri ve kalıcı yazma uyarısını gösterir', () => {
    render(
      <SettingsDialog
        settings={defaults}
        onChange={vi.fn()}
        onClose={vi.fn()}
        saveError="Ayarlar kalıcı olarak kaydedilemedi."
      />
    )

    const dialog = screen.getByRole('dialog', { name: 'NekoMusic Ayarları' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(within(dialog).getByRole('combobox', { name: 'Arayüz teması' })).toBeDefined()
    expect(within(dialog).getAllByRole('option')).toHaveLength(13)
    expect(within(dialog).getByRole('combobox', { name: 'Yoğunluk' })).toBeDefined()
    expect(within(dialog).getByRole('combobox', { name: 'Yerleşim genişliği' })).toBeDefined()
    expect(within(dialog).getByRole('combobox', { name: 'Hareket' })).toBeDefined()
    expect(within(dialog).getByRole('alert').textContent).toContain('kaydedilemedi')
    expect(within(dialog).getByText(/kuyruk, çalma konumu ve oynatma durumu korunur/)).toBeDefined()
  })

  it('her kontrol yalnızca geçerli kendi alanını içeren patch üretir', () => {
    const onChange = vi.fn()
    render(<SettingsDialog settings={defaults} onChange={onChange} onClose={vi.fn()} />)

    fireEvent.change(screen.getByRole('combobox', { name: 'Arayüz teması' }), { target: { value: 'matcha' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'Yoğunluk' }), { target: { value: 'compact' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'Yerleşim genişliği' }), { target: { value: 'centered' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'Hareket' }), { target: { value: 'reduce' } })

    expect(onChange.mock.calls).toEqual([
      [{ theme: 'matcha' }],
      [{ density: 'compact' }],
      [{ layout: 'centered' }],
      [{ motion: 'reduce' }]
    ])
  })

  it('açılışta Kapat düğmesine odaklanır ve unmount’ta önceki odağı geri verir', () => {
    const outside = document.createElement('button')
    outside.dataset.settingsTestOutside = 'true'
    outside.textContent = 'Dış düğme'
    document.body.appendChild(outside)
    outside.focus()

    const { unmount } = render(<SettingsDialog settings={defaults} onChange={vi.fn()} onClose={vi.fn()} />)
    const close = screen.getByRole('button', { name: 'Ayarları kapat' })
    expect(document.activeElement).toBe(close)

    unmount()
    expect(document.activeElement).toBe(outside)
  })

  it('Escape kapatma isteği üretir', () => {
    const onClose = vi.fn()
    render(<SettingsDialog settings={defaults} onChange={vi.fn()} onClose={onClose} />)

    expect(fireEvent.keyDown(document, { key: 'Escape' })).toBe(false)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('Tab ve Shift+Tab odağı diyalog içinde tutar', () => {
    render(<SettingsDialog settings={defaults} onChange={vi.fn()} onClose={vi.fn()} />)
    const close = screen.getByRole('button', { name: 'Ayarları kapat' })
    const motion = screen.getByRole('combobox', { name: 'Hareket' })

    expect(fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })).toBe(false)
    expect(document.activeElement).toBe(motion)
    expect(fireEvent.keyDown(document, { key: 'Tab' })).toBe(false)
    expect(document.activeElement).toBe(close)
  })

  it('yalnızca arka plan tıklaması ve Kapat düğmesi kapatma ister', () => {
    const onClose = vi.fn()
    render(<SettingsDialog settings={defaults} onChange={vi.fn()} onClose={onClose} />)
    const dialog = screen.getByRole('dialog')
    const backdrop = dialog.parentElement as HTMLElement

    fireEvent.click(dialog)
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(backdrop)
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Ayarları kapat' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
