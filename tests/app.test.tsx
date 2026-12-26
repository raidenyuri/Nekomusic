import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from '@renderer/App'

afterEach(cleanup)

describe('App smoke test', () => {
  it('üst başlığı, üç kütüphane sekmesini ve alt çalma çubuğunu render eder', () => {
    render(<App />)

    expect(screen.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeDefined()
    expect(screen.getByRole('heading', { level: 2, name: 'Şimdi Çalınan' })).toBeDefined()
    expect(screen.getByRole('heading', { level: 2, name: 'Çalma Akışı' })).toBeDefined()
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Kuyruk', 'Listeler', 'Favoriler'])
  })

  it('kayan şarkı alanı main içinde, çalma çubuğu main dışında ve alt sıradadır', () => {
    render(<App />)

    const main = screen.getByRole('main')
    expect(main).toBeDefined()
    expect(main.className).toBe('content')
    expect(main.querySelector('h1')).toBeNull()

    const nowPlaying = screen.getByRole('heading', { level: 2, name: 'Şimdi Çalınan' })
    const player = nowPlaying.closest('.player-bar')
    const queue = screen.getByRole('heading', { level: 2, name: 'Çalma Akışı' })
    expect(main.contains(queue)).toBe(true)
    expect(main.contains(nowPlaying)).toBe(false)
    expect(player).not.toBeNull()
    expect(main.nextElementSibling).toBe(player)
  })

  it('sekme değişiminde aynı alt çalma çubuğunu korur', () => {
    render(<App />)
    const player = screen.getByRole('region', { name: 'Şimdi Çalınan' })

    fireEvent.click(screen.getByRole('tab', { name: 'Favoriler' }))

    expect(screen.getByRole('region', { name: 'Şimdi Çalınan' })).toBe(player)
    expect(screen.getByRole('tab', { name: 'Favoriler' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('heading', { level: 3, name: 'Favoriler' })).toBeDefined()
  })
})
