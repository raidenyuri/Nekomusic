import type { UpdateInfo } from 'electron-updater'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import unsignedAfterPack from '../scripts/unsigned-after-pack.cjs'
import {
  createUpdateController,
  getUpdateConfigMode,
  getUpdatePromptContent,
  hasSecureUpdateConfig,
  isInstalledNsisApp,
  startUpdateController,
  UPDATE_CHECK_INTERVAL_MS,
  UPDATE_INITIAL_DELAY_MS,
  type UpdateControllerUpdater,
  type UpdateDownloadProgress,
  type UpdateLogger
} from '../src/main/update-controller'

type InfoListener = (info: UpdateInfo) => void
type ProgressListener = (progress: UpdateDownloadProgress) => void
type ErrorListener = (error: Error) => void
type InfoEvent = 'update-available' | 'update-not-available' | 'update-downloaded'

class FakeUpdater implements UpdateControllerUpdater {
  autoDownload = false
  autoInstallOnAppQuit = true
  autoRunAppAfterInstall = false
  allowPrerelease = true
  allowDowngrade = true
  disableDifferentialDownload = false
  disableWebInstaller = false
  checkForUpdates = vi.fn((): Promise<unknown> => Promise.resolve(null))
  quitAndInstall = vi.fn(() => undefined)
  availableListeners = new Set<InfoListener>()
  notAvailableListeners = new Set<InfoListener>()
  downloadedListeners = new Set<InfoListener>()
  progressListeners = new Set<ProgressListener>()
  errorListeners = new Set<ErrorListener>()

  on(event: 'update-available', listener: InfoListener): this
  on(event: 'update-not-available', listener: InfoListener): this
  on(event: 'update-downloaded', listener: InfoListener): this
  on(event: 'download-progress', listener: ProgressListener): this
  on(event: 'error', listener: ErrorListener): this
  on(
    event: InfoEvent | 'download-progress' | 'error',
    listener: InfoListener | ProgressListener | ErrorListener
  ): this {
    if (event === 'update-available') {
      this.availableListeners.add(listener as InfoListener)
    } else if (event === 'update-not-available') {
      this.notAvailableListeners.add(listener as InfoListener)
    } else if (event === 'update-downloaded') {
      this.downloadedListeners.add(listener as InfoListener)
    } else if (event === 'download-progress') {
      this.progressListeners.add(listener as ProgressListener)
    } else {
      this.errorListeners.add(listener as ErrorListener)
    }
    return this
  }

  removeListener(event: 'update-available', listener: InfoListener): this
  removeListener(event: 'update-not-available', listener: InfoListener): this
  removeListener(event: 'update-downloaded', listener: InfoListener): this
  removeListener(event: 'download-progress', listener: ProgressListener): this
  removeListener(event: 'error', listener: ErrorListener): this
  removeListener(
    event: InfoEvent | 'download-progress' | 'error',
    listener: InfoListener | ProgressListener | ErrorListener
  ): this {
    if (event === 'update-available') {
      this.availableListeners.delete(listener as InfoListener)
    } else if (event === 'update-not-available') {
      this.notAvailableListeners.delete(listener as InfoListener)
    } else if (event === 'update-downloaded') {
      this.downloadedListeners.delete(listener as InfoListener)
    } else if (event === 'download-progress') {
      this.progressListeners.delete(listener as ProgressListener)
    } else {
      this.errorListeners.delete(listener as ErrorListener)
    }
    return this
  }

  emitAvailable(version: string): void {
    const info = { version } as UpdateInfo
    for (const listener of this.availableListeners) {
      listener(info)
    }
  }

  emitNotAvailable(): void {
    const info = { version: '0.3.0' } as UpdateInfo
    for (const listener of this.notAvailableListeners) {
      listener(info)
    }
  }

  emitProgress(percent: number): void {
    const progress = { percent, transferred: percent, total: 100, bytesPerSecond: 0 }
    for (const listener of this.progressListeners) {
      listener(progress)
    }
  }

  emitDownloaded(version: string): void {
    const info = { version } as UpdateInfo
    for (const listener of this.downloadedListeners) {
      listener(info)
    }
  }

  emitError(error: Error): void {
    for (const listener of this.errorListeners) {
      listener(error)
    }
  }
}

function createLogger(): UpdateLogger {
  return { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
}

describe('isInstalledNsisApp', () => {
  it('yalnızca paketlenmiş Windows NSIS kurulumuna izin verir', () => {
    expect(isInstalledNsisApp('win32', true, {})).toBe(true)
    expect(isInstalledNsisApp('win32', false, {})).toBe(false)
    expect(isInstalledNsisApp('linux', true, {})).toBe(false)
    expect(isInstalledNsisApp('darwin', true, {})).toBe(false)
  })

  it('portable çevre değişkenlerini büyük/küçük harf duyarsız reddeder', () => {
    expect(isInstalledNsisApp('win32', true, { PORTABLE_EXECUTABLE_DIR: 'C:/portable' })).toBe(false)
    expect(isInstalledNsisApp('win32', true, { portable_executable_file: 'NekoMusic.exe' })).toBe(false)
    expect(isInstalledNsisApp('win32', true, { OTHER_PORTABLE_VALUE: '1' })).toBe(true)
  })
})

describe('hasSecureUpdateConfig', () => {
  it('yalnız provider içeren imzasız CI configini reddeder', () => {
    expect(hasSecureUpdateConfig('owner: raidenyuri\nrepo: Nekomusic\nprovider: github\n')).toBe(false)
  })

  it('imza doğrulaması kapalıysa veya publisherName yoksa reddeder', () => {
    expect(hasSecureUpdateConfig(
      'provider: github\nverifyUpdateCodeSignature: false\npublisherName: CN=NekoMusic\n'
    )).toBe(false)
    expect(hasSecureUpdateConfig('provider: github\nverifyUpdateCodeSignature: true\n')).toBe(false)
    expect(hasSecureUpdateConfig('publisherName: []\n')).toBe(false)
    expect(hasSecureUpdateConfig('publisherName: # boş değer\n')).toBe(false)
  })

  it('26.18.1 biçiminde verify alanı olmadan inline publisherName değerini kabul eder', () => {
    expect(hasSecureUpdateConfig(
      'provider: github\nowner: raidenyuri\nrepo: Nekomusic\nupdaterCacheDirName: NekoMusic\npublisherName: CN=NekoMusic\n'
    )).toBe(true)
  })

  it('açık true değeri ve inline publisherName değerini kabul eder', () => {
    expect(hasSecureUpdateConfig(
      'provider: github\nverifyUpdateCodeSignature: true\npublisherName: CN=NekoMusic\n'
    )).toBe(true)
  })

  it('verify alanı olmadan publisherName listesini kabul eder', () => {
    expect(hasSecureUpdateConfig(
      'provider: github\npublisherName:\n  - CN=NekoMusic\n  - CN=NekoMusic Backup\n'
    )).toBe(true)
  })

  it('nested publisherName değerini reddeder ve indentless listeyi kabul eder', () => {
    expect(hasSecureUpdateConfig('feed:\n  publisherName: CN=NekoMusic\n')).toBe(false)
    expect(hasSecureUpdateConfig('provider: github\npublisherName:\n- CN=NekoMusic\n')).toBe(true)
  })

  it('çelişkili doğrulama değerlerini ve yinelenen publisherName anahtarını reddeder', () => {
    expect(hasSecureUpdateConfig(
      'verifyUpdateCodeSignature: true\nverifyUpdateCodeSignature: false\npublisherName: CN=NekoMusic\n'
    )).toBe(false)
    expect(hasSecureUpdateConfig(
      'publisherName: CN=NekoMusic\npublisherName: CN=Baska\n'
    )).toBe(false)
  })
})

describe('getUpdateConfigMode', () => {
  const providerOnly = 'provider: github\nowner: raidenyuri\nrepo: Nekomusic\nupdaterCacheDirName: NekoMusic\n'

  it('normal provider-only config kapalı, publisherName içeren config imzalı modda kalır', () => {
    expect(getUpdateConfigMode(providerOnly)).toBe('disabled')
    expect(getUpdateConfigMode(`${providerOnly}publisherName: CN=NekoMusic\n`)).toBe('signed')
  })

  it('imzasız mod yalnızca explicit false ve doğru GitHub provider ile açılır', () => {
    const unsigned = `${providerOnly}verifyUpdateCodeSignature: false\n`
    expect(getUpdateConfigMode(unsigned)).toBe('unsigned')
    expect(getUpdateConfigMode(`${unsigned}publisherName: CN=NekoMusic\n`)).toBe('disabled')
    expect(getUpdateConfigMode(unsigned.replace('owner: raidenyuri', 'owner: baskasi'))).toBe('disabled')
    expect(getUpdateConfigMode(`${unsigned}verifyUpdateCodeSignature: false\n`)).toBe('disabled')
    expect(getUpdateConfigMode(`${providerOnly}feed:\n  verifyUpdateCodeSignature: false\n`)).toBe('disabled')
  })
})

describe('imzasız afterPack update config', () => {
  it('26.18.1 provider-only çıktısına tek false ekler ve ikinci çalıştırmada değiştirmez', () => {
    const initial = 'owner: raidenyuri\nrepo: Nekomusic\nprovider: github\nupdaterCacheDirName: NekoMusic\n'
    const updated = unsignedAfterPack.ensureUnsignedUpdateConfig(initial)

    expect(updated.match(/^verifyUpdateCodeSignature: false$/gm)).toHaveLength(1)
    expect(updated).toContain('provider: github\n')
    expect(updated).toContain('updaterCacheDirName: NekoMusic\n')
    expect(unsignedAfterPack.ensureUnsignedUpdateConfig(updated)).toBe(updated)
    expect(getUpdateConfigMode(updated)).toBe('unsigned')
  })

  it('publisher, true değeri, yinelenen işaret ve yanlış provider değerlerini reddeder', () => {
    const initial = 'provider: github\nowner: raidenyuri\nrepo: Nekomusic\n'
    expect(() => unsignedAfterPack.ensureUnsignedUpdateConfig(
      `${initial}publisherName: CN=NekoMusic\n`
    )).toThrow(/publisherName/)
    expect(() => unsignedAfterPack.ensureUnsignedUpdateConfig(
      `${initial}verifyUpdateCodeSignature: true\n`
    )).toThrow(/verifyUpdateCodeSignature/)
    expect(() => unsignedAfterPack.ensureUnsignedUpdateConfig(
      `${initial}verifyUpdateCodeSignature: false\nverifyUpdateCodeSignature: false\n`
    )).toThrow(/verifyUpdateCodeSignature/)
    expect(() => unsignedAfterPack.ensureUnsignedUpdateConfig(
      initial.replace('owner: raidenyuri', 'owner: baskasi')
    )).toThrow(/owner/)
  })
})

describe('getUpdatePromptContent', () => {
  it('imzalı güncellemede mevcut bilgi diyaloğunu korur', () => {
    const prompt = getUpdatePromptContent('signed', '0.3.0')
    expect(prompt.type).toBe('info')
    expect(prompt.defaultId).toBe(0)
    expect(prompt.message).toBe('NekoMusic 0.3.0 indirildi')
  })

  it('imzasız güncellemede açık uyarı verir ve varsayılanı Sonra yapar', () => {
    const prompt = getUpdatePromptContent('unsigned', '0.3.0')
    expect(prompt.type).toBe('warning')
    expect(prompt.defaultId).toBe(1)
    expect(prompt.message).toContain('imzasız')
    expect(prompt.detail).toContain('Authenticode')
    expect(prompt.detail).toContain('yayıncı doğrulaması yapılamaz')
    expect(() => getUpdatePromptContent('disabled', '0.3.0')).toThrow(/Kapalı updater/)
  })
})

describe('startUpdateController', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  it('dev, portable veya update config olmayan kurulumda hiçbir şey başlatmaz', async () => {
    const updater = new FakeUpdater()
    const promptForInstall = vi.fn(async () => true)
    const stop = startUpdateController({ updater, enabled: false, promptForInstall })

    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS * 2)
    updater.emitDownloaded('9.0.0')

    expect(updater.checkForUpdates).not.toHaveBeenCalled()
    expect(updater.downloadedListeners.size).toBe(0)
    expect(updater.errorListeners.size).toBe(0)
    expect(promptForInstall).not.toHaveBeenCalled()
    expect(updater.autoDownload).toBe(false)
    stop()
  })

  it('açılışta ve 6 saatte bir tarar; otomatik indirmeyi ve güvenli kurulum politikasını ayarlar', async () => {
    const updater = new FakeUpdater()
    const stop = startUpdateController({
      updater,
      enabled: true,
      promptForInstall: async () => false,
      logger: createLogger()
    })

    expect(updater.autoDownload).toBe(true)
    expect(updater.autoInstallOnAppQuit).toBe(false)
    expect(updater.autoRunAppAfterInstall).toBe(true)
    expect(updater.allowPrerelease).toBe(false)
    expect(updater.allowDowngrade).toBe(false)
    expect(updater.disableDifferentialDownload).toBe(true)
    expect(updater.disableWebInstaller).toBe(true)

    await vi.advanceTimersByTimeAsync(UPDATE_INITIAL_DELAY_MS - 1)
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(0)
    await vi.advanceTimersByTimeAsync(1)
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS)
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(2)
    stop()
  })

  it('devam eden tarama varken üst üste yeni tarama başlatmaz', async () => {
    const updater = new FakeUpdater()
    let finishCheck: (() => void) | undefined
    updater.checkForUpdates = vi.fn(() => new Promise((resolve) => {
      finishCheck = () => resolve(null)
    }))
    const stop = startUpdateController({
      updater,
      enabled: true,
      promptForInstall: async () => false,
      logger: createLogger()
    })

    await vi.advanceTimersByTimeAsync(UPDATE_INITIAL_DELAY_MS)
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS)
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(1)

    finishCheck?.()
    await Promise.resolve()
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS)
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(2)
    stop()
  })

  it('indirilen güncellemeyi yalnızca kullanıcı onaylarsa kurar', async () => {
    const updater = new FakeUpdater()
    const promptForInstall = vi.fn(async () => true)
    const stop = startUpdateController({ updater, enabled: true, promptForInstall, logger: createLogger() })

    updater.emitDownloaded('0.3.0')
    await Promise.resolve()
    await Promise.resolve()

    expect(promptForInstall).toHaveBeenCalledWith('0.3.0')
    expect(updater.quitAndInstall).toHaveBeenCalledTimes(1)
    expect(updater.autoInstallOnAppQuit).toBe(false)
    stop()
  })

  it('Sonra seçeneği kurmaz ve bir sonraki periyotta tekrar sorar', async () => {
    const updater = new FakeUpdater()
    const promptForInstall = vi.fn(async () => false)
    const stop = startUpdateController({ updater, enabled: true, promptForInstall, logger: createLogger() })

    await vi.advanceTimersByTimeAsync(UPDATE_INITIAL_DELAY_MS)
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(1)
    updater.emitDownloaded('0.3.0')
    await Promise.resolve()
    await Promise.resolve()
    expect(updater.quitAndInstall).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS)
    expect(promptForInstall).toHaveBeenCalledTimes(2)
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(1)
    expect(updater.quitAndInstall).not.toHaveBeenCalled()
    stop()
  })

  it('tarama hatasını kaydeder ve sonraki periyotta yeniden dener', async () => {
    const updater = new FakeUpdater()
    const logger = createLogger()
    updater.checkForUpdates = vi.fn()
      .mockRejectedValueOnce(new Error('feed unavailable'))
      .mockResolvedValueOnce(null)
    const stop = startUpdateController({
      updater,
      enabled: true,
      promptForInstall: async () => false,
      logger
    })

    await vi.advanceTimersByTimeAsync(UPDATE_INITIAL_DELAY_MS)
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('feed unavailable'))
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS)
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(2)

    updater.emitError(new Error('signature invalid'))
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('signature invalid'))
    stop()
  })

  it('stop zamanlayıcıları ve listenerları temizler; geç onay kurulum başlatmaz', async () => {
    const updater = new FakeUpdater()
    let confirm: ((install: boolean) => void) | undefined
    const promptForInstall = vi.fn(() => new Promise<boolean>((resolve) => {
      confirm = resolve
    }))
    const stop = startUpdateController({ updater, enabled: true, promptForInstall, logger: createLogger() })

    updater.emitDownloaded('0.3.0')
    await Promise.resolve()
    stop()
    confirm?.(true)
    await Promise.resolve()
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS * 2)

    expect(updater.quitAndInstall).not.toHaveBeenCalled()
    expect(updater.checkForUpdates).not.toHaveBeenCalled()
    expect(updater.downloadedListeners.size).toBe(0)
    expect(updater.errorListeners.size).toBe(0)
  })
})

describe('createUpdateController manuel durum ve komutlar', () => {
  it('manuel tarama indirme ilerlemesini ve indirilen sürümü yayınlar', async () => {
    const updater = new FakeUpdater()
    const onStateChange = vi.fn()
    const controller = createUpdateController({
      updater,
      enabled: true,
      mode: 'unsigned',
      currentVersion: '0.3.0',
      promptForInstall: async () => false,
      onStateChange,
      logger: createLogger(),
      initialDelayMs: 60_000,
      checkIntervalMs: 60_000
    })

    const checking = controller.checkForUpdates()
    expect(controller.getState().status).toBe('checking')
    updater.emitAvailable('0.4.0')
    updater.emitProgress(42.4)
    expect(controller.getState()).toMatchObject({
      mode: 'unsigned',
      currentVersion: '0.3.0',
      status: 'downloading',
      version: '0.4.0',
      progress: 42.4
    })

    updater.emitDownloaded('0.4.0')
    await checking
    await Promise.resolve()
    expect(controller.getState()).toMatchObject({
      status: 'downloaded',
      version: '0.4.0',
      progress: 100
    })
    expect(onStateChange).toHaveBeenCalled()
    controller.stop()
  })

  it('güncel sonucunu ve tarama hatasını durum olarak döndürür', async () => {
    const updater = new FakeUpdater()
    updater.checkForUpdates = vi.fn(() => Promise.resolve({ isUpdateAvailable: false }))
    const controller = createUpdateController({
      updater,
      enabled: true,
      promptForInstall: async () => false,
      logger: createLogger(),
      initialDelayMs: 60_000,
      checkIntervalMs: 60_000
    })

    await controller.checkForUpdates()
    expect(controller.getState()).toMatchObject({ status: 'idle' })
    expect(controller.getState().message).toContain('güncel')

    updater.checkForUpdates = vi.fn(() => Promise.reject(new Error('network unavailable')))
    await controller.checkForUpdates()
    expect(controller.getState().status).toBe('error')
    expect(controller.getState().message).toContain('network unavailable')
    controller.stop()
  })

  it('native onay hatasında indirilen sürümü korur ve yeniden denemeye izin verir', async () => {
    const updater = new FakeUpdater()
    const promptForInstall = vi.fn()
      .mockRejectedValueOnce(new Error('dialog failed'))
      .mockResolvedValueOnce(false)
    const controller = createUpdateController({
      updater,
      enabled: true,
      promptForInstall,
      logger: createLogger(),
      initialDelayMs: 60_000,
      checkIntervalMs: 60_000
    })

    updater.emitDownloaded('0.4.0')
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
    expect(controller.getState()).toMatchObject({
      status: 'downloaded',
      version: '0.4.0',
      promptOpen: false
    })
    expect(controller.getState().message).toContain('dialog failed')

    expect(controller.requestInstall()).toBe(true)
    expect(promptForInstall).toHaveBeenCalledTimes(2)
    await Promise.resolve()
    await Promise.resolve()
    expect(controller.getState().promptOpen).toBe(false)
    expect(updater.quitAndInstall).not.toHaveBeenCalled()
    controller.stop()
  })

  it('manuel kurulum isteği native onayı açar ve açık onay varken çift başlatmaz', async () => {
    const updater = new FakeUpdater()
    let firstConfirm: ((install: boolean) => void) | undefined
    const promptForInstall = vi.fn()
      .mockImplementationOnce(() => new Promise<boolean>((resolve) => {
        firstConfirm = resolve
      }))
      .mockResolvedValueOnce(true)
    const controller = createUpdateController({
      updater,
      enabled: true,
      promptForInstall,
      logger: createLogger(),
      initialDelayMs: 60_000,
      checkIntervalMs: 60_000
    })

    updater.emitDownloaded('0.4.0')
    await Promise.resolve()
    expect(controller.getState().promptOpen).toBe(true)
    expect(controller.requestInstall()).toBe(false)

    firstConfirm?.(false)
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
    expect(controller.getState().promptOpen).toBe(false)
    expect(controller.requestInstall()).toBe(true)
    await Promise.resolve()
    await Promise.resolve()
    expect(promptForInstall).toHaveBeenCalledTimes(2)
    expect(updater.quitAndInstall).toHaveBeenCalledTimes(1)
    controller.stop()
  })
})
