import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '@renderer/App'

describe('App smoke test', () => {
  it('NekoMusic başlığını ve Stage 1 mesajını gösterir', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeDefined()
    expect(screen.getByText('Stage 1: Proje iskeleti hazır')).toBeDefined()
  })
})
