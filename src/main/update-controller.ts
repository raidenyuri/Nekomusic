import type { UpdateInfo } from 'electron-updater'
import {
  createDisabledUpdateState,
  type UpdateMode,
  type UpdateStateDto
} from '../shared/update'

export const UPDATE_INITIAL_DELAY_MS = 10_000
export const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000

export type UpdateConfigMode = UpdateMode

export interface UpdateDownloadProgress {
  percent: number
  transferred: number
  total: number
  bytesPerSecond: number
}

export interface UpdatePromptContent {
  type: 'info' | 'warning'
  title: string
  message: string
  detail: string
  defaultId: 0 | 1
}

export interface UpdateControllerUpdater {
  autoDownload: boolean
  autoInstallOnAppQuit: boolean
  autoRunAppAfterInstall: boolean
  allowPrerelease: boolean
  allowDowngrade: boolean
  disableDifferentialDownload: boolean
  disableWebInstaller: boolean
  checkForUpdates(): Promise<unknown>
  quitAndInstall(): void
  on(event: 'update-available', listener: (info: UpdateInfo) => void): unknown
  on(event: 'update-not-available', listener: (info: UpdateInfo) => void): unknown
  on(event: 'update-downloaded', listener: (info: UpdateInfo) => void): unknown
  on(event: 'download-progress', listener: (progress: UpdateDownloadProgress) => void): unknown
  on(event: 'error', listener: (error: Error) => void): unknown
  removeListener(event: 'update-available', listener: (info: UpdateInfo) => void): unknown
  removeListener(event: 'update-not-available', listener: (info: UpdateInfo) => void): unknown
  removeListener(event: 'update-downloaded', listener: (info: UpdateInfo) => void): unknown
  removeListener(event: 'download-progress', listener: (progress: UpdateDownloadProgress) => void): unknown
  removeListener(event: 'error', listener: (error: Error) => void): unknown
}

export interface UpdateLogger {
  info(message: string): void
  warn(message: string): void
  error(message: string): void
}

export interface UpdateControllerOptions {
  updater: UpdateControllerUpdater
  enabled: boolean
  promptForInstall: (version: string) => Promise<boolean>
  logger?: UpdateLogger
  initialDelayMs?: number
  checkIntervalMs?: number
  mode?: UpdateConfigMode
  currentVersion?: string
  onStateChange?: (state: UpdateStateDto) => void
}

export interface UpdateControllerHandle {
  stop: () => void
  checkForUpdates: () => Promise<void>
  requestInstall: () => boolean
  getState: () => UpdateStateDto
}

export function isInstalledNsisApp(
  platform: NodeJS.Platform,
  isPackaged: boolean,
  env: Record<string, string | undefined>
): boolean {
  const isPortable = Object.keys(env).some((key) => key.toUpperCase().startsWith('PORTABLE_EXECUTABLE_'))
  return platform === 'win32' && isPackaged && !isPortable
}

export function hasSecureUpdateConfig(content: string): boolean {
  const rawLines = content.replace(/^\uFEFF/, '').split(/\r?\n/)
  const lines = rawLines.map((line) => line.trim())
  const verificationLines = rawLines.filter((line) => line.startsWith('verifyUpdateCodeSignature:'))
  const verificationValues = verificationLines.map((line) => line.slice('verifyUpdateCodeSignature:'.length).trim())
  if (verificationValues.some((value) => value !== 'true' && value !== 'false') || verificationValues.includes('false')) {
    return false
  }

  // electron-builder 26.18.1, true değerini app-update.yml içine yazmaz.
  // Bu sürümde Authenticode doğrulamasını aktive eden değer publisherName'dir;
  // publisherName yoksa electron-updater 6.8.12 doğrulamayı atlar.
  // Girintili/nested anahtarlar top-level config olarak kabul edilmez.
  const publisherIndexes = rawLines
    .map((line, index) => line.startsWith('publisherName:') ? index : -1)
    .filter((index) => index >= 0)
  if (publisherIndexes.length !== 1) {
    return false
  }

  const publisherIndex = publisherIndexes[0] ?? -1
  const inlinePublisher = (lines[publisherIndex] ?? '').slice('publisherName:'.length).trim()
  if (isPresentPublisher(inlinePublisher)) {
    return true
  }
  if (inlinePublisher) {
    return false
  }

  for (const line of lines.slice(publisherIndex + 1)) {
    if (!line || line.startsWith('#')) {
      continue
    }
    return line.startsWith('- ') && isPresentPublisher(line.slice(2))
  }
  return false
}

export function getUpdateConfigMode(content: string): UpdateConfigMode {
  if (hasSecureUpdateConfig(content)) {
    return 'signed'
  }

  const rawLines = content.replace(/^\uFEFF/, '').split(/\r?\n/)
  const verificationValues = rawLines
    .filter((line) => line.startsWith('verifyUpdateCodeSignature:'))
    .map((line) => line.slice('verifyUpdateCodeSignature:'.length).trim())
  const hasPublisher = rawLines.some((line) => line.startsWith('publisherName:'))
  if (hasPublisher || verificationValues.length !== 1 || verificationValues[0] !== 'false') {
    return 'disabled'
  }

  const expectedValues = { provider: 'github', owner: 'raidenyuri', repo: 'Nekomusic' }
  const hasExpectedProvider = Object.entries(expectedValues).every(([key, expected]) => {
    const prefix = `${key}:`
    const values = rawLines
      .filter((line) => line.startsWith(prefix))
      .map((line) => line.slice(prefix.length).trim())
    return values.length === 1 && values[0] === expected
  })
  return hasExpectedProvider ? 'unsigned' : 'disabled'
}

export function getUpdatePromptContent(mode: UpdateConfigMode, version: string): UpdatePromptContent {
  if (mode === 'disabled') {
    throw new Error('Kapalı updater için kurulum diyaloğu oluşturulamaz.')
  }
  if (mode === 'unsigned') {
    return {
      type: 'warning',
      title: 'İmzasız NekoMusic güncellemesi hazır',
      message: `NekoMusic ${version} indirildi (imzasız)`,
      detail: 'Authenticode imzası bulunmadığı için yayıncı doğrulaması yapılamaz. Devam etmek imzasız dosyayı kurma riskini kabul etmektir. NekoMusic kapanacak ve güncelleme yüklenecek.',
      defaultId: 1
    }
  }
  return {
    type: 'info',
    title: 'NekoMusic güncellemesi hazır',
    message: `NekoMusic ${version} indirildi`,
    detail: 'Kurulum için NekoMusic kapanacak ve güncelleme yüklenecek. Şimdi kurmak ister misiniz?',
    defaultId: 0
  }
}

function isPresentPublisher(value: string): boolean {
  const normalized = value.replace(/\s+#.*$/, '').trim()
  return normalized.length > 0 && !normalized.startsWith('#') && !['null', 'Null', 'NULL', '~', '[]', '[ ]', '""', "''"].includes(normalized)
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function createUpdateController(options: UpdateControllerOptions): UpdateControllerHandle {
  const { updater, enabled, promptForInstall } = options
  const logger = options.logger ?? console
  const mode = enabled ? options.mode ?? 'signed' : 'disabled'
  const active = enabled && mode !== 'disabled'
  let stopped = false
  let state: UpdateStateDto = active
    ? {
        mode,
        currentVersion: options.currentVersion ?? '',
        status: 'idle',
        version: null,
        progress: null,
        message: null,
        promptOpen: false
      }
    : createDisabledUpdateState(options.currentVersion ?? '')

  const getState = (): UpdateStateDto => ({ ...state })
  const patchState = (patch: Partial<UpdateStateDto>): void => {
    if (stopped) {
      return
    }
    state = { ...state, ...patch }
    options.onStateChange?.(getState())
  }

  if (!active) {
    return {
      stop: () => {
        stopped = true
      },
      checkForUpdates: async () => undefined,
      requestInstall: () => false,
      getState
    }
  }

  const initialDelayMs = options.initialDelayMs ?? UPDATE_INITIAL_DELAY_MS
  const checkIntervalMs = options.checkIntervalMs ?? UPDATE_CHECK_INTERVAL_MS

  updater.autoDownload = true
  updater.autoInstallOnAppQuit = false
  updater.autoRunAppAfterInstall = true
  updater.allowPrerelease = false
  updater.allowDowngrade = false
  updater.disableDifferentialDownload = true
  updater.disableWebInstaller = true

  let checking = false
  let downloading = false
  let promptRunning = false
  let pendingVersion: string | null = null
  let updateEventSeen = false

  const promptForPendingUpdate = async (): Promise<void> => {
    if (stopped || promptRunning || pendingVersion === null) {
      return
    }

    const version = pendingVersion
    let install = false
    let promptFailed = false
    promptRunning = true
    patchState({
      promptOpen: true,
      message: `NekoMusic ${version} indirildi. Kurulum onayını pencereden seç.`
    })
    try {
      install = await promptForInstall(version)
      if (!stopped && install && pendingVersion === version) {
        updater.quitAndInstall()
        pendingVersion = null
      }
    } catch (error) {
      promptFailed = true
      logger.error(`Güncelleme kurulumu başlatılamadı: ${messageOf(error)}`)
      patchState({
        status: 'downloaded',
        message: `Güncelleme kurulumu başlatılamadı: ${messageOf(error)}`
      })
    } finally {
      promptRunning = false
      if (!stopped) {
        if (pendingVersion === null) {
          patchState({ status: 'idle', version: null, progress: null, message: null, promptOpen: false })
        } else {
          const delayedMessage = !promptFailed && pendingVersion === version && !install && state.status === 'downloaded'
            ? 'Kurulum ertelendi. Hazır olduğunda kurulum onayını yeniden açabilirsin.'
            : state.message
          patchState({ promptOpen: false, message: delayedMessage })
        }
        if (pendingVersion !== null && pendingVersion !== version) {
          void promptForPendingUpdate()
        }
      }
    }
  }

  const checkForUpdates = async (): Promise<void> => {
    if (stopped || checking || downloading || pendingVersion !== null) {
      return
    }
    checking = true
    updateEventSeen = false
    patchState({
      status: 'checking',
      version: null,
      progress: null,
      message: 'Güncellemeler kontrol ediliyor…',
      promptOpen: false
    })
    try {
      const result = await updater.checkForUpdates()
      const updateResult = typeof result === 'object' && result !== null
        ? result as { isUpdateAvailable?: unknown; updateInfo?: { version?: unknown } }
        : null
      const noUpdate = result === null || result === undefined || updateResult?.isUpdateAvailable === false
      if (!updateEventSeen && state.status === 'checking') {
        if (noUpdate) {
          patchState({ status: 'idle', message: 'NekoMusic güncel. Yeni sürüm bulunamadı.' })
        } else if (updateResult !== null && updateResult.isUpdateAvailable === true) {
          // Event tabanlı updater'lar normal yolu izler. Bu fallback, sonucu
          // dönen ama event yayınlamayan bir implementasyonda checking'de kalmayı önler.
          const updateVersion = updateResult.updateInfo?.version
          const version = typeof updateVersion === 'string' ? updateVersion : null
          downloading = true
          patchState({
            status: 'downloading',
            version,
            progress: 0,
            message: version ? `NekoMusic ${version} indiriliyor…` : 'Güncelleme indiriliyor…'
          })
        }
      }
    } catch (error) {
      downloading = false
      logger.warn(`Güncelleme kontrolü başarısız: ${messageOf(error)}`)
      if (pendingVersion === null) {
        patchState({
          status: 'error',
          progress: null,
          message: `Güncelleme kontrolü başarısız: ${messageOf(error)}`
        })
      }
    } finally {
      checking = false
    }
  }

  const runScheduled = (): void => {
    if (pendingVersion !== null) {
      void promptForPendingUpdate()
      return
    }
    void checkForUpdates()
  }

  const onUpdateAvailable = (info: UpdateInfo): void => {
    if (stopped || pendingVersion !== null) {
      return
    }
    updateEventSeen = true
    downloading = true
    patchState({
      status: 'downloading',
      version: info.version,
      progress: 0,
      message: `NekoMusic ${info.version} indiriliyor…`
    })
  }

  const onUpdateNotAvailable = (): void => {
    if (stopped) {
      return
    }
    updateEventSeen = true
    if (pendingVersion === null) {
      downloading = false
      patchState({
        status: 'idle',
        version: null,
        progress: null,
        message: 'NekoMusic güncel. Yeni sürüm bulunamadı.'
      })
    }
  }

  const onDownloadProgress = (progress: UpdateDownloadProgress): void => {
    if (stopped || pendingVersion !== null) {
      return
    }
    updateEventSeen = true
    downloading = true
    const percent = Number.isFinite(progress.percent)
      ? Math.min(100, Math.max(0, progress.percent))
      : 0
    patchState({
      status: 'downloading',
      progress: percent,
      message: state.version
        ? `NekoMusic ${state.version} indiriliyor…`
        : 'Güncelleme indiriliyor…'
    })
  }

  const onUpdateDownloaded = (info: UpdateInfo): void => {
    if (stopped) {
      return
    }
    updateEventSeen = true
    downloading = false
    pendingVersion = info.version
    patchState({
      status: 'downloaded',
      version: info.version,
      progress: 100,
      message: `NekoMusic ${info.version} indirildi. Kurulum onayı bekleniyor.`
    })
    logger.info(`NekoMusic ${info.version} indirildi; kurulum onayı beklenecek.`)
    void promptForPendingUpdate()
  }

  const onError = (error: Error): void => {
    if (stopped) {
      return
    }
    downloading = false
    logger.warn(`Güncelleme hatası: ${messageOf(error)}`)
    if (pendingVersion === null) {
      patchState({
        status: 'error',
        progress: null,
        message: `Güncelleme hatası: ${messageOf(error)}`
      })
    }
  }

  const requestInstall = (): boolean => {
    if (stopped || pendingVersion === null || promptRunning) {
      return false
    }
    void promptForPendingUpdate()
    return true
  }

  updater.on('update-available', onUpdateAvailable)
  updater.on('update-not-available', onUpdateNotAvailable)
  updater.on('download-progress', onDownloadProgress)
  updater.on('update-downloaded', onUpdateDownloaded)
  updater.on('error', onError)

  const initialTimer = setTimeout(runScheduled, initialDelayMs)
  const intervalTimer = setInterval(runScheduled, checkIntervalMs)

  const stop = (): void => {
    if (stopped) {
      return
    }
    stopped = true
    checking = false
    downloading = false
    promptRunning = false
    pendingVersion = null
    clearTimeout(initialTimer)
    clearInterval(intervalTimer)
    updater.removeListener('update-available', onUpdateAvailable)
    updater.removeListener('update-not-available', onUpdateNotAvailable)
    updater.removeListener('download-progress', onDownloadProgress)
    updater.removeListener('update-downloaded', onUpdateDownloaded)
    updater.removeListener('error', onError)
  }

  return { stop, checkForUpdates, requestInstall, getState }
}

export function startUpdateController(options: UpdateControllerOptions): () => void {
  return createUpdateController(options).stop
}
