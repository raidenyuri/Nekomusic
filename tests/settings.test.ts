import { describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_PLAYBACK_SETTINGS,
  SETTINGS_STORAGE_KEY,
  THEME_IDS,
  readSettings,
  writeSettings,
  type PlaybackSettings
} from '../src/renderer/src/settings/settings'

function memoryStorage(initial?: string): {
  storage: Pick<Storage, 'getItem' | 'setItem'>
  values: Map<string, string>
} {
  const values = new Map<string, string>()
  if (initial !== undefined) {
    values.set(SETTINGS_STORAGE_KEY, initial)
  }
  return {
    values,
    storage: {
      getItem: (key: string): string | null => values.get(key) ?? null,
      setItem: (key: string, value: string): void => {
        values.set(key, value)
      }
    }
  }
}

describe('playback settings storage', () => {
  it('varsayılanı ve geçerli volume/muted/theme turunu korur', () => {
    const { storage, values } = memoryStorage()
    const settings: PlaybackSettings = { volume: 0.37, muted: true, theme: 'midnight' }
    expect(readSettings(storage)).toEqual({ settings: DEFAULT_PLAYBACK_SETTINGS, error: null })
    expect(writeSettings(settings, storage)).toBeNull()
    expect(values.has(SETTINGS_STORAGE_KEY)).toBe(true)
    expect(readSettings(storage)).toEqual({ settings, error: null })
  })

  it('tema alanından önceki v1 kaydını Neko Koyu olarak geriye dönük okur', () => {
    const { storage } = memoryStorage(JSON.stringify({ volume: 0.42, muted: true }))
    expect(readSettings(storage)).toEqual({
      settings: { volume: 0.42, muted: true, theme: 'dark' },
      error: null
    })
  })

  it.each(THEME_IDS)('%s temasını geçerli kabul eder', (theme) => {
    const { storage } = memoryStorage(JSON.stringify({ volume: 1, muted: false, theme }))
    expect(readSettings(storage)).toEqual({
      settings: { volume: 1, muted: false, theme },
      error: null
    })
  })

  it('bozuk JSON, sınır dışı değerler ve bilinmeyen temada varsayılana döner ve uyarır', () => {
    const malformed = { getItem: () => '{bozuk' }
    expect(readSettings(malformed).settings).toEqual(DEFAULT_PLAYBACK_SETTINGS)
    expect(readSettings(malformed).error).toContain('varsayılanlar')

    for (const value of [
      { volume: 4, muted: 'evet' },
      { volume: 0.5, muted: false, theme: 'neon' }
    ]) {
      const invalid = { getItem: () => JSON.stringify(value) }
      expect(readSettings(invalid).settings).toEqual(DEFAULT_PLAYBACK_SETTINGS)
      expect(readSettings(invalid).error).toContain('okunamadı')
    }
  })

  it('yazma hatası ve geçersiz ayar Türkçe uyarı üretir, fırlatmaz', () => {
    const storage = {
      setItem: vi.fn(() => {
        throw new Error('quota')
      })
    }
    expect(writeSettings({ volume: 0.5, muted: false, theme: 'light' }, storage)).toContain('yalnızca bu oturumda')
    expect(writeSettings({ volume: Number.NaN, muted: false, theme: 'dark' }, storage)).toContain('geçersiz')
    expect(writeSettings({ volume: 0.5, muted: false, theme: 'neon' as never }, storage)).toContain('geçersiz')
  })
})
