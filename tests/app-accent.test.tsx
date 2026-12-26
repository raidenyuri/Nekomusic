import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '@renderer/App'
import {
  ACCENT_LABELS,
  SETTINGS_STORAGE_KEY,
  type AccentId
} from '@renderer/settings/settings'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function accentSelect(): HTMLSelectElement {
  return screen.getByRole('combobox', { name: 'Renk' }) as HTMLSelectElement
}

function storedSettings(): Record<string, unknown> {
  return JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY) ?? '{}') as Record<string, unknown>
}

describe('App AMOLED accent renkleri', () => {
  it('beş accent’i root dataset, koyu color-scheme ve kalıcı ayarla uygular', () => {
    render(<App />)
    const cases: AccentId[] = ['blue', 'pink', 'red', 'green', 'purple']

    expect(accentSelect().value).toBe('purple')
    expect(document.documentElement.dataset.accent).toBe('purple')
    expect(document.documentElement.dataset.theme).toBeUndefined()
    for (const id of cases) {
      fireEvent.change(accentSelect(), { target: { value: id } })
      expect(accentSelect().value).toBe(id)
      expect(accentSelect().selectedOptions[0]?.textContent).toBe(ACCENT_LABELS[id])
      expect(document.documentElement.dataset.accent).toBe(id)
      expect(document.documentElement.style.colorScheme).toBe('dark')
      expect(storedSettings().accent).toBe(id)
      expect(storedSettings()).not.toHaveProperty('theme')
    }
  })

  it('kayıtlı accent’i yeniden mount’ta flash olmadan ve AMOLED koyu şemayla uygular', () => {
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ volume: 0.37, muted: true, accent: 'green' })
    )
    const first = render(<App />)
    expect(accentSelect().value).toBe('green')
    expect(document.documentElement.dataset.accent).toBe('green')
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect((screen.getByLabelText('Ses düzeyi') as HTMLInputElement).value).toBe('37')
    expect(screen.getByRole('button', { name: 'Sesi aç' })).toBeDefined()

    first.unmount()
    expect(document.documentElement.dataset.accent).toBeUndefined()
    render(<App />)
    expect(accentSelect().value).toBe('green')
    expect(document.documentElement.dataset.accent).toBe('green')
    expect(document.documentElement.style.colorScheme).toBe('dark')
  })

  it('eski Sakura kaydını Pembe accent’e eşler ve sonraki yazmada theme alanını kaldırır', () => {
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ volume: 0.37, muted: false, theme: 'sakura' })
    )
    render(<App />)
    expect(accentSelect().value).toBe('pink')
    expect(document.documentElement.dataset.accent).toBe('pink')
    expect(document.documentElement.dataset.theme).toBeUndefined()

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Yoğunluk' }), { target: { value: 'compact' } })
    expect(storedSettings().accent).toBe('pink')
    expect(storedSettings().density).toBe('compact')
    expect(storedSettings().volume).toBe(0.37)
    expect(storedSettings()).not.toHaveProperty('theme')
  })

  it('accent alanından önceki kaydı Mor varsayılanıyla açar', () => {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ volume: 0.42, muted: false }))
    render(<App />)
    expect(accentSelect().value).toBe('purple')
    expect(document.documentElement.dataset.accent).toBe('purple')
    expect((screen.getByLabelText('Ses düzeyi') as HTMLInputElement).value).toBe('42')
  })

  it('accent yazma hatasında oturum içi seçimi korur ve Türkçe uyarır', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    render(<App />)
    fireEvent.change(accentSelect(), { target: { value: 'blue' } })

    expect(accentSelect().value).toBe('blue')
    expect(document.documentElement.dataset.accent).toBe('blue')
    expect(screen.getByRole('alert').textContent).toContain('yalnızca bu oturumda')
  })
})
