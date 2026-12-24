import { expect, test, chromium, type Browser, type Page } from '@playwright/test'
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync } from 'node:fs'
import { createServer as createSocketServer, type AddressInfo, type Server } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { generateSilentMp3, toBase64 } from './fixtures'

const ROOT = join(import.meta.dirname, '..')
const SCREENSHOT_DIR = join(ROOT, 'test-results', 'portable-screenshots')
const MINIMUM_EXE_BYTES = 25 * 1024 * 1024
const INNER_EXECUTABLE = 'NekoMusic.exe'
const FIXTURE = { name: 'neko-portable.mp3', title: 'neko-portable', frames: 1200 }
const ELECTRON_MODULE = "process.getBuiltinModule('module').createRequire(process.execPath)('electron')"
const PACKAGED_FACTS_EXPRESSION = `(() => {
  const electron = ${ELECTRON_MODULE}
  const app = electron.app
  return {
    isPackaged: app.isPackaged,
    appPath: app.getAppPath(),
    userData: app.getPath('userData'),
    sessionData: app.getPath('sessionData'),
    execPath: process.execPath,
    portableFile: process.env.PORTABLE_EXECUTABLE_FILE ?? null,
    portableDir: process.env.PORTABLE_EXECUTABLE_DIR ?? null
  }
})()`
const SET_CONTENT_SIZE_EXPRESSION = `(() => {
  const electron = ${ELECTRON_MODULE}
  const win = electron.BrowserWindow.getAllWindows()[0]
  if (!win) throw new Error('NekoMusic BrowserWindow bulunamadı')
  win.setContentSize(1280, 720)
  return true
})()`
const CLOSE_WINDOW_EXPRESSION = `(() => {
  const electron = ${ELECTRON_MODULE}
  const win = electron.BrowserWindow.getAllWindows()[0]
  if (!win) throw new Error('NekoMusic BrowserWindow bulunamadı')
  setTimeout(() => win.close(), 0)
  return true
})()`

interface PackagedFacts {
  isPackaged: boolean
  appPath: string
  userData: string
  sessionData: string
  execPath: string
  portableFile: string | null
  portableDir: string | null
}

interface StoredFavorite {
  libraryId: string
}

interface StoredSettings {
  shuffle?: boolean
  repeat?: string
}

interface StoredStatistic {
  title: string
  playCount: number
  listenedMs: number
}

interface Win32Process {
  ProcessId: number
  ParentProcessId: number
  ExecutablePath: string | null
  CommandLine: string | null
}

interface AppProcess {
  pid: number
  parent: number
  path: string
  commandLine: string
}

interface InspectorTarget {
  webSocketDebuggerUrl?: string
}

interface CdpResponse {
  id?: number
  result?: {
    result?: { value?: unknown }
    exceptionDetails?: {
      text?: string
      exception?: { description?: string }
    }
  }
  error?: { message?: string }
}

interface PendingCall {
  resolve: (value: unknown) => void
  reject: (reason: Error) => void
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

function appProcesses(wrapperPid: number): AppProcess[] {
  const output = powershell(
    `$processes = @(Get-CimInstance Win32_Process -Filter "Name='${INNER_EXECUTABLE}'" | ` +
    `Where-Object { $_.ParentProcessId -eq ${wrapperPid} } | ` +
    'Select-Object ProcessId, ParentProcessId, ExecutablePath, CommandLine); ' +
    'ConvertTo-Json -InputObject $processes -Compress'
  )
  const records = JSON.parse(output.trim() || '[]') as Win32Process[]
  return records.map((record) => ({
    pid: record.ProcessId,
    parent: record.ParentProcessId,
    path: record.ExecutablePath ?? '',
    commandLine: record.CommandLine ?? ''
  }))
}

function extractedAppDirs(tempRoot: string): string[] {
  const found: string[] = []
  for (const name of readdirSync(tempRoot)) {
    for (const directory of [join(tempRoot, name), join(tempRoot, name, 'app')]) {
      try {
        if (
          statSync(directory).isDirectory() &&
          existsSync(join(directory, INNER_EXECUTABLE)) &&
          existsSync(join(directory, 'resources', 'app.asar'))
        ) {
          found.push(directory)
        }
      } catch {
        // Wrapper dosyaları taşırken klasör kaybolabilir.
      }
    }
  }
  return found
}

function listenOnLoopback(server: Server): Promise<void> {
  return new Promise<void>((resolveListen, rejectListen) => {
    server.once('error', rejectListen)
    server.listen(0, '127.0.0.1', () => {
      server.off('error', rejectListen)
      resolveListen()
    })
  })
}

function closeServer(server: Server): Promise<void> {
  return new Promise<void>((resolveClose) => {
    server.close(() => resolveClose())
  })
}

async function freePortPair(): Promise<[number, number]> {
  const cdpProbe = createSocketServer()
  const inspectProbe = createSocketServer()
  try {
    await Promise.all([listenOnLoopback(cdpProbe), listenOnLoopback(inspectProbe)])
    const cdpAddress = cdpProbe.address() as AddressInfo
    const inspectAddress = inspectProbe.address() as AddressInfo
    return [cdpAddress.port, inspectAddress.port]
  } finally {
    await Promise.all([closeServer(cdpProbe), closeServer(inspectProbe)])
  }
}

async function waitFor<T>(
  what: string,
  timeoutMs: number,
  probe: () => T | undefined | false | Promise<T | undefined | false>
): Promise<T> {
  const deadline = Date.now() + timeoutMs
  let lastError: unknown
  for (;;) {
    try {
      const value = await probe()
      if (value !== undefined && value !== false) {
        return value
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

async function readInspectorWebSocketUrl(port: number): Promise<string | undefined> {
  const response = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2_000) })
  if (!response.ok) {
    return undefined
  }
  const targets = await response.json() as InspectorTarget[]
  return targets.find((target) => typeof target.webSocketDebuggerUrl === 'string')?.webSocketDebuggerUrl
}

function taskkill(pid: number): void {
  try {
    execFileSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
  } catch {
    // İşlem çoktan kapanmış olabilir.
  }
}

class MainProcessConnection {
  private nextId = 0
  private readonly pending = new Map<number, PendingCall>()

  private constructor(private readonly socket: WebSocket) {
    socket.onmessage = (event) => this.onMessage(event)
    socket.onclose = () => this.rejectAll(new Error('Main process CDP bağlantısı kapandı'))
    socket.onerror = () => this.rejectAll(new Error('Main process CDP bağlantı hatası'))
  }

  static async connect(url: string): Promise<MainProcessConnection> {
    const socket = new WebSocket(url)
    await new Promise<void>((resolveOpen, rejectOpen) => {
      const timeout = setTimeout(() => {
        socket.close()
        rejectOpen(new Error('Main process CDP bağlantısı zaman aşımına uğradı'))
      }, 15_000)
      socket.onopen = () => {
        clearTimeout(timeout)
        resolveOpen()
      }
      socket.onerror = () => {
        clearTimeout(timeout)
        socket.close()
        rejectOpen(new Error('Main process CDP websocket bağlantısı kurulamadı'))
      }
    })
    return new MainProcessConnection(socket)
  }

  evaluate<T>(expression: string): Promise<T> {
    const id = ++this.nextId
    return new Promise<T>((resolveEvaluate, rejectEvaluate) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id)
        rejectEvaluate(new Error(`Main process Runtime.evaluate zaman aşımı (id ${id})`))
      }, 15_000)
      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timeout)
          resolveEvaluate(value as T)
        },
        reject: (reason) => {
          clearTimeout(timeout)
          rejectEvaluate(reason)
        }
      })
      this.socket.send(JSON.stringify({
        id,
        method: 'Runtime.evaluate',
        params: { expression, returnByValue: true, awaitPromise: true }
      }))
    })
  }

  close(): void {
    this.rejectAll(new Error('Main process CDP bağlantısı test tarafından kapatıldı'))
    this.socket.onmessage = null
    this.socket.onclose = null
    this.socket.onerror = null
    this.socket.onopen = null
    this.socket.close()
  }

  private onMessage(event: MessageEvent): void {
    let message: CdpResponse
    try {
      message = JSON.parse(String(event.data)) as CdpResponse
    } catch {
      return
    }
    if (typeof message.id !== 'number') {
      return
    }
    const pending = this.pending.get(message.id)
    if (!pending) {
      return
    }
    this.pending.delete(message.id)
    if (message.error?.message) {
      pending.reject(new Error(message.error.message))
      return
    }
    const exception = message.result?.exceptionDetails
    if (exception) {
      pending.reject(new Error(exception.exception?.description ?? exception.text ?? 'Runtime.evaluate başarısız'))
      return
    }
    pending.resolve(message.result?.result?.value)
  }

  private rejectAll(reason: Error): void {
    const calls = Array.from(this.pending.values())
    this.pending.clear()
    for (const call of calls) {
      call.reject(reason)
    }
  }
}

function collectErrors(page: Page): { pageErrors: string[]; consoleErrors: string[] } {
  const errors = { pageErrors: [] as string[], consoleErrors: [] as string[] }
  page.on('pageerror', (error) => errors.pageErrors.push(String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.consoleErrors.push(message.text())
    }
  })
  return errors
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

async function readSettings(page: Page): Promise<string> {
  return page.evaluate(() => {
    const settings = JSON.parse(window.localStorage.getItem('nekomusic.settings.v1') ?? '{}') as StoredSettings
    return `${String(settings.shuffle)}:${String(settings.repeat)}`
  })
}

async function readStatistics(page: Page): Promise<StoredStatistic[]> {
  return page.evaluate(() => JSON.parse(window.localStorage.getItem('nekomusic.statistics.v1') ?? '[]') as StoredStatistic[])
}

async function readPersistedSummary(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const state = (await window.neko.queue.load()).state
    const currentTitle = state.items.find((item) => item.id === state.currentId)?.title ?? 'none'
    return `${state.items.length}:${currentTitle}`
  })
}

test('Windows portable exe gerçek paketlenmiş uygulamayı izole veriyle çalıştırır', async () => {
  test.setTimeout(300_000)
  if (process.env.CI !== 'true' || process.platform !== 'win32') {
    throw new Error('Portable smoke testi yalnızca temiz Windows CI runner üzerinde çalışabilir')
  }
  const configuredExecutable = process.env.NEKOMUSIC_PORTABLE_EXE
  if (!configuredExecutable) {
    throw new Error('NEKOMUSIC_PORTABLE_EXE zorunludur')
  }

  const executablePath = resolve(configuredExecutable)
  expect(existsSync(executablePath), `Portable exe bulunamadı: ${executablePath}`).toBe(true)
  expect(statSync(executablePath).size, 'Portable exe beklenenden küçük').toBeGreaterThanOrEqual(MINIMUM_EXE_BYTES)

  const testRoot = mkdtempSync(join(tmpdir(), 'nekomusic-portable-'))
  const appData = join(testRoot, 'appdata')
  const localAppData = join(testRoot, 'local-appdata')
  const tempData = join(testRoot, 'temp')
  const userDataDir = join(testRoot, 'user-data')
  for (const directory of [appData, localAppData, tempData, userDataDir]) {
    mkdirSync(directory, { recursive: true })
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

  const [cdpPort, inspectPort] = await freePortPair()
  let wrapper: ChildProcess | undefined
  let wrapperExited = false
  let wrapperCode: number | null = null
  let wrapperError: Error | undefined
  let wrapperOutput = ''
  let browser: Browser | undefined
  let mainProcess: MainProcessConnection | undefined
  let appPid: number | undefined

  try {
    // NSIS wrapper'ı _electron.launch ile değil doğrudan başlatıyoruz. Playwright
    // dış extractor'a değil, wrapper'ın başlattığı iç Electron'a CDP ile bağlanıyor.
    wrapper = spawn(executablePath, [
      `--user-data-dir=${userDataDir}`,
      `--inspect=127.0.0.1:${inspectPort}`,
      `--remote-debugging-port=${cdpPort}`
    ], {
      cwd: testRoot,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true
    })
    wrapper.stdout?.on('data', (chunk: Buffer) => {
      wrapperOutput = `${wrapperOutput}${chunk.toString()}`.slice(-4_000)
    })
    wrapper.stderr?.on('data', (chunk: Buffer) => {
      wrapperOutput = `${wrapperOutput}${chunk.toString()}`.slice(-4_000)
    })
    wrapper.on('error', (error) => {
      wrapperError = error
    })
    wrapper.on('exit', (code) => {
      wrapperExited = true
      wrapperCode = code
    })

    const wrapperPid = await waitFor('portable wrapper işlemini', 30_000, () => {
      if (wrapperError) {
        throw wrapperError
      }
      if (wrapperExited) {
        throw new Error(`Portable wrapper erkenden kapandı (kod ${String(wrapperCode)}): ${wrapperOutput}`)
      }
      return wrapper?.pid
    })

    const extractDir = await waitFor('NSIS paketinin test TEMP köküne açılmasını', 120_000, () => {
      return extractedAppDirs(tempData)[0]
    })
    expect(extractedAppDirs(tempData), 'Beklenmeyen birden fazla paket açılımı').toHaveLength(1)

    const appProcess = await waitFor('iç Electron işleminin wrapper çocuğu olmasını', 60_000, () => {
      return appProcesses(wrapperPid)[0]
    })
    appPid = appProcess.pid
    expect(appProcess.parent).toBe(wrapperPid)
    expect(isWithin(canonical(extractDir), canonical(appProcess.path)), 'İç işlem açılan ASAR paketinin dışından çalışıyor').toBe(true)
    expect(appProcess.commandLine).toContain(`--user-data-dir=${userDataDir}`)
    expect(appProcess.commandLine).toContain(`--inspect=127.0.0.1:${inspectPort}`)
    expect(appProcess.commandLine).toContain(`--remote-debugging-port=${cdpPort}`)
    expect(wrapperExited, 'NSIS wrapper iç işlem boyunca ExecWait ile beklemeli').toBe(false)

    const endpoint = `http://127.0.0.1:${cdpPort}`
    const [, inspectorWebSocketUrl] = await Promise.all([
      waitFor('Chromium DevTools endpoint değerini', 90_000, async () => {
        const response = await fetch(`${endpoint}/json/version`, { signal: AbortSignal.timeout(2_000) })
        return response.ok
      }),
      waitFor('Node inspector websocket adresini', 90_000, () => readInspectorWebSocketUrl(inspectPort))
    ])

    const connectedBrowser = await chromium.connectOverCDP(endpoint)
    browser = connectedBrowser
    const main = await MainProcessConnection.connect(inspectorWebSocketUrl)
    mainProcess = main
    const facts = await main.evaluate<PackagedFacts>(PACKAGED_FACTS_EXPRESSION)

    expect(facts.isPackaged, 'Uygulama packaged modda değil').toBe(true)
    expect(facts.appPath.toLowerCase(), 'Uygulama ASAR içinden açılmadı').toContain('app.asar')
    expect(isWithin(canonical(extractDir), canonical(facts.appPath)), 'ASAR yolu açılan paketin dışında').toBe(true)
    expect(canonical(facts.userData), '--user-data-dir yalıtımı uygulanmadı').toBe(canonical(userDataDir))
    expect(isWithin(canonical(userDataDir), canonical(facts.sessionData)), 'sessionData izole userData kökünün dışına kaçtı').toBe(true)
    expect(isWithin(canonical(testRoot), canonical(facts.userData)), 'userData test kökünün dışına kaçtı').toBe(true)
    expect(canonical(facts.execPath), 'Main process beklenen iç Electron işlemi değil').toBe(canonical(appProcess.path))
    expect(canonical(facts.execPath), 'NSIS wrapper iç Electron gibi kabul edildi').not.toBe(canonical(executablePath))
    if (!facts.portableFile || !facts.portableDir) {
      throw new Error('NSIS portable çevre değişkenleri doğrulanamadı; unpacked uygulama portable sayılmayacak')
    }
    expect(canonical(facts.portableFile), 'Farklı bir portable exe çalıştırıldı').toBe(canonical(executablePath))
    expect(canonical(facts.portableDir), 'PORTABLE_EXECUTABLE_DIR hatalı').toBe(canonical(dirname(executablePath)))

    const page = await waitFor('NekoMusic renderer penceresini', 60_000, () => {
      return connectedBrowser.contexts().flatMap((context) => context.pages())[0]
    })
    await page.waitForLoadState('domcontentloaded')
    const errors = collectErrors(page)

    // Temizlik yalnızca packaged kimliği ve tüm veri yollarının izole olduğu
    // doğrulandıktan sonra yapılır.
    await page.evaluate(async () => {
      await window.neko.queue.clear()
      window.localStorage.clear()
    })
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'NekoMusic' })).toBeVisible()
    expect(await page.evaluate(() => window.neko.version)).toBe('stage-5')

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

    await main.evaluate<boolean>(SET_CONTENT_SIZE_EXPRESSION)
    await expect.poll(() => page.evaluate(() => `${window.innerWidth}x${window.innerHeight}`)).toBe('1280x720')
    const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }))
    expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1)
    mkdirSync(SCREENSHOT_DIR, { recursive: true })
    const screenshotPath = join(SCREENSHOT_DIR, '1280x720-portable-playing.png')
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

    await page.getByRole('button', { name: 'Karışık çalma' }).click()
    await expect(page.getByRole('button', { name: 'Karışık çalma' })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'Tekrar modu: Kapalı' }).click()
    await expect(page.getByRole('button', { name: 'Tekrar modu: Tümü' })).toHaveAttribute('data-repeat', 'all')
    await expect.poll(() => readSettings(page)).toBe('true:all')
    await expect.poll(() => readPersistedSummary(page)).toBe(`1:${FIXTURE.title}`)

    await page.reload()
    await expect(queueItem(page)).toBeVisible()
    await expect(queueItem(page)).toHaveAttribute('aria-current', 'true')
    await expect(page.locator('h3.track-title')).toHaveText(FIXTURE.title)
    await expect(page.getByRole('button', { name: 'Favorilerden çıkar', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'Karışık çalma' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'Tekrar modu: Tümü' })).toHaveAttribute('data-repeat', 'all')
    await expect(page.getByRole('button', { name: 'Oynat', exact: true })).toBeEnabled()
    await expect(page.locator('.track-status')).toHaveText('Hazır')
    await expect(wave).toHaveAttribute('data-playing', 'false')

    expect(errors.pageErrors, `pageerror: ${errors.pageErrors.join(' | ')}`).toEqual([])
    expect(errors.consoleErrors, `console error: ${errors.consoleErrors.join(' | ')}`).toEqual([])

    await main.evaluate<boolean>(CLOSE_WINDOW_EXPRESSION)
    mainProcess.close()
    mainProcess = undefined
    await waitFor('uygulama kapandıktan sonra NSIS wrapper çıkışını', 90_000, () => {
      if (wrapperError) {
        throw wrapperError
      }
      return wrapperExited
    })
    expect(wrapperCode, `Wrapper çıkış kodu ve çıktısı: ${wrapperOutput}`).toBe(0)
    await waitFor('NSIS wrapper geçici paket klasörünü silmesini', 90_000, () => !existsSync(extractDir))
    appPid = undefined
  } finally {
    mainProcess?.close()
    if (browser) {
      try {
        await browser.close()
      } catch {
        // Uygulama kapanınca CDP bağlantısı çoktan kapanmış olabilir.
      }
    }
    if (appPid !== undefined) {
      taskkill(appPid)
    }
    if (wrapper?.pid !== undefined && !wrapperExited) {
      taskkill(wrapper.pid)
    }
    rmSync(testRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 })
  }
})
