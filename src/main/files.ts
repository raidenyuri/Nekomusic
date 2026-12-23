import { dialog, ipcMain } from 'electron'
import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

export interface SelectedFile {
  id: string
  name: string
  path: string
}

export interface FileSelection {
  id: string
  files: SelectedFile[]
  rejected: string[]
}

interface SelectionRegistry {
  files: Map<string, string>
}

const selections = new Map<string, SelectionRegistry>()

function isMp3(name: string): boolean {
  return name.toLowerCase().endsWith('.mp3')
}

let dialogOpen = false

function toSelection(files: { name: string; path: string }[], rejected: string[]): FileSelection {
  const id = randomUUID()
  const registry: SelectionRegistry = { files: new Map() }
  const selected: SelectedFile[] = files.map((file) => {
    const fileId = randomUUID()
    registry.files.set(fileId, file.path)
    return { id: fileId, name: file.name, path: file.path }
  })
  selections.set(id, registry)
  return { id, files: selected, rejected }
}

async function scanFolderForMp3(dir: string, results: { name: string; path: string }[]): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true })
  // Deterministik sıralama: ada göre; recursive sonuçlar ekleme sırasında stable.
  const sorted = [...entries].sort((a, b) => a.name.localeCompare(b.name, 'tr'))

  for (const entry of sorted) {
    const fullPath = join(dir, entry.name)
    // Symbolic link'ler takip edilmez: döngü ve klasör dışına çıkma riski yok.
    if (entry.isSymbolicLink()) {
      continue
    }
    if (entry.isDirectory()) {
      await scanFolderForMp3(fullPath, results)
    } else if (entry.isFile() && isMp3(entry.name)) {
      results.push({ name: entry.name, path: fullPath })
    }
  }
}

export function registerFileIpcHandlers(): void {
  ipcMain.handle('neko:select-files', async (): Promise<FileSelection | null> => {
    if (dialogOpen) {
      return null
    }
    dialogOpen = true
    try {
      const result = await dialog.showOpenDialog({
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
        // Uzantı kontrolü case-insensitive; MP3 dışları açıkça reddedilir.
        if (isMp3(name)) {
          accepted.push({ name, path: filePath })
        } else {
          rejected.push(name)
        }
      }
      return toSelection(accepted, rejected)
    } finally {
      dialogOpen = false
    }
  })

  ipcMain.handle('neko:select-folder', async (): Promise<FileSelection | null> => {
    if (dialogOpen) {
      return null
    }
    dialogOpen = true
    try {
      const result = await dialog.showOpenDialog({
        title: 'MP3 klasörü seç',
        properties: ['openDirectory']
      })
      if (result.canceled || result.filePaths.length === 0) {
        return null
      }

      const files: { name: string; path: string }[] = []
      // Klasör taraması recursive, deterministic ve symlink'siz.
      // MP3 dışı dosyalar sessizce atlanır.
      const root = result.filePaths[0]
      if (root) {
        const rootStat = await stat(root)
        if (rootStat.isDirectory()) {
          await scanFolderForMp3(root, files)
        }
      }
      return toSelection(files, [])
    } finally {
      dialogOpen = false
    }
  })

  // Scoped okuma: yalnızca allowlist'te kayıtlı seçim + dosya çiftleri
  // okunabilir. Renderer keyfi path vererek okuma yapamaz.
  ipcMain.handle(
    'neko:read-file',
    async (_event, payload: { selectionId: string; fileId: string }): Promise<Uint8Array | null> => {
      if (!payload || typeof payload.selectionId !== 'string' || typeof payload.fileId !== 'string') {
        return null
      }
      const registry = selections.get(payload.selectionId)
      if (!registry) {
        return null
      }
      const filePath = registry.files.get(payload.fileId)
      if (!filePath) {
        return null
      }
      const buffer = await readFile(filePath)
      return new Uint8Array(buffer)
    }
  )
}

export function disposeFileIpcSelections(): void {
  selections.clear()
}
