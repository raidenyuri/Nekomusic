export const SETTINGS_STORAGE_KEY = 'nekomusic.settings.v1'

export const REPEAT_MODES = ['off', 'all', 'one'] as const
export type RepeatMode = (typeof REPEAT_MODES)[number]

export const REPEAT_LABELS: Record<RepeatMode, string> = {
  off: 'Kapalı',
  all: 'Tümü',
  one: 'Tek'
}

export function isRepeatMode(value: unknown): value is RepeatMode {
  return typeof value === 'string' && REPEAT_MODES.includes(value as RepeatMode)
}

export function nextRepeatMode(mode: RepeatMode): RepeatMode {
  if (mode === 'off') {
    return 'all'
  }
  return mode === 'all' ? 'one' : 'off'
}

export const THEME_IDS = ['dark', 'midnight', 'light', 'night', 'sakura', 'matcha', 'karamel'] as const
export type ThemeId = (typeof THEME_IDS)[number]

export const THEME_LABELS: Record<ThemeId, string> = {
  dark: 'Neko Koyu',
  midnight: 'Gece Mavisi',
  light: 'Açık',
  night: 'Gece',
  sakura: 'Sakura',
  matcha: 'Matcha',
  karamel: 'Karamel'
}

// Record tipi, yeni bir tema ID'si eklendiğinde renk şemasının da
// açıkça tanımlanmasını zorunlu kılar.
export const THEME_COLOR_SCHEMES: Record<ThemeId, 'light' | 'dark'> = {
  dark: 'dark',
  midnight: 'dark',
  light: 'light',
  night: 'dark',
  sakura: 'light',
  matcha: 'light',
  karamel: 'light'
}

export interface PlaybackSettings {
  volume: number
  muted: boolean
  theme: ThemeId
  shuffle: boolean
  repeat: RepeatMode
}

export const DEFAULT_PLAYBACK_SETTINGS: PlaybackSettings = {
  volume: 1,
  muted: false,
  theme: 'dark',
  shuffle: false,
  repeat: 'off'
}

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
  const shuffle = candidate.shuffle
  const repeat = candidate.repeat
  if (
    typeof candidate.volume !== 'number' ||
    !Number.isFinite(candidate.volume) ||
    candidate.volume < 0 ||
    candidate.volume > 1 ||
    typeof candidate.muted !== 'boolean' ||
    (theme !== undefined && !isThemeId(theme)) ||
    (shuffle !== undefined && typeof shuffle !== 'boolean') ||
    (repeat !== undefined && !isRepeatMode(repeat))
  ) {
    return null
  }
  return {
    volume: candidate.volume,
    muted: candidate.muted,
    // Mod alanlarından önceki v1 kayıtları mevcut davranışı korur.
    theme: theme ?? DEFAULT_PLAYBACK_SETTINGS.theme,
    shuffle: shuffle ?? DEFAULT_PLAYBACK_SETTINGS.shuffle,
    repeat: repeat ?? DEFAULT_PLAYBACK_SETTINGS.repeat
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
