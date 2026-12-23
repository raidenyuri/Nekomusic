import { describe, expect, it } from 'vitest'
import { createHtmlAudioAdapter } from '@renderer/playback/html-audio-adapter'

describe('createHtmlAudioAdapter sözleşmesi', () => {
  it('setSource src değerini elemente atar ve load çağrısı hata vermez', () => {
    const adapter = createHtmlAudioAdapter()

    adapter.setSource('https://example.com/a.mp3')
    expect(adapter.element?.getAttribute('src')).toBe('https://example.com/a.mp3')

    expect(() => adapter.load()).not.toThrow()
    expect(() => adapter.pause()).not.toThrow()
  })

  it('reset media kaynağını bırakır: src kaldırılır ve load çağrılır', () => {
    const adapter = createHtmlAudioAdapter()

    adapter.setSource('https://example.com/a.mp3')
    expect(adapter.element?.getAttribute('src')).toBe('https://example.com/a.mp3')

    expect(() => adapter.reset()).not.toThrow()
    expect(adapter.element?.getAttribute('src')).toBeNull()
    expect(() => adapter.load()).not.toThrow()
  })

  it('volume ve muted değerleri elemente yazılır ve okunur', () => {
    const adapter = createHtmlAudioAdapter()

    adapter.volume = 0.5
    expect(adapter.volume).toBe(0.5)
    expect(adapter.element?.volume).toBe(0.5)

    adapter.muted = true
    expect(adapter.muted).toBe(true)
    expect(adapter.element?.muted).toBe(true)
  })
})
