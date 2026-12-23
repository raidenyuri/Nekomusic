import { cleanup } from "@testing-library/react"; import { afterEach } from "vitest";
afterEach(cleanup);
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Header from '@renderer/components/Header'
import NowPlayingPanel from '@renderer/components/NowPlayingPanel'
import QueuePanel from '@renderer/components/QueuePanel'

describe('Header', () => {
  it('marka adını gösterir', () => {
    render(<Header />)
    expect(screen.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeDefined()
  })

  it('tüm üst kontroller disabled durumda ve erişilebilir adlarla gelir', () => {
    render(<Header />)
    const labels = ['Dosya Aç', 'Klasör Aç', 'Tema', 'Yardım']
    for (const label of labels) {
      const button = screen.getByRole('button', { name: label })
      expect(button).toBeDefined()
      expect((button as HTMLButtonElement).disabled).toBe(true)
      expect(button.getAttribute('title')).toMatch(/henüz uygulanmadı/)
    }
  })
})

describe('NowPlayingPanel', () => {
  it('boş durum başlığını ve dürüst açıklamayı gösterir', () => {
    render(<NowPlayingPanel />)
    expect(screen.getByText('Çalan şarkı yok')).toBeDefined()
    expect(
      screen.getByText(/Dosya ve klasör ekleme ilerleyen aşamalarda kullanıma açılacak/)
    ).toBeDefined()
  })

  it('oynatma ve ses kontrolleri disabled durumdadır', () => {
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
})

describe('QueuePanel', () => {
  it('başlık, disabled arama alanı ve boş durum mesajı içerir', () => {
    render(<QueuePanel />)

    expect(screen.getByRole('heading', { level: 2, name: 'Çalma Kuyruğu' })).toBeDefined()

    const search = screen.getByLabelText('Kuyrukta ara')
    expect((search as HTMLInputElement).disabled).toBe(true)

    expect(screen.getByText('Henüz şarkı eklenmedi.')).toBeDefined()
  })
})

describe('Erişilebilirlik', () => {
  it('tüm dekoratif SVG ikonları aria-hidden taşır', () => {
    render(<Header />)
    render(<NowPlayingPanel />)

    const svgs = document.querySelectorAll('svg')
    expect(svgs.length).toBeGreaterThan(0)
    for (const svg of svgs) {
      expect(svg.getAttribute('aria-hidden')).toBe('true')
    }
  })
})
