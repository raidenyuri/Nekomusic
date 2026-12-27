
import { expect, test, type Page } from '@playwright/test'
import { _electron, type ElectronApplication } from 'playwright'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { generateSilentMp3, toBase64 } from './fixtures'
import {
  getUpdateConfigMode,
  hasSecureUpdateConfig,
  type UpdateConfigMode
} from '../src/main/update-controller'

const ROOT = join(import.meta.dirname, '..')
const SCREENSHOT_DIR = join(ROOT, 'test-results', 'installer-screenshots')
const MINIMUM_INSTALLER_BYTES = 25 * 1024 * 1024
const INSTALLED_EXECUTABLE = 'NekoMusic.exe'
const SHORTCUT_NAME = 'NekoMusic.lnk'
const FIXTURE = { name: 'neko-installer.mp3', title: 'neko-installer', frames: 1200 }

interface PackagedFacts {
  isPackaged: boolean
  appPath: string
  resourcesPath: string
  userData: string
  sessionData: string
  execPath: string
  portableFile: string | null
  portableDir: string | null
}

interface ShortcutFacts {
  TargetPath: string
  Arguments: string
}

interface ContentSize {
  width: number
  height: number
}

interface RendererErrorCollector {
  pageErrors: string[]
  consoleErrors: string[]
  attachedPageCount: number
  attach(page: Page): void
}

interface StoredFavorite {
  libraryId: string
}

interface StoredStatistic {
  title: string
  playCount: number
  listenedMs: number
}

function canonical(path: string): string {
  try {
    return realpathSync.native(path).toLowerCase()
  } catch {
    return resolve(path).toLowerCase()
  }
}

function isWithin(parent: string, child: string): boolean {
  const pathFromParent = relative(parent, child)
  return pathFromParent === '' || (
    pathFromParent !== '..' &&
    !pathFromParent.startsWith(`..${sep}`) &&
    !isAbsolute(pathFromParent)
  )
}

function powershell(script: string): string {
  const encoded = Buffer.from(`$ProgressPreference = 'SilentlyContinue'\n${script}`, 'utf16le').toString('base64')
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
    encoding: 'utf8',
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe']
  })
}

function knownFolder(name: 'Desktop' | 'StartMenu'): string {
  const folder = powershell(`[Environment]::GetFolderPath('${name}')`).trim()
  expect(folder, `${name} bilinen klasörü bulunamadı`).not.toBe('')
  return folder
}

function readShortcut(path: string): ShortcutFacts {
  const escapedPath = path.replace(/'/g, "''")
  const output = powershell(
    `$linkPath = '${escapedPath}'; ` +
    '$shell = New-Object -ComObject WScript.Shell; ' +
    '$link = $shell.CreateShortcut($linkPath); ' +
    '[PSCustomObject]@{ TargetPath = $link.TargetPath; Arguments = $link.Arguments } | ConvertTo-Json -Compress'
  )
  return JSON.parse(output.trim()) as ShortcutFacts
}

function runProcess(executablePath: string, args: string[], timeoutMs: number): void {
  const result = spawnSync(executablePath, args, {
    encoding: 'utf8',
    windowsHide: true,
    timeout: timeoutMs,
    stdio: ['ignore', 'pipe', 'pipe']
  })
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim()
  if (result.error) {
    throw new Error(`${executablePath} çalıştırılamadı: ${result.error.message}\n${output}`)
  }
  expect(result.status, `${executablePath} çıkış kodu ${String(result.status)}\n${output}`).toBe(0)
}

async function waitForCondition(what: string, timeoutMs: number, probe: () => boolean): Promise<void> {
  const deadline = Date.now() + timeoutMs
  let lastError: unknown
  for (;;) {
    try {
      if (probe()) {
        return
      }
    } catch (error) {
      lastError = error
    }
    if (Date.now() >= deadline) {
      throw new Error(`Timed out after ${timeoutMs}ms waiting for ${what}${lastError ? `: ${String(lastError)}` : ''}`)
    }
    await new Promise<void>((resolveWait) => {
      setTimeout(resolveWait, 250)
    })
  }
}

function createRendererErrorCollector(app: ElectronApplication): RendererErrorCollector {
  const attachedPages = new WeakSet<Page>()
  const collector: RendererErrorCollector = {
    pageErrors: [],
    consoleErrors: [],
    attachedPageCount: 0,
    attach(page: Page): void {
      if (attachedPages.has(page)) {
        return
      }
      attachedPages.add(page)
      collector.attachedPageCount += 1
      page.on('pageerror', (error) => {
        collector.pageErrors.push(String(error))
      })
      page.on('console', (message) => {
        if (message.type() === 'error') {
          collector.consoleErrors.push(message.text())
        }
      })
    }
  }
  app.on('window', (win: Page) => {
    collector.attach(win)
  })
  return collector
}

async function setContentSize(app: ElectronApplication, page: Page, size: ContentSize): Promise<void> {
  const windowHandle = await app.browserWindow(page)
  await windowHandle.evaluate((win: { setContentSize(w: number, h: number): void }, value: ContentSize) => {
    win.setContentSize(value.width, value.height)
  }, size)
  await expect.poll(() => windowHandle.evaluate((win: { getContentSize(): [number, number] }) => {
    const [width, height] = win.getContentSize()
    return `${width}x${height}`
  })).toBe(`${size.width}x${size.height}`)
  await expect.poll(() => page.evaluate(() => `${window.innerWidth}x${window.innerHeight}`)).toBe(`${size.width}x${size.height}`)
}

async function dropFile(page: Page): Promise<void> {
  const base64 = toBase64(generateSilentMp3(FIXTURE.frames))
  await page.evaluate(([fileName, data]: [string, string]) => {
    const binary = atob(data)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index)
    }
    const transfer = new DataTransfer()
    transfer.items.add(new File([bytes], fileName, { type: 'audio/mpeg' }))
    const target = document.querySelector('.queue-panel')
    if (!target) {
      throw new Error('Kuyruk paneli bulunamadı')
    }
    target.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }))
  }, [FIXTURE.name, base64] as [string, string])
}

function queueItem(page: Page) {
  return page.locator('.queue-item-title', { hasText: FIXTURE.title })
}

async function readTimeLabel(page: Page): Promise<string> {
  return page.evaluate(() => {
    const labels = Array.from(document.querySelectorAll('.progress-times span'))
    return labels.length >= 2 ? `${labels[0]?.textContent ?? ''} / ${labels[1]?.textContent ?? ''}` : ''
  })
}

function parseTimeToSeconds(text: string): number | null {
  const match = /^(\d+):(\d{2})$/.exec(text.trim())
  if (!match) {
    return null
  }
  return Number(match[1]) * 60 + Number(match[2])
}

async function readFavorites(page: Page): Promise<StoredFavorite[]> {
  return page.evaluate(() => JSON.parse(window.localStorage.getItem('nekomusic.favorites.v1') ?? '[]') as StoredFavorite[])
}

async function readStatistics(page: Page): Promise<StoredStatistic[]> {
  return page.evaluate(() => JSON.parse(window.localStorage.getItem('nekomusic.statistics.v1') ?? '[]') as StoredStatistic[])
}

test('Windows NSIS setup kalıcı kurulum, kısayollar, çalma ve kaldırma akışını doğrular', async () => {
  test.setTimeout(300_000)
  if (process.env.CI !== 'true' || process.platform !== 'win32') {
    throw new Error('Installer smoke testi yalnızca temiz Windows CI runner üzerinde çalışabilir')
  }
  const configuredInstaller = process.env.NEKOMUSIC_INSTALLER_EXE
  if (!configuredInstaller) {
    throw new Error('NEKOMUSIC_INSTALLER_EXE zorunludur')
  }
  const configuredUpdateMode = process.env.NEKOMUSIC_EXPECT_UPDATE_MODE
  const expectedUpdateMode = (configuredUpdateMode ?? (
    process.env.NEKOMUSIC_EXPECT_UPDATE_CONFIG === 'true' ? 'signed' : 'disabled'
  )) as UpdateConfigMode
  expect(['disabled', 'signed', 'unsigned']).toContain(expectedUpdateMode)
  const expectedSecureUpdateConfig = expectedUpdateMode === 'signed'

  const installerPath = resolve(configuredInstaller)
  expect(existsSync(installerPath), `Setup exe bulunamadı: ${installerPath}`).toBe(true)
  expect(statSync(installerPath).size, 'Setup exe beklenenden küçük').toBeGreaterThanOrEqual(MINIMUM_INSTALLER_BYTES)

  const testRoot = mkdtempSync(join(tmpdir(), 'nekomusic-installer-'))
  const installDir = join(testRoot, 'installed')
  const installedExe = join(installDir, INSTALLED_EXECUTABLE)
  const userDataDir = join(testRoot, 'user-data')
  const appData = join(testRoot, 'appdata')
  const localAppData = join(testRoot, 'local-appdata')
  const tempData = join(testRoot, 'temp')
  for (const directory of [userDataDir, appData, localAppData, tempData]) {
    mkdirSync(directory, { recursive: true })
  }
  expect(installDir).not.toMatch(/\s/)

  const desktopDir = knownFolder('Desktop')
  const startMenuDir = knownFolder('StartMenu')
  const desktopShortcut = join(desktopDir, SHORTCUT_NAME)
  const startMenuShortcut = join(startMenuDir, 'Programs', SHORTCUT_NAME)
  for (const shortcut of [desktopShortcut, startMenuShortcut]) {
    expect(existsSync(shortcut), `Test öncesi kısayol zaten var: ${shortcut}`).toBe(false)
  }

  const env: Record<string, string> = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      env[key] = value
    }
  }
  for (const key of Object.keys(env)) {
    const upperKey = key.toUpperCase()
    if (
      ['APPDATA', 'LOCALAPPDATA', 'TEMP', 'TMP', 'TMPDIR', 'ELECTRON_RUN_AS_NODE', 'NODE_OPTIONS'].includes(upperKey) ||
      upperKey.startsWith('PORTABLE_EXECUTABLE_')
    ) {
      delete env[key]
    }
  }
  env.APPDATA = appData
  env.LOCALAPPDATA = localAppData
  env.TEMP = tempData
  env.TMP = tempData
  env.TMPDIR = tempData

  let app: ElectronApplication | undefined
  let uninstallerPath: string | undefined
  let mayNeedUninstall = false
  let testFailure: unknown

  try {
    // /D her zaman son parametre olmalı. oneClick + perMachine:false kurulumu
    // yönetici hakları olmadan yalnızca mevcut Windows kullanıcısına yapar.
    runProcess(installerPath, ['/S', '/currentuser', `/D=${installDir}`], 180_000)
    await waitForCondition('kurulu NekoMusic.exe dosyasını', 60_000, () => existsSync(installedExe))
    mayNeedUninstall = true

    expect(existsSync(join(installDir, 'resources', 'app.asar')), 'Kurulu ASAR paketi bulunamadı').toBe(true)
    const uninstallers = readdirSync(installDir).filter((name) => {
      const lower = name.toLowerCase()
      return lower.includes('uninstall') && lower.endsWith('.exe')
    })
    expect(uninstallers, 'Beklenen tek uninstaller bulunamadı').toHaveLength(1)
    const uninstaller = join(installDir, uninstallers[0] ?? '')
    uninstallerPath = uninstaller

    for (const shortcut of [desktopShortcut, startMenuShortcut]) {
      expect(existsSync(shortcut), `Kısayol oluşturulmadı: ${shortcut}`).toBe(true)
    }
    const desktopLink = readShortcut(desktopShortcut)
    const startMenuLink = readShortcut(startMenuShortcut)
    expect(canonical(desktopLink.TargetPath), 'Masaüstü kısayolu yanlış exe hedefliyor').toBe(canonical(installedExe))
    expect(canonical(startMenuLink.TargetPath), 'Başlat Menüsü kısayolu yanlış exe hedefliyor').toBe(canonical(installedExe))

    app = await _electron.launch({
      executablePath: installedExe,
      args: [`--user-data-dir=${userDataDir}`],
      cwd: testRoot,
      env,
      timeout: 60_000
    })
    const facts = await app.evaluate(({ app: electronApp }): PackagedFacts => ({
      isPackaged: electronApp.isPackaged,
      appPath: electronApp.getAppPath(),
      resourcesPath: process.resourcesPath,
      userData: electronApp.getPath('userData'),
      sessionData: electronApp.getPath('sessionData'),
      execPath: process.execPath,
      portableFile: process.env.PORTABLE_EXECUTABLE_FILE ?? null,
      portableDir: process.env.PORTABLE_EXECUTABLE_DIR ?? null
    }))

    const windowIconPath = join(facts.resourcesPath, 'nekomusic-icon.png')
    const windowIconPresent = existsSync(windowIconPath)
    expect(windowIconPresent, 'Paketlenmiş NekoMusic pencere ikonu bulunamadı').toBe(true)
    const windowIcon = readFileSync(windowIconPath)
    expect(windowIcon.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
    expect(windowIcon.readUInt32BE(16)).toBe(256)
    expect(windowIcon.readUInt32BE(20)).toBe(256)

    const updateConfigPath = join(facts.resourcesPath, 'app-update.yml')
    const updateConfigPresent = existsSync(updateConfigPath)
    const updateConfigContent = updateConfigPresent ? readFileSync(updateConfigPath, 'utf8') : ''
    const secureUpdateConfigPresent = hasSecureUpdateConfig(updateConfigContent)
    const updateConfigMode = getUpdateConfigMode(updateConfigContent)
    mkdirSync(SCREENSHOT_DIR, { recursive: true })
    writeFileSync(join(SCREENSHOT_DIR, 'update-config-facts.json'), `${JSON.stringify({
      updateConfigPath,
      updateConfigPresent,
      updateConfigMode,
      expectedUpdateMode,
      secureUpdateConfigPresent,
      expectedSecureUpdateConfig,
      resourcesPath: facts.resourcesPath
    }, null, 2)}\n`, 'utf8')
    expect(
      updateConfigMode,
      `Kurulu paketin updater modu ${expectedUpdateMode} yerine ${updateConfigMode}`
    ).toBe(expectedUpdateMode)
    expect(
      secureUpdateConfigPresent,
      expectedSecureUpdateConfig
        ? 'İmzalı release paketinde güvenli güncelleme yapılandırması bulunamadı'
        : 'İmzalı olmayan pakette güvenli update config true olamaz'
    ).toBe(expectedSecureUpdateConfig)
    expect(facts.isPackaged, 'Kurulu uygulama packaged modda değil').toBe(true)
    expect(facts.appPath.toLowerCase(), 'Kurulu uygulama ASAR içinden açılmadı').toContain('app.asar')
    expect(isWithin(canonical(installDir), canonical(facts.appPath)), 'ASAR yolu kurulum klasörünün dışında').toBe(true)
    expect(canonical(facts.execPath), 'Main process kurulu exe değil').toBe(canonical(installedExe))
    expect(canonical(facts.userData), '--user-data-dir yalıtımı uygulanmadı').toBe(canonical(userDataDir))
    expect(isWithin(canonical(userDataDir), canonical(facts.sessionData)), 'sessionData izole userData kökünün dışına kaçtı').toBe(true)
    expect(facts.portableFile, 'Kurulu uygulamada portable çevre değişkeni var').toBeNull()
    expect(facts.portableDir, 'Kurulu uygulamada portable dizin değişkeni var').toBeNull()

    mkdirSync(SCREENSHOT_DIR, { recursive: true })
    const evidencePath = join(SCREENSHOT_DIR, 'installation-facts.json')
    const evidence = {
      installerPath,
      installDir,
      installedExecutable: facts.execPath,
      isPackaged: facts.isPackaged,
      appPath: facts.appPath,
      windowIconPath,
      windowIconPresent,
      updateConfigPath,
      updateConfigPresent,
      updateConfigMode,
      expectedUpdateMode,
      secureUpdateConfigPresent,
      userData: facts.userData,
      sessionData: facts.sessionData,
      desktopShortcut: { path: desktopShortcut, targetPath: desktopLink.TargetPath, arguments: desktopLink.Arguments },
      startMenuShortcut: { path: startMenuShortcut, targetPath: startMenuLink.TargetPath, arguments: startMenuLink.Arguments },
      uninstallerPath: uninstaller,
      uninstalled: false,
      installDirRemoved: false,
      desktopShortcutRemoved: false,
      startMenuShortcutRemoved: false
    }
    writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, 'utf8')

    const errors = createRendererErrorCollector(app)
    const page = await app.firstWindow()
    errors.attach(page)
    expect(errors.attachedPageCount).toBeGreaterThanOrEqual(1)

    // Temizlik yalnızca packaged kimliği ve tüm veri yollarının izole olduğu
    // doğrulandıktan sonra yapılır.
    await page.evaluate(async () => {
      await window.neko.queue.clear()
      window.localStorage.clear()
    })
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeVisible()
    await expect(page.getByText('Çalan şarkı yok')).toBeVisible()
    expect(await page.evaluate(() => window.neko.version)).toBe('stage-5')
    // CI guard gerçek feed çağrısını kapatır; preload yine güvenli disabled DTO döndürür.
    const rendererUpdateState = await page.evaluate(() => window.neko.update?.getState())
    expect(rendererUpdateState?.mode).toBe('disabled')
    expect(rendererUpdateState?.status).toBe('disabled')

    await dropFile(page)
    await expect(queueItem(page)).toBeVisible()
    await expect(queueItem(page)).toHaveAttribute('aria-current', 'true')
    await expect(page.locator('h3.track-title')).toHaveText(FIXTURE.title)
    await expect.poll(async () => (await readTimeLabel(page)).split(' / ')[1] ?? '', { timeout: 15_000 }).toMatch(/^0:(?!00)\d+$/)

    await page.getByRole('button', { name: 'Sessize al' }).click()
    await page.getByRole('button', { name: 'Oynat', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Duraklat', exact: true })).toBeVisible()
    await expect.poll(async () => {
      const current = (await readTimeLabel(page)).split(' / ')[0] ?? ''
      return parseTimeToSeconds(current)
    }, { timeout: 15_000 }).toBeGreaterThan(0)

    const wave = page.locator('.playback-wave')
    await expect(wave).toHaveAttribute('data-playing', 'true')
    await expect.poll(() => wave.locator('.playback-wave-bar').first().evaluate((element) => getComputedStyle(element).animationName)).not.toBe('none')

    await setContentSize(app, page, { width: 1280, height: 720 })
    const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }))
    expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1)
    const screenshotPath = join(SCREENSHOT_DIR, '1280x720-installer-playing.png')
    await page.screenshot({ path: screenshotPath, scale: 'css' })
    const png = readFileSync(screenshotPath)
    expect({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) }).toEqual({ width: 1280, height: 720 })

    await page.getByRole('button', { name: 'Duraklat', exact: true }).click()
    await expect(page.locator('.track-status')).toHaveText('Duraklatıldı')
    await expect(wave).toHaveAttribute('data-playing', 'false')
    await expect.poll(async () => {
      const records = await readStatistics(page)
      return records.find((record) => record.title === FIXTURE.title)?.playCount ?? 0
    }).toBe(1)
    const statistics = await readStatistics(page)
    expect(statistics.find((record) => record.title === FIXTURE.title)?.listenedMs).toBeGreaterThan(0)

    await page.getByRole('button', { name: 'Favorilere ekle', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Favorilerden çıkar', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(async () => (await readFavorites(page)).length).toBe(1)
    expect((await readFavorites(page))[0]?.libraryId).toMatch(/^[a-f0-9]{64}$/)
    expect(errors.pageErrors, `pageerror: ${errors.pageErrors.join(' | ')}`).toEqual([])
    expect(errors.consoleErrors, `console error: ${errors.consoleErrors.join(' | ')}`).toEqual([])

    await app.close()
    app = undefined
    expect(existsSync(installedExe), 'Uygulama kapanınca kurulu exe kayboldu').toBe(true)
    expect(existsSync(desktopShortcut), 'Uygulama kapanınca masaüstü kısayolu kayboldu').toBe(true)
    expect(existsSync(startMenuShortcut), 'Uygulama kapanınca Başlat Menüsü kısayolu kayboldu').toBe(true)

    runProcess(uninstaller, ['/S'], 120_000)
    await waitForCondition('kurulum klasörünün kaldırılmasını', 60_000, () => !existsSync(installDir))
    await waitForCondition('her iki kısayolun kaldırılmasını', 30_000, () => {
      return !existsSync(desktopShortcut) && !existsSync(startMenuShortcut)
    })
    mayNeedUninstall = false
    uninstallerPath = undefined

    writeFileSync(evidencePath, `${JSON.stringify({
      ...evidence,
      uninstalled: true,
      installDirRemoved: !existsSync(installDir),
      desktopShortcutRemoved: !existsSync(desktopShortcut),
      startMenuShortcutRemoved: !existsSync(startMenuShortcut)
    }, null, 2)}\n`, 'utf8')
  } catch (error) {
    testFailure = error
    throw error
  } finally {
    if (app) {
      try {
        await app.close()
      } catch {
        // Uygulama çoktan kapanmış olabilir.
      }
    }
    if (mayNeedUninstall && uninstallerPath && existsSync(uninstallerPath)) {
      try {
        runProcess(uninstallerPath, ['/S'], 120_000)
      } catch {
        // Aşağıdaki yalnızca test köküne ait hedefleri temizler.
      }
    }
    for (const shortcut of [desktopShortcut, startMenuShortcut]) {
      if (!existsSync(shortcut)) {
        continue
      }
      try {
        const target = readShortcut(shortcut).TargetPath
        if (isWithin(canonical(testRoot), canonical(target))) {
          rmSync(shortcut, { force: true })
        }
      } catch {
        // Bozuk veya çoktan silinmiş bir kısayolu zorla kaldırmıyoruz.
      }
    }
    try {
      rmSync(testRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 })
    } catch (cleanupError) {
      if (!testFailure) {
        throw cleanupError
      }
      console.error(`Asıl test hatasından sonra temizlik de başarısız: ${String(cleanupError)}`)
    }
  }
})
