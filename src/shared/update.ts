export const UPDATE_MODES = ['disabled', 'signed', 'unsigned'] as const
export type UpdateMode = (typeof UPDATE_MODES)[number]

export const UPDATE_STATUSES = ['disabled', 'idle', 'checking', 'downloading', 'downloaded', 'error'] as const
export type UpdateStatus = (typeof UPDATE_STATUSES)[number]

export interface UpdateStateDto {
  mode: UpdateMode
  currentVersion: string
  status: UpdateStatus
  version: string | null
  progress: number | null
  message: string | null
  promptOpen: boolean
}

export interface NekoUpdateApi {
  getState: () => Promise<UpdateStateDto>
  checkForUpdates: () => Promise<UpdateStateDto>
  installUpdate: () => Promise<UpdateStateDto>
  subscribe: (listener: (state: UpdateStateDto) => void) => () => void
}

export const NEKO_UPDATE_GET_STATE_CHANNEL = 'neko:update-get-state'
export const NEKO_UPDATE_CHECK_CHANNEL = 'neko:update-check'
export const NEKO_UPDATE_INSTALL_CHANNEL = 'neko:update-install'
export const NEKO_UPDATE_STATE_CHANNEL = 'neko:update-state'

export function createDisabledUpdateState(currentVersion = ''): UpdateStateDto {
  return {
    mode: 'disabled',
    currentVersion,
    status: 'disabled',
    version: null,
    progress: null,
    message: null,
    promptOpen: false
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isUpdateStateDto(value: unknown): value is UpdateStateDto {
  if (!isRecord(value)) {
    return false
  }
  const progress = value.progress
  return UPDATE_MODES.includes(value.mode as UpdateMode) &&
    UPDATE_STATUSES.includes(value.status as UpdateStatus) &&
    typeof value.currentVersion === 'string' &&
    (value.version === null || typeof value.version === 'string') &&
    (progress === null || (
      typeof progress === 'number' &&
      Number.isFinite(progress) &&
      progress >= 0 &&
      progress <= 100
    )) &&
    (value.message === null || typeof value.message === 'string') &&
    typeof value.promptOpen === 'boolean'
}
