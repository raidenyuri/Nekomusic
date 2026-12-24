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

export const DENSITY_IDS = ['comfortable', 'compact'] as const
export type DensityId = (typeof DENSITY_IDS)[number]

export const LAYOUT_IDS = ['fluid', 'centered'] as const
export type LayoutId = (typeof LAYOUT_IDS)[number]

export const MOTION_IDS = ['system', 'reduce'] as const
export type MotionId = (typeof MOTION_IDS)[number]

export interface PlaybackSettings {
  volume: number
  muted: boolean
  theme: ThemeId
  shuffle: boolean
  repeat: RepeatMode
  density: DensityId
  layout: LayoutId
  motion: MotionId
}

export type AppearanceSettings = Pick<PlaybackSettings, 'theme' | 'density' | 'layout' | 'motion'>
export type AppearanceSettingsPatch = Partial<AppearanceSettings>

export const DEFAULT_PLAYBACK_SETTINGS: PlaybackSettings = {
  volume: 1,
  muted: false,
  theme: 'dark',
  shuffle: false,
  repeat: 'off',
  density: 'comfortable',
  layout: 'fluid',
  motion: 'system'
}

export interface ReadSettingsResult {
  settings: PlaybackSettings
  error: string | null
}

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && THEME_IDS.includes(value as ThemeId)
}

export function isDensityId(value: unknown): value is DensityId {
  return typeof value === 'string' && DENSITY_IDS.includes(value as DensityId)
}

export function isLayoutId(value: unknown): value is LayoutId {
  return typeof value === 'string' && LAYOUT_IDS.includes(value as LayoutId)
}

export function isMotionId(value: unknown): value is MotionId {
  return typeof value === 'string' && MOTION_IDS.includes(value as MotionId)
}

function parseSettings(value: unknown): PlaybackSettings | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null
  }
  const candidate = value as Record<string, unknown>
  const theme = candidate.theme
  const shuffle = candidate.shuffle
  const repeat = candidate.repeat
  const density = candidate.density
  const layout = candidate.layout
  const motion = candidate.motion
  if (
    typeof candidate.volume !== 'number' ||
    !Number.isFinite(candidate.volume) ||
    candidate.volume < 0 ||
    candidate.volume > 1 ||
    typeof candidate.muted !== 'boolean' ||
    (theme !== undefined && !isThemeId(theme)) ||
    (shuffle !== undefined && typeof shuffle !== 'boolean') ||
    (repeat !== undefined && !isRepeatMode(repeat)) ||
    (density !== undefined && !isDensityId(density)) ||
    (layout !== undefined && !isLayoutId(layout)) ||
    (motion !== undefined && !isMotionId(motion))
  ) {
    return null
  }
  return {
    volume: candidate.volume,
    muted: candidate.muted,
    // Görünüm ve mod alanlarından önceki v1 kayıtları mevcut davranışı korur.
    theme: theme ?? DEFAULT_PLAYBACK_SETTINGS.theme,
    shuffle: shuffle ?? DEFAULT_PLAYBACK_SETTINGS.shuffle,
    repeat: repeat ?? DEFAULT_PLAYBACK_SETTINGS.repeat,
    density: density ?? DEFAULT_PLAYBACK_SETTINGS.density,
    layout: layout ?? DEFAULT_PLAYBACK_SETTINGS.layout,
    motion: motion ?? DEFAULT_PLAYBACK_SETTINGS.motion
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
