import { describe, expect, it, vi } from 'vitest'
import {
  ACCENT_IDS,
  DEFAULT_PLAYBACK_SETTINGS,
  SETTINGS_STORAGE_KEY,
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
  it('varsayılanı ve tüm geçerli ayarların turunu korur, eski theme alanını yazmaz', () => {
    const { storage, values } = memoryStorage()
    const settings: PlaybackSettings = {
      volume: 0.37,
      muted: true,
      accent: 'blue',
      shuffle: true,
      repeat: 'one',
      density: 'compact',
      layout: 'centered',
      motion: 'reduce'
    }
    expect(readSettings(storage)).toEqual({ settings: DEFAULT_PLAYBACK_SETTINGS, error: null })
    expect(writeSettings(settings, storage)).toBeNull()
    expect(values.has(SETTINGS_STORAGE_KEY)).toBe(true)
    const stored = JSON.parse(values.get(SETTINGS_STORAGE_KEY) ?? '{}') as Record<string, unknown>
    expect(stored).toEqual(settings)
    expect(stored).not.toHaveProperty('theme')
    expect(readSettings(storage)).toEqual({ settings, error: null })
  })

  it('accent ve diğer yeni alanlardan önceki v1 kaydını geriye dönük okur', () => {
    const { storage } = memoryStorage(JSON.stringify({ volume: 0.42, muted: true }))
    expect(readSettings(storage)).toEqual({
      settings: { ...DEFAULT_PLAYBACK_SETTINGS, volume: 0.42, muted: true },
      error: null
    })
  })

  it('yalnızca yeni görünüm alanları eksik olan kaydı mevcut görünümle tamamlar', () => {
    const { storage } = memoryStorage(JSON.stringify({
      volume: 0.42,
      muted: true,
      accent: 'pink',
      shuffle: true,
      repeat: 'all'
    }))
    expect(readSettings(storage)).toEqual({
      settings: {
        volume: 0.42,
        muted: true,
        accent: 'pink',
        shuffle: true,
        repeat: 'all',
        density: 'comfortable',
        layout: 'fluid',
        motion: 'system'
      },
      error: null
    })
  })

  it.each([
    ['dark', 'purple'],
    ['midnight', 'blue'],
    ['light', 'purple'],
    ['night', 'purple'],
    ['sakura', 'pink'],
    ['matcha', 'green'],
    ['karamel', 'red']
  ] as const)('eski %s temasını %s accent seçeneğine eşler', (theme, accent) => {
    const { storage } = memoryStorage(JSON.stringify({ volume: 1, muted: false, theme }))
    expect(readSettings(storage)).toEqual({
      settings: { ...DEFAULT_PLAYBACK_SETTINGS, accent },
      error: null
    })
  })

  it.each(ACCENT_IDS)('%s accent değerini geçerli kabul eder', (accent) => {
    const { storage } = memoryStorage(JSON.stringify({ volume: 1, muted: false, accent }))
    expect(readSettings(storage)).toEqual({
      settings: { ...DEFAULT_PLAYBACK_SETTINGS, accent },
      error: null
    })
  })

  it('geçerli accent varken eski theme alanını yok sayar', () => {
    const { storage } = memoryStorage(JSON.stringify({
      volume: 0.5,
      muted: false,
      accent: 'green',
      theme: 'artık-gecersiz'
    }))
    expect(readSettings(storage)).toEqual({
      settings: { ...DEFAULT_PLAYBACK_SETTINGS, volume: 0.5, accent: 'green' },
      error: null
    })
  })

  it('repeat döngüsü off, all, one sırasını izler', () => {
    expect(nextRepeatMode('off')).toBe('all')
    expect(nextRepeatMode('all')).toBe('one')
    expect(nextRepeatMode('one')).toBe('off')
  })

  it('bozuk JSON, sınır dışı değerler ve bilinmeyen accent/mod/görünümlerde varsayılana döner ve uyarır', () => {
    const malformed = { getItem: () => '{bozuk' }
    expect(readSettings(malformed).settings).toEqual(DEFAULT_PLAYBACK_SETTINGS)
    expect(readSettings(malformed).error).toContain('varsayılanlar')

    for (const value of [
      { volume: 4, muted: 'evet' },
      { volume: 0.5, muted: false, accent: 'neon' },
      { volume: 0.5, muted: false, theme: 'neon' },
      { volume: 0.5, muted: false, shuffle: 'evet' },
      { volume: 0.5, muted: false, repeat: 'bazen' },
      { volume: 0.5, muted: false, density: 'sıkı' },
      { volume: 0.5, muted: false, layout: 'geniş' },
      { volume: 0.5, muted: false, motion: 'her-zaman' }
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
      accent: 'red',
      shuffle: false,
      repeat: 'off',
      density: 'comfortable',
      layout: 'fluid',
      motion: 'system'
    }
    expect(writeSettings(valid, storage)).toContain('yalnızca bu oturumda')
    expect(writeSettings({ ...valid, volume: Number.NaN }, storage)).toContain('geçersiz')
    expect(writeSettings({ ...valid, accent: 'neon' as never }, storage)).toContain('geçersiz')
    expect(writeSettings({ ...valid, repeat: 'bazen' as never }, storage)).toContain('geçersiz')
    expect(writeSettings({ ...valid, density: 'sıkı' as never }, storage)).toContain('geçersiz')
    expect(writeSettings({ ...valid, layout: 'geniş' as never }, storage)).toContain('geçersiz')
    expect(writeSettings({ ...valid, motion: 'her-zaman' as never }, storage)).toContain('geçersiz')
  })
})
