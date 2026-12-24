import { describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_PLAYBACK_SETTINGS,
  SETTINGS_STORAGE_KEY,
  THEME_IDS,
  nextRepeatMode,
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
  it('varsayılanı ve geçerli volume/muted/theme/shuffle/repeat turunu korur', () => {
    const { storage, values } = memoryStorage()
    const settings: PlaybackSettings = {
      volume: 0.37,
      muted: true,
      theme: 'midnight',
      shuffle: true,
      repeat: 'one'
    }
    expect(readSettings(storage)).toEqual({ settings: DEFAULT_PLAYBACK_SETTINGS, error: null })
    expect(writeSettings(settings, storage)).toBeNull()
    expect(values.has(SETTINGS_STORAGE_KEY)).toBe(true)
    expect(readSettings(storage)).toEqual({ settings, error: null })
  })

  it('tema ve mod alanlarından önceki v1 kaydını geriye dönük okur', () => {
    const { storage } = memoryStorage(JSON.stringify({ volume: 0.42, muted: true }))
    expect(readSettings(storage)).toEqual({
      settings: { volume: 0.42, muted: true, theme: 'dark', shuffle: false, repeat: 'off' },
      error: null
    })
  })

  it.each(THEME_IDS)('%s temasını geçerli kabul eder ve eski mod varsayılanlarını korur', (theme) => {
    const { storage } = memoryStorage(JSON.stringify({ volume: 1, muted: false, theme }))
    expect(readSettings(storage)).toEqual({
      settings: { volume: 1, muted: false, theme, shuffle: false, repeat: 'off' },
      error: null
    })
  })

  it('repeat döngüsü off, all, one sırasını izler', () => {
    expect(nextRepeatMode('off')).toBe('all')
    expect(nextRepeatMode('all')).toBe('one')
    expect(nextRepeatMode('one')).toBe('off')
  })

  it('bozuk JSON, sınır dışı değerler ve bilinmeyen tema/modlarda varsayılana döner ve uyarır', () => {
    const malformed = { getItem: () => '{bozuk' }
    expect(readSettings(malformed).settings).toEqual(DEFAULT_PLAYBACK_SETTINGS)
    expect(readSettings(malformed).error).toContain('varsayılanlar')

    for (const value of [
      { volume: 4, muted: 'evet' },
      { volume: 0.5, muted: false, theme: 'neon' },
      { volume: 0.5, muted: false, shuffle: 'evet' },
      { volume: 0.5, muted: false, repeat: 'bazen' }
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
    const valid: PlaybackSettings = {
      volume: 0.5,
      muted: false,
      theme: 'light',
      shuffle: false,
      repeat: 'off'
    }
    expect(writeSettings(valid, storage)).toContain('yalnızca bu oturumda')
    expect(writeSettings({ ...valid, volume: Number.NaN }, storage)).toContain('geçersiz')
    expect(writeSettings({ ...valid, theme: 'neon' as never }, storage)).toContain('geçersiz')
    expect(writeSettings({ ...valid, repeat: 'bazen' as never }, storage)).toContain('geçersiz')
  })
})
