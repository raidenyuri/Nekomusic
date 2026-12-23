import { cleanup } from "@testing-library/react"; import { afterEach } from "vitest";
afterEach(cleanup);
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '@renderer/App'

describe('App smoke test', () => {
  it('üst başlık çubuğunu ve her iki paneli render eder', () => {
    render(<App />)

    expect(screen.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeDefined()
    expect(screen.getByRole('heading', { level: 2, name: 'Şimdi Çalınan' })).toBeDefined()
    expect(screen.getByRole('heading', { level: 2, name: 'Çalma Kuyruğu' })).toBeDefined()
  })
})
