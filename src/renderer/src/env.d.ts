import type { NekoQueueApi } from '../../shared/queue-persistence'
import type { NekoUpdateApi } from '../../shared/update'

export {}

export interface NekoSelectedFile {
  id: string
  name: string
}

export interface NekoFileSelection {
  id: string
  files: NekoSelectedFile[]
  rejected: string[]
}

export interface NekoFilesApi {
  selectFiles: () => Promise<NekoFileSelection | null>
  selectFolder: () => Promise<NekoFileSelection | null>
  readFile: (selectionId: string, fileId: string) => Promise<Uint8Array | null>
  /** Seçim kapsamını serbest bırakır; sonrasında eski ID'lerle okuma yapılamaz. */
  releaseSelection: (selectionId: string) => Promise<boolean>
}

declare global {
  interface Window {
    neko: Readonly<{
      version: string
      files: NekoFilesApi
      queue: NekoQueueApi
      update?: NekoUpdateApi
    }>
  }
}
