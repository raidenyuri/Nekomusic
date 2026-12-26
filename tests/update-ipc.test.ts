import { BrowserWindow, ipcMain } from 'electron'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { broadcastUpdateState, registerUpdateIpcHandlers } from '../src/main/update-ipc'
import {
  NEKO_UPDATE_CHECK_CHANNEL,
  NEKO_UPDATE_GET_STATE_CHANNEL,
  NEKO_UPDATE_INSTALL_CHANNEL,
  NEKO_UPDATE_STATE_CHANNEL,
  type UpdateStateDto
} from '../src/shared/update'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: vi.fn() },
  ipcMain: { handle: vi.fn() }
}))

type Handler = () => unknown

const initialState: UpdateStateDto = {
  mode: 'signed',
  currentVersion: '0.3.0',
  status: 'idle',
  version: null,
  progress: null,
  message: null,
  promptOpen: false
}

describe('update IPC', () => {
  let handlers: Map<string, Handler>

  beforeEach(() => {
    vi.clearAllMocks()
    handlers = new Map()
    ;(ipcMain.handle as unknown as {
      mockImplementation: (fn: (channel: string, handler: Handler) => void) => void
    }).mockImplementation((channel, handler) => {
      handlers.set(channel, handler)
    })
  })

  it('yalnız durum ve sınırlı komut kanallarını kaydeder', async () => {
    let current = initialState
    const deps = {
      getState: vi.fn(() => current),
      checkForUpdates: vi.fn(async () => {
        current = { ...current, status: 'checking' as const, message: 'Kontrol ediliyor' }
      }),
      requestInstall: vi.fn(() => true)
    }
    registerUpdateIpcHandlers(deps)

    expect([...handlers.keys()].sort()).toEqual([
      NEKO_UPDATE_CHECK_CHANNEL,
      NEKO_UPDATE_GET_STATE_CHANNEL,
      NEKO_UPDATE_INSTALL_CHANNEL
    ].sort())
    expect(await handlers.get(NEKO_UPDATE_GET_STATE_CHANNEL)?.()).toEqual(initialState)
    expect(await handlers.get(NEKO_UPDATE_CHECK_CHANNEL)?.()).toMatchObject({ status: 'checking' })
    expect(deps.checkForUpdates).toHaveBeenCalledTimes(1)
    expect(await handlers.get(NEKO_UPDATE_INSTALL_CHANNEL)?.()).toMatchObject({ status: 'checking' })
    expect(deps.requestInstall).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(current)).not.toContain('path')
  })

  it('durum yayınını yalnızca yaşayan pencerelere gönderir', () => {
    const send = vi.fn()
    const liveWindow = {
      isDestroyed: () => false,
      webContents: { isDestroyed: () => false, send }
    }
    const destroyedWindow = {
      isDestroyed: () => true,
      webContents: { isDestroyed: () => true, send: vi.fn() }
    }
    ;(BrowserWindow.getAllWindows as unknown as {
      mockReturnValue: (value: unknown[]) => void
    }).mockReturnValue([liveWindow, destroyedWindow])

    broadcastUpdateState(initialState)

    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith(NEKO_UPDATE_STATE_CHANNEL, initialState)
    expect(destroyedWindow.webContents.send).not.toHaveBeenCalled()
  })
})
