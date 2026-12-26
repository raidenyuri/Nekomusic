import { BrowserWindow, ipcMain } from 'electron'
import {
  NEKO_UPDATE_CHECK_CHANNEL,
  NEKO_UPDATE_GET_STATE_CHANNEL,
  NEKO_UPDATE_INSTALL_CHANNEL,
  NEKO_UPDATE_STATE_CHANNEL,
  type UpdateStateDto
} from '../shared/update'

export interface UpdateIpcDeps {
  getState: () => UpdateStateDto
  checkForUpdates: () => Promise<void>
  requestInstall: () => boolean
}

/** Renderer'a yalnızca durum DTO'su ve iki sınırlı komut açar. */
export function registerUpdateIpcHandlers(deps: UpdateIpcDeps): void {
  ipcMain.handle(NEKO_UPDATE_GET_STATE_CHANNEL, () => deps.getState())
  ipcMain.handle(NEKO_UPDATE_CHECK_CHANNEL, async () => {
    await deps.checkForUpdates()
    return deps.getState()
  })
  ipcMain.handle(NEKO_UPDATE_INSTALL_CHANNEL, () => {
    deps.requestInstall()
    return deps.getState()
  })
}

export function broadcastUpdateState(state: UpdateStateDto): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (window.isDestroyed() || window.webContents.isDestroyed()) {
      continue
    }
    window.webContents.send(NEKO_UPDATE_STATE_CHANNEL, { ...state })
  }
}
