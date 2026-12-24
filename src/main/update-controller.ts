import type { UpdateInfo } from 'electron-updater'

export const UPDATE_INITIAL_DELAY_MS = 10_000
export const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000

export interface UpdateControllerUpdater {
  autoDownload: boolean
  autoInstallOnAppQuit: boolean
  autoRunAppAfterInstall: boolean
  allowPrerelease: boolean
  allowDowngrade: boolean
  disableDifferentialDownload: boolean
  checkForUpdates(): Promise<unknown>
  quitAndInstall(): void
  on(event: 'update-downloaded', listener: (info: UpdateInfo) => void): unknown
  on(event: 'error', listener: (error: Error) => void): unknown
  removeListener(event: 'update-downloaded', listener: (info: UpdateInfo) => void): unknown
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
  const lines = content.split(/\r?\n/).map((line) => line.trim())
  if (
    lines.some((line) => line === 'verifyUpdateCodeSignature: false') ||
    !lines.some((line) => line === 'verifyUpdateCodeSignature: true')
  ) {
    return false
  }

  const publisherIndex = lines.findIndex((line) => line.startsWith('publisherName:'))
  if (publisherIndex < 0) {
    return false
  }

  const inlinePublisher = (lines[publisherIndex] ?? '').slice('publisherName:'.length).trim()
  if (inlinePublisher && !['null', '[]', '~'].includes(inlinePublisher)) {
    return true
  }

  for (const line of lines.slice(publisherIndex + 1)) {
    if (!line || line.startsWith('#')) {
      continue
    }
    return line.startsWith('- ') && line.slice(2).trim().length > 0
  }
  return false
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function startUpdateController(options: UpdateControllerOptions): () => void {
  const { updater, enabled, promptForInstall } = options
  if (!enabled) {
    return () => undefined
  }

  const logger = options.logger ?? console
  const initialDelayMs = options.initialDelayMs ?? UPDATE_INITIAL_DELAY_MS
  const checkIntervalMs = options.checkIntervalMs ?? UPDATE_CHECK_INTERVAL_MS

  updater.autoDownload = true
  updater.autoInstallOnAppQuit = false
  updater.autoRunAppAfterInstall = true
  updater.allowPrerelease = false
  updater.allowDowngrade = false
  updater.disableDifferentialDownload = true

  let stopped = false
  let checking = false
  let promptRunning = false
  let pendingVersion: string | null = null

  const promptForPendingUpdate = async (): Promise<void> => {
    if (stopped || promptRunning || pendingVersion === null) {
      return
    }

    const version = pendingVersion
    promptRunning = true
    try {
      const install = await promptForInstall(version)
      if (!stopped && install && pendingVersion === version) {
        updater.quitAndInstall()
        pendingVersion = null
      }
    } catch (error) {
      logger.error(`Güncelleme kurulumu başlatılamadı: ${messageOf(error)}`)
    } finally {
      promptRunning = false
      if (!stopped && pendingVersion !== null && pendingVersion !== version) {
        void promptForPendingUpdate()
      }
    }
  }

  const checkForUpdates = async (): Promise<void> => {
    if (stopped || checking || pendingVersion !== null) {
      return
    }
    checking = true
    try {
      await updater.checkForUpdates()
    } catch (error) {
      logger.warn(`Güncelleme kontrolü başarısız: ${messageOf(error)}`)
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

  const onUpdateDownloaded = (info: UpdateInfo): void => {
    if (stopped) {
      return
    }
    pendingVersion = info.version
    logger.info(`NekoMusic ${info.version} indirildi; kurulum onayı beklenecek.`)
    void promptForPendingUpdate()
  }

  const onError = (error: Error): void => {
    if (!stopped) {
      logger.warn(`Güncelleme hatası: ${messageOf(error)}`)
    }
  }

  updater.on('update-downloaded', onUpdateDownloaded)
  updater.on('error', onError)

  const initialTimer = setTimeout(runScheduled, initialDelayMs)
  const intervalTimer = setInterval(runScheduled, checkIntervalMs)

  return () => {
    if (stopped) {
      return
    }
    stopped = true
    pendingVersion = null
    clearTimeout(initialTimer)
    clearInterval(intervalTimer)
    updater.removeListener('update-downloaded', onUpdateDownloaded)
    updater.removeListener('error', onError)
  }
}
