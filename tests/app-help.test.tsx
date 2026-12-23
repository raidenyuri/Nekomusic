import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from '@renderer/App'
import { SETTINGS_STORAGE_KEY } from '@renderer/settings/settings'

afterEach(cleanup)

describe('App Yardım akışı', () => {
  it('Yardım düğmesi diyaloğu açar, Escape kapatır ve odağı geri verir', () => {
    render(<App />)
    const help = screen.getByRole('button', { name: 'Yardım' }) as HTMLButtonElement
    expect(help.disabled).toBe(false)
    expect(help.getAttribute('aria-expanded')).toBe('false')
    help.focus()

    fireEvent.click(help)
    expect(screen.getByRole('dialog', { name: 'NekoMusic Yardımı' })).toBeDefined()
    expect(help.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Yardımı kapat' }))

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(help.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(help)
  })

  it('Yardım açıkken global kısayolları engeller, kapanınca yeniden etkinleştirir', () => {
    render(<App />)
    const volume = screen.getByLabelText('Ses düzeyi') as HTMLInputElement
    expect(volume.value).toBe('100')

    fireEvent.click(screen.getByRole('button', { name: 'Yardım' }))
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    fireEvent.keyDown(window, { key: 'm' })
    expect(volume.value).toBe('100')
    expect(window.localStorage.getItem(SETTINGS_STORAGE_KEY)).toBeNull()

    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(volume.value).toBe('95')
    const settings = JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY) ?? '{}') as { volume?: number }
    expect(settings.volume).toBe(0.95)
  })
})
