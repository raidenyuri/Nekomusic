import { contextBridge, ipcRenderer } from 'electron'
import type { NekoQueueApi, QueueLoadResult, QueueStateDto, QueueSyncFile } from '../shared/queue-persistence'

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

const api = {
  version: 'stage-5',
  files: filesApi,
  queue: queueApi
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
