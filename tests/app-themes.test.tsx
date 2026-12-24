import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '@renderer/App'
import { SETTINGS_STORAGE_KEY, THEME_LABELS, type ThemeId } from '@renderer/settings/settings'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function themeSelect(): HTMLSelectElement {
  return screen.getByRole('combobox', { name: 'Tema' }) as HTMLSelectElement
}

function storedTheme(): unknown {
  return (JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY) ?? '{}') as { theme?: unknown }).theme
}

describe('App themes', () => {
  it('yedi temayı root dataset, color-scheme ve kalıcı ayarla uygular', () => {
    render(<App />)
    const cases: { id: ThemeId; colorScheme: string }[] = [
      { id: 'dark', colorScheme: 'dark' },
      { id: 'midnight', colorScheme: 'dark' },
      { id: 'light', colorScheme: 'light' },
      { id: 'night', colorScheme: 'dark' },
      { id: 'sakura', colorScheme: 'light' },
      { id: 'matcha', colorScheme: 'light' },
      { id: 'karamel', colorScheme: 'light' }
    ]

    expect(themeSelect().value).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    for (const { id, colorScheme } of cases) {
      fireEvent.change(themeSelect(), { target: { value: id } })
      expect(themeSelect().value).toBe(id)
      expect(themeSelect().selectedOptions[0]?.textContent).toBe(THEME_LABELS[id])
      expect(document.documentElement.dataset.theme).toBe(id)
      expect(document.documentElement.style.colorScheme).toBe(colorScheme)
      expect(storedTheme()).toBe(id)
    }
  })

  it('kayıtlı açık temayı yeniden mount’ta flash olmadan uygular', () => {
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ volume: 0.37, muted: true, theme: 'light' })
    )
    const first = render(<App />)
    expect(themeSelect().value).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(document.documentElement.style.colorScheme).toBe('light')
    expect((screen.getByLabelText('Ses düzeyi') as HTMLInputElement).value).toBe('37')
    expect(screen.getByRole('button', { name: 'Sesi aç' })).toBeDefined()

    first.unmount()
    expect(document.documentElement.dataset.theme).toBeUndefined()
    render(<App />)
    expect(themeSelect().value).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('kayıtlı Gece temasını yeniden mount’ta koyu renk şemasıyla uygular', () => {
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ volume: 0.37, muted: true, theme: 'night' })
    )
    const first = render(<App />)
    expect(themeSelect().value).toBe('night')
    expect(document.documentElement.dataset.theme).toBe('night')
    expect(document.documentElement.style.colorScheme).toBe('dark')

    first.unmount()
    render(<App />)
    expect(themeSelect().value).toBe('night')
    expect(document.documentElement.dataset.theme).toBe('night')
    expect(document.documentElement.style.colorScheme).toBe('dark')
  })

  it('kayıtlı Sakura temasını yeniden mount’ta açık renk şemasıyla uygular', () => {
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ volume: 0.37, muted: true, theme: 'sakura' })
    )
    const first = render(<App />)
    expect(themeSelect().value).toBe('sakura')
    expect(document.documentElement.dataset.theme).toBe('sakura')
    expect(document.documentElement.style.colorScheme).toBe('light')

    first.unmount()
    render(<App />)
    expect(themeSelect().value).toBe('sakura')
    expect(document.documentElement.dataset.theme).toBe('sakura')
    expect(document.documentElement.style.colorScheme).toBe('light')
  })

  it('kayıtlı Matcha temasını yeniden mount’ta açık renk şemasıyla uygular', () => {
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ volume: 0.37, muted: true, theme: 'matcha' })
    )
    const first = render(<App />)
    expect(themeSelect().value).toBe('matcha')
    expect(document.documentElement.dataset.theme).toBe('matcha')
    expect(document.documentElement.style.colorScheme).toBe('light')

    first.unmount()
    render(<App />)
    expect(themeSelect().value).toBe('matcha')
    expect(document.documentElement.dataset.theme).toBe('matcha')
    expect(document.documentElement.style.colorScheme).toBe('light')
  })

  it('kayıtlı Karamel temasını yeniden mount’ta açık renk şemasıyla uygular', () => {
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ volume: 0.37, muted: true, theme: 'karamel' })
    )
    const first = render(<App />)
    expect(themeSelect().value).toBe('karamel')
    expect(document.documentElement.dataset.theme).toBe('karamel')
    expect(document.documentElement.style.colorScheme).toBe('light')

    first.unmount()
    render(<App />)
    expect(themeSelect().value).toBe('karamel')
    expect(document.documentElement.dataset.theme).toBe('karamel')
    expect(document.documentElement.style.colorScheme).toBe('light')
  })

  it('tema alanından önceki kaydı Neko Koyu sayar', () => {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ volume: 0.42, muted: false }))
    render(<App />)
    expect(themeSelect().value).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect((screen.getByLabelText('Ses düzeyi') as HTMLInputElement).value).toBe('42')
  })

  it('tema yazma hatasında oturum içi seçimi korur ve Türkçe uyarır', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    render(<App />)
    fireEvent.change(themeSelect(), { target: { value: 'midnight' } })

    expect(themeSelect().value).toBe('midnight')
    expect(document.documentElement.dataset.theme).toBe('midnight')
    expect(screen.getByRole('alert').textContent).toContain('yalnızca bu oturumda')
  })
})
