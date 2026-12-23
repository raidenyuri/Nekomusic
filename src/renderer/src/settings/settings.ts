export const SETTINGS_STORAGE_KEY = 'nekomusic.settings.v1'

export const THEME_IDS = ['dark', 'midnight', 'light'] as const
export type ThemeId = (typeof THEME_IDS)[number]

export const THEME_LABELS: Record<ThemeId, string> = {
  dark: 'Neko Koyu',
  midnight: 'Gece Mavisi',
  light: 'Açık'
}

export interface PlaybackSettings {
  volume: number
  muted: boolean
  theme: ThemeId
}

export const DEFAULT_PLAYBACK_SETTINGS: PlaybackSettings = { volume: 1, muted: false, theme: 'dark' }

export interface ReadSettingsResult {
  settings: PlaybackSettings
  error: string | null
}

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && THEME_IDS.includes(value as ThemeId)
}

function parseSettings(value: unknown): PlaybackSettings | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null
  }
  const candidate = value as Record<string, unknown>
  const theme = candidate.theme
  if (
    typeof candidate.volume !== 'number' ||
    !Number.isFinite(candidate.volume) ||
    candidate.volume < 0 ||
    candidate.volume > 1 ||
    typeof candidate.muted !== 'boolean' ||
    (theme !== undefined && !isThemeId(theme))
  ) {
    return null
  }
  return {
    volume: candidate.volume,
    muted: candidate.muted,
    // v1'ün tema alanından önceki kayıtları Neko Koyu olarak okunur.
    theme: theme ?? DEFAULT_PLAYBACK_SETTINGS.theme
  }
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
      : { settings: { ...DEFAULT_PLAYBACK_SETTINGS }, error: 'Kayıtlı ayarlar okunamadı; varsayılanlar kullanıldı.' }
  } catch {
    return {
      settings: { ...DEFAULT_PLAYBACK_SETTINGS },
      error: 'Kayıtlı ayarlar okunamadı; varsayılanlar kullanıldı.'
    }
  }
}

export function writeSettings(
  settings: PlaybackSettings,
  storage?: Pick<Storage, 'setItem'>
): string | null {
  if (!parseSettings(settings)) {
    return 'Ayarlar geçersiz olduğu için kaydedilemedi.'
  }
  try {
    const target = storage ?? window.localStorage
    target.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
    return null
  } catch {
    return 'Ayarlar kalıcı olarak kaydedilemedi; değişiklikler yalnızca bu oturumda geçerli.'
  }
}
