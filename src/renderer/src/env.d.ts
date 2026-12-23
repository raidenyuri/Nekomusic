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
}

declare global {
  interface Window {
    neko: Readonly<{
      version: string
      files: NekoFilesApi
    }>
  }
}
