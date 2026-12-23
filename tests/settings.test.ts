import { describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_PLAYBACK_SETTINGS,
  SETTINGS_STORAGE_KEY,
  readSettings,
  writeSettings
} from '../src/renderer/src/settings/settings'

describe('playback settings storage', () => {
  it('varsayılanı ve geçerli volume/muted turunu korur', () => {
    const values = new Map<string, string>()
    const storage = {
      getItem: (key: string): string | null => values.get(key) ?? null,
      setItem: (key: string, value: string): void => {
        values.set(key, value)
      }
    }
    expect(readSettings(storage)).toEqual({ settings: DEFAULT_PLAYBACK_SETTINGS, error: null })
    expect(writeSettings({ volume: 0.37, muted: true }, storage)).toBeNull()
    expect(values.has(SETTINGS_STORAGE_KEY)).toBe(true)
    expect(readSettings(storage)).toEqual({ settings: { volume: 0.37, muted: true }, error: null })
  })

  it('bozuk JSON ve sınır dışı değerlerde varsayılana döner ve uyarır', () => {
    const malformed = { getItem: () => '{bozuk' }
    expect(readSettings(malformed).settings).toEqual(DEFAULT_PLAYBACK_SETTINGS)
    expect(readSettings(malformed).error).toContain('varsayılanlar')

    const invalid = { getItem: () => JSON.stringify({ volume: 4, muted: 'evet' }) }
    expect(readSettings(invalid).settings).toEqual(DEFAULT_PLAYBACK_SETTINGS)
    expect(readSettings(invalid).error).toContain('okunamadı')
  })

  it('yazma hatası ve geçersiz ayar Türkçe uyarı üretir, fırlatmaz', () => {
    const storage = {
      setItem: vi.fn(() => {
        throw new Error('quota')
      })
    }
    expect(writeSettings({ volume: 0.5, muted: false }, storage)).toContain('yalnızca bu oturumda')
    expect(writeSettings({ volume: Number.NaN, muted: false }, storage)).toContain('geçersiz')
  })
})
