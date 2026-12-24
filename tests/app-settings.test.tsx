import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '@renderer/App'
import { SETTINGS_STORAGE_KEY } from '@renderer/settings/settings'

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function settingsButton(): HTMLButtonElement {
  return screen.getByRole('button', { name: 'Ayarlar' }) as HTMLButtonElement
}

function storedSettings(): Record<string, unknown> {
  return JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY) ?? '{}') as Record<string, unknown>
}

describe('App görünüm ayarları', () => {
  it('Ayarlar diyaloğunu açar, dört tercihi uygular ve Escape ile odağı geri verir', () => {
    render(<App />)
    const button = settingsButton()
    expect(document.documentElement.dataset.density).toBe('comfortable')
    expect(document.documentElement.dataset.layout).toBe('fluid')
    expect(document.documentElement.dataset.motion).toBe('system')
    expect(button.getAttribute('aria-expanded')).toBe('false')
    button.focus()

    fireEvent.click(button)
    const dialog = screen.getByRole('dialog', { name: 'NekoMusic Ayarları' })
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Ayarları kapat' }))

    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Arayüz teması' }), { target: { value: 'light' } })
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Yoğunluk' }), { target: { value: 'compact' } })
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Yerleşim genişliği' }), { target: { value: 'centered' } })
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Hareket' }), { target: { value: 'reduce' } })

    expect((screen.getByRole('combobox', { name: 'Tema' }) as HTMLSelectElement).value).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(document.documentElement.dataset.density).toBe('compact')
    expect(document.documentElement.dataset.layout).toBe('centered')
    expect(document.documentElement.dataset.motion).toBe('reduce')
    expect(storedSettings()).toEqual({
      volume: 1,
      muted: false,
      theme: 'light',
      shuffle: false,
      repeat: 'off',
      density: 'compact',
      layout: 'centered',
      motion: 'reduce'
    })

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button)
  })

  it('kayıtlı görünüm tercihlerini yeniden mount ve diyalog kontrollerinde geri yükler', () => {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({
      volume: 0.37,
      muted: true,
      theme: 'night',
      shuffle: true,
      repeat: 'all',
      density: 'compact',
      layout: 'centered',
      motion: 'reduce'
    }))
    const first = render(<App />)
    expect(document.documentElement.dataset.theme).toBe('night')
    expect(document.documentElement.dataset.density).toBe('compact')
    expect(document.documentElement.dataset.layout).toBe('centered')
    expect(document.documentElement.dataset.motion).toBe('reduce')
    first.unmount()

    expect(document.documentElement.dataset.density).toBeUndefined()
    expect(document.documentElement.dataset.layout).toBeUndefined()
    expect(document.documentElement.dataset.motion).toBeUndefined()
    render(<App />)
    expect(document.documentElement.dataset.theme).toBe('night')
    expect(document.documentElement.dataset.density).toBe('compact')
    expect(document.documentElement.dataset.layout).toBe('centered')
    expect(document.documentElement.dataset.motion).toBe('reduce')

    fireEvent.click(settingsButton())
    expect((screen.getByRole('combobox', { name: 'Arayüz teması' }) as HTMLSelectElement).value).toBe('night')
    expect((screen.getByRole('combobox', { name: 'Yoğunluk' }) as HTMLSelectElement).value).toBe('compact')
    expect((screen.getByRole('combobox', { name: 'Yerleşim genişliği' }) as HTMLSelectElement).value).toBe('centered')
    expect((screen.getByRole('combobox', { name: 'Hareket' }) as HTMLSelectElement).value).toBe('reduce')
    expect((screen.getByLabelText('Ses düzeyi') as HTMLInputElement).value).toBe('37')
  })

  it('Ayarlar açıkken global kısayolları engeller, kapanınca yeniden etkinleştirir', () => {
    render(<App />)
    const volume = screen.getByLabelText('Ses düzeyi') as HTMLInputElement
    fireEvent.click(settingsButton())
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    fireEvent.keyDown(window, { key: 'm' })
    expect(volume.value).toBe('100')
    expect(window.localStorage.getItem(SETTINGS_STORAGE_KEY)).toBeNull()

    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(volume.value).toBe('95')
    expect(storedSettings().volume).toBe(0.95)
  })

  it('yazma hatasında oturum içi görünümü korur ve uyarıyı diyalogda gösterir', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    render(<App />)
    fireEvent.click(settingsButton())
    const dialog = screen.getByRole('dialog', { name: 'NekoMusic Ayarları' })
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Yoğunluk' }), { target: { value: 'compact' } })

    expect(document.documentElement.dataset.density).toBe('compact')
    expect(within(dialog).getByRole('alert').textContent).toContain('yalnızca bu oturumda')
  })
})
