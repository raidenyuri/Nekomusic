import type { UpdateInfo } from 'electron-updater'

export const UPDATE_INITIAL_DELAY_MS = 10_000
export const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000

export type UpdateConfigMode = 'disabled' | 'signed' | 'unsigned'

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
  updater.disableWebInstaller = true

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
