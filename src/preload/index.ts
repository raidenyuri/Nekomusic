import { contextBridge, ipcRenderer } from 'electron'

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

const api = {
  version: 'stage-4',
  files: filesApi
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
