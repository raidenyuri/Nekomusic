import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { NekoQueueApi, QueueLoadResult, QueueStateDto, QueueSyncFile } from '../shared/queue-persistence'
import {
  isUpdateStateDto,
  NEKO_UPDATE_CHECK_CHANNEL,
  NEKO_UPDATE_GET_STATE_CHANNEL,
  NEKO_UPDATE_INSTALL_CHANNEL,
  NEKO_UPDATE_STATE_CHANNEL,
  type NekoUpdateApi,
  type UpdateStateDto
} from '../shared/update'

export interface SelectedFileInfo {
  id: string
  name: string
}

export interface FileSelectionDto {
  id: string
  files: SelectedFileInfo[]
  rejected: string[]
}

export interface NekoFilesApi {
  selectFiles: () => Promise<FileSelectionDto | null>
  selectFolder: () => Promise<FileSelectionDto | null>
  readFile: (selectionId: string, fileId: string) => Promise<Uint8Array | null>
  /** Seçim kapsamını serbest bırakır; sonrasında eski ID'lerle okuma yapılamaz. */
  releaseSelection: (selectionId: string) => Promise<boolean>
}

const filesApi: NekoFilesApi = {
  selectFiles: () => ipcRenderer.invoke('neko:select-files') as Promise<FileSelectionDto | null>,
  selectFolder: () => ipcRenderer.invoke('neko:select-folder') as Promise<FileSelectionDto | null>,
  readFile: (selectionId: string, fileId: string) =>
    ipcRenderer.invoke('neko:read-file', { selectionId, fileId }) as Promise<Uint8Array | null>,
  releaseSelection: (selectionId: string) =>
    ipcRenderer.invoke('neko:release-selection', { selectionId }) as Promise<boolean>
}

const queueApi: NekoQueueApi = {
  load: () => ipcRenderer.invoke('neko:queue-load') as Promise<QueueLoadResult>,
  read: (id: string) => ipcRenderer.invoke('neko:queue-read', { id }) as Promise<Uint8Array | null>,
  sync: (state: QueueStateDto, files: QueueSyncFile[]) =>
    ipcRenderer.invoke('neko:queue-sync', { state, files }) as Promise<boolean>,
  clear: () => ipcRenderer.invoke('neko:queue-clear') as Promise<boolean>
}

async function invokeUpdate(channel: string): Promise<UpdateStateDto> {
  const value: unknown = await ipcRenderer.invoke(channel)
  if (!isUpdateStateDto(value)) {
    throw new Error('Geçersiz güncelleme durumu')
  }
  return value
}

const updateApi: NekoUpdateApi = {
  getState: () => invokeUpdate(NEKO_UPDATE_GET_STATE_CHANNEL),
  checkForUpdates: () => invokeUpdate(NEKO_UPDATE_CHECK_CHANNEL),
  installUpdate: () => invokeUpdate(NEKO_UPDATE_INSTALL_CHANNEL),
  subscribe: (listener) => {
    const wrapped = (_event: IpcRendererEvent, value: unknown): void => {
      if (isUpdateStateDto(value)) {
        listener(value)
      }
    }
    ipcRenderer.on(NEKO_UPDATE_STATE_CHANNEL, wrapped)
    return () => {
      ipcRenderer.removeListener(NEKO_UPDATE_STATE_CHANNEL, wrapped)
    }
  }
}

const api = {
  version: 'stage-5',
  files: filesApi,
  queue: queueApi,
  update: updateApi
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('neko', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // contextIsolation kapalıysa hiçbir şey expose edilmez.
}
