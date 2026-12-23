import { dialog, ipcMain } from 'electron'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

/**
 * Public DTO: renderer'a yalnızca id ve name döner.
 * Absolute path yalnızca main tarafındaki private registry'de tutulur.
 */
export interface SelectedFileDto {
  id: string
  name: string
}

export interface FileSelectionDto {
  id: string
  files: SelectedFileDto[]
  rejected: string[]
}

interface RegistryEntry {
  name: string
  path: string
}

/**
 * Seçim başına allowlist'li kayıt. Renderer yalnızca selectionId + fileId
 * çifti ile kayıtlı dosyaları okuyabilir; keyfi path okuyamaz.
 * release ile seçim kapsamında tüm kayıtlar geçersizleşir.
 */
export class FileSelectionRegistry {
  private readonly selections = new Map<string, Map<string, RegistryEntry>>()

  register(files: { name: string; path: string }[]): FileSelectionDto {
    const selectionId = randomUUID()
    const entries = new Map<string, RegistryEntry>()
    const dtos: SelectedFileDto[] = files.map((file) => {
      const fileId = randomUUID()
      entries.set(fileId, { name: file.name, path: file.path })
      return { id: fileId, name: file.name }
    })
    this.selections.set(selectionId, entries)
    return { id: selectionId, files: dtos, rejected: [] }
  }

  has(selectionId: string): boolean {
    return this.selections.has(selectionId)
  }

  /** Yalnızca allowlist'teki dosya okunabilir; aksi halde null döner. */
  async readFile(selectionId: string, fileId: string): Promise<Uint8Array | null> {
    const entries = this.selections.get(selectionId)
    if (!entries) {
      return null
    }
    const entry = entries.get(fileId)
    if (!entry) {
      return null
    }
    try {
      const buffer = await readFile(entry.path)
      return new Uint8Array(buffer)
    } catch {
      return null
    }
  }

  /** Seçim kapsamındaki tüm kayıtları geçersizleştirir; idempotenttir. */
  release(selectionId: string): void {
    this.selections.delete(selectionId)
  }

  clear(): void {
    this.selections.clear()
  }

  get size(): number {
    return this.selections.size
  }
}

function isMp3(name: string): boolean {
  return name.toLowerCase().endsWith('.mp3')
}

/**
 * Klasör taraması: recursive, deterministic (ada göre tr sıralama) ve
 * symlink takipsiz. MP3 dışı dosyalar sessizce atlanır.
 */
export async function scanFolderForMp3(dir: string): Promise<{ name: string; path: string }[]> {
  const results: { name: string; path: string }[] = []
  await scanDir(dir, results)
  return results
}

async function scanDir(dir: string, results: { name: string; path: string }[]): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true })
  const sorted = [...entries].sort((a, b) => a.name.localeCompare(b.name, 'tr'))

  for (const entry of sorted) {
    const fullPath = join(dir, entry.name)
    if (entry.isSymbolicLink()) {
      continue
    }
    if (entry.isDirectory()) {
      await scanDir(fullPath, results)
    } else if (entry.isFile() && isMp3(entry.name)) {
      results.push({ name: entry.name, path: fullPath })
    }
  }
}

export const NEKO_SELECT_FILES_CHANNEL = 'neko:select-files'
export const NEKO_SELECT_FOLDER_CHANNEL = 'neko:select-folder'
export const NEKO_READ_FILE_CHANNEL = 'neko:read-file'
export const NEKO_RELEASE_SELECTION_CHANNEL = 'neko:release-selection'

export interface FileIpcDeps {
  showDialog: (options: Electron.OpenDialogOptions) => Promise<Electron.OpenDialogReturnValue>
}

let dialogOpen = false

export function registerFileIpcHandlers(registry: FileSelectionRegistry, deps?: FileIpcDeps): void {
  const showDialog = deps?.showDialog ?? ((options: Electron.OpenDialogOptions) => dialog.showOpenDialog(options))

  ipcMain.handle(NEKO_SELECT_FILES_CHANNEL, async (): Promise<FileSelectionDto | null> => {
    if (dialogOpen) {
      return null
    }
    dialogOpen = true
    try {
      const result = await showDialog({
        title: 'MP3 dosyaları seç',
        properties: ['openFile', 'multiSelections'],
        filters: [{ name: 'MP3 dosyaları', extensions: ['mp3'] }]
      })
      if (result.canceled || result.filePaths.length === 0) {
        return null
      }

      const accepted: { name: string; path: string }[] = []
      const rejected: string[] = []
      for (const filePath of result.filePaths) {
        const name = filePath.split(/[\\/]/).pop() ?? filePath
        if (isMp3(name)) {
          accepted.push({ name, path: filePath })
        } else {
          rejected.push(name)
        }
      }
      const selection = registry.register(accepted)
      return { ...selection, rejected }
    } finally {
      dialogOpen = false
    }
  })

  ipcMain.handle(NEKO_SELECT_FOLDER_CHANNEL, async (): Promise<FileSelectionDto | null> => {
    if (dialogOpen) {
      return null
    }
    dialogOpen = true
    try {
      const result = await showDialog({
        title: 'MP3 klasörü seç',
        properties: ['openDirectory']
      })
      if (result.canceled || result.filePaths.length === 0) {
        return null
      }

      const files = await scanFolderForMp3(result.filePaths[0] ?? '')
      return registry.register(files)
    } finally {
      dialogOpen = false
    }
  })

  ipcMain.handle(
    NEKO_READ_FILE_CHANNEL,
    async (_event, payload: { selectionId: string; fileId: string }): Promise<Uint8Array | null> => {
      if (!payload || typeof payload.selectionId !== 'string' || typeof payload.fileId !== 'string') {
        return null
      }
      return registry.readFile(payload.selectionId, payload.fileId)
    }
  )

  ipcMain.handle(NEKO_RELEASE_SELECTION_CHANNEL, async (_event, payload: { selectionId: string }): Promise<boolean> => {
    if (!payload || typeof payload.selectionId !== 'string') {
      return false
    }
    registry.release(payload.selectionId)
    return true
  })
}

export function disposeFileIpcSelections(registry: FileSelectionRegistry): void {
  registry.clear()
}
