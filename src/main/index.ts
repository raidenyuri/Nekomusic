
import { app, BrowserWindow, dialog } from 'electron'
import electronUpdater from 'electron-updater'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isNavigationAllowed } from './navigation-policy'
import { FileSelectionRegistry, disposeFileIpcSelections, registerFileIpcHandlers } from './files'
import { QueueStore, registerQueueIpcHandlers } from './queue-store'
import { createDisabledUpdateState } from '../shared/update'
import { broadcastUpdateState, registerUpdateIpcHandlers } from './update-ipc'
import {
  createUpdateController,
  getUpdateConfigMode,
  getUpdatePromptContent,
  isInstalledNsisApp,
  type UpdateConfigMode
} from './update-controller'

const { autoUpdater } = electronUpdater

function currentDevOrigin(): string | null {
  if (app.isPackaged) {
    return null
  }
  return process.env.ELECTRON_RENDERER_URL ?? null
}

function getAutoUpdaterMode(): UpdateConfigMode {
  // CI smoke testleri gerçek GitHub Releases'a istek atmasın ve native
  // güncelleme diyaloğu otomasyonu kilitlemesin.
  if (process.env.CI === 'true') {
    return 'disabled'
  }
  if (!isInstalledNsisApp(process.platform, app.isPackaged, process.env)) {
    return 'disabled'
  }
  try {
    const configPath = join(process.resourcesPath, 'app-update.yml')
    return getUpdateConfigMode(readFileSync(configPath, 'utf8'))
  } catch {
    return 'disabled'
  }
}

function getWindowIconPath(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'nekomusic-icon.png')
    : join(__dirname, '../../build/branding/nekomusic-icon.png')
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    title: 'NekoMusic',
    icon: getWindowIconPath(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      sandbox: true,
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true
    }
  })

  win.on('ready-to-show', () => {
    win.show()
  })

  const devUrl = process.env.ELECTRON_RENDERER_URL
  if (!app.isPackaged && devUrl) {
    void win.loadURL(devUrl)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

const fileSelectionRegistry = new FileSelectionRegistry()

void app.whenReady().then(() => {
  registerFileIpcHandlers(fileSelectionRegistry)
  const queueStore = new QueueStore(join(app.getPath('userData'), 'queue-v1'))
  registerQueueIpcHandlers(queueStore)

  // Development, portable, normal CI paketleri ve CI smoke testleri tarama
  // başlatmaz. İmzasız mod yalnızca ayrılmış release config işaretiyle açılır.
  const updateMode = getAutoUpdaterMode()
  let updateController: ReturnType<typeof createUpdateController> | null = null
  registerUpdateIpcHandlers({
    getState: () => updateController?.getState() ?? createDisabledUpdateState(app.getVersion()),
    checkForUpdates: async () => {
      await updateController?.checkForUpdates()
    },
    requestInstall: () => updateController?.requestInstall() ?? false
  })

  const controller = createUpdateController({
    updater: autoUpdater,
    enabled: updateMode !== 'disabled',
    mode: updateMode,
    currentVersion: app.getVersion(),
    onStateChange: broadcastUpdateState,
    promptForInstall: async (version) => {
      const prompt = getUpdatePromptContent(updateMode, version)
      const { response } = await dialog.showMessageBox({
        type: prompt.type,
        title: prompt.title,
        message: prompt.message,
        detail: prompt.detail,
        buttons: ['Şimdi kur', 'Sonra'],
        defaultId: prompt.defaultId,
        cancelId: 1,
        noLink: true
      })
      return response === 0
    }
  })
  updateController = controller
  createWindow()
  app.once('will-quit', controller.stop)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

// Uygulama kapanışında seçim registry'si temizlenir (sızıntı olmaz).
app.on('will-quit', () => {
  disposeFileIpcSelections(fileSelectionRegistry)
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// Tüm webContents için tek ve merkezi güvenlik uygulaması.
app.on('web-contents-created', (_event, contents) => {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))

  contents.on('will-navigate', (event, url) => {
    if (!isNavigationAllowed(url, { devOrigin: currentDevOrigin() })) {
      event.preventDefault()
    }
  })
})
