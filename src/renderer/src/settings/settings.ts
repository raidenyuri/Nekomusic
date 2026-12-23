export const SETTINGS_STORAGE_KEY = 'nekomusic.settings.v1'

export interface PlaybackSettings {
  volume: number
  muted: boolean
}

export const DEFAULT_PLAYBACK_SETTINGS: PlaybackSettings = { volume: 1, muted: false }

export interface ReadSettingsResult {
  settings: PlaybackSettings
  error: string | null
}

function parseSettings(value: unknown): PlaybackSettings | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null
  }
  const candidate = value as Record<string, unknown>
  if (
    typeof candidate.volume !== 'number' ||
    !Number.isFinite(candidate.volume) ||
    candidate.volume < 0 ||
    candidate.volume > 1 ||
    typeof candidate.muted !== 'boolean'
  ) {
    return null
  }
  return { volume: candidate.volume, muted: candidate.muted }
}

export function readSettings(storage?: Pick<Storage, 'getItem'>): ReadSettingsResult {
  try {
    const target = storage ?? window.localStorage
    const raw = target.getItem(SETTINGS_STORAGE_KEY)
    if (raw === null) {
      return { settings: { ...DEFAULT_PLAYBACK_SETTINGS }, error: null }
    }
    const settings = parseSettings(JSON.parse(raw) as unknown)
    return settings
      ? { settings, error: null }
      : { settings: { ...DEFAULT_PLAYBACK_SETTINGS }, error: 'Kayıtlı ses ayarları okunamadı; varsayılanlar kullanıldı.' }
  } catch {
    return {
      settings: { ...DEFAULT_PLAYBACK_SETTINGS },
      error: 'Kayıtlı ses ayarları okunamadı; varsayılanlar kullanıldı.'
    }
  }
}

export function writeSettings(
  settings: PlaybackSettings,
  storage?: Pick<Storage, 'setItem'>
): string | null {
  if (!parseSettings(settings)) {
    return 'Ses ayarları geçersiz olduğu için kaydedilemedi.'
  }
  try {
    const target = storage ?? window.localStorage
    target.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
    return null
  } catch {
    return 'Ses ayarları kalıcı olarak kaydedilemedi; değişiklikler yalnızca bu oturumda geçerli.'
  }
}
