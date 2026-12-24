import { app, BrowserWindow, dialog } from 'electron'
import electronUpdater from 'electron-updater'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { isNavigationAllowed } from './navigation-policy'
import { FileSelectionRegistry, disposeFileIpcSelections, registerFileIpcHandlers } from './files'
import { QueueStore, registerQueueIpcHandlers } from './queue-store'
import { isInstalledNsisApp, startUpdateController } from './update-controller'

const { autoUpdater } = electronUpdater

function currentDevOrigin(): string | null {
  if (app.isPackaged) {
    return null
  }
  return process.env.ELECTRON_RENDERER_URL ?? null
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
  createWindow()

  // app-update.yml yalnızca imzalı release config ile üretilir. Development,
  // portable ve imzasız CI paketleri güncelleme taraması başlatmaz.
  const stopUpdateController = startUpdateController({
    updater: autoUpdater,
    enabled: isInstalledNsisApp(process.platform, app.isPackaged, process.env) &&
      existsSync(join(process.resourcesPath, 'app-update.yml')),
    promptForInstall: async (version) => {
      const { response } = await dialog.showMessageBox({
        type: 'info',
        title: 'NekoMusic güncellemesi hazır',
        message: `NekoMusic ${version} indirildi`,
        detail: 'Kurulum için NekoMusic kapanacak ve güncelleme yüklenecek. Şimdi kurmak ister misiniz?',
        buttons: ['Şimdi kur', 'Sonra'],
        defaultId: 0,
        cancelId: 1,
        noLink: true
      })
      return response === 0
    }
  })
  app.once('will-quit', stopUpdateController)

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
