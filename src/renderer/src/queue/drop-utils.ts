/**
 * Sürükle-bırak verisinden dosyaları toplar. Hem tek dosyalar hem klasörler
 * (DataTransferItem.webkitGetAsEntry ile recursive) desteklenir.
 * Klasör içindeki MP3 dışı dosyalar sessizce atlanır; klasör dışındaki
 * (top-level) MP3 dışı dosyalar reddedilir.
 */

interface DroppedFile {
  name: string
  file: File
}

function isMp3Name(name: string): boolean {
  return name.toLowerCase().endsWith('.mp3')
}

function readEntriesAll(directory: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    const all: FileSystemEntry[] = []
    const readBatch = (): void => {
      directory.readEntries((batch) => {
        if (batch.length === 0) {
          resolve(all)
          return
        }
        all.push(...batch)
        readBatch()
      }, reject)
    }
    readBatch()
  })
}

async function collectFromEntry(entry: FileSystemEntry, files: DroppedFile[]): Promise<void> {
  if (entry.isFile) {
    const fileEntry = entry as FileSystemFileEntry
    await new Promise<void>((resolve, reject) => {
      fileEntry.file((file) => {
        files.push({ name: file.name, file })
        resolve()
      }, reject)
    })
    return
  }
  if (entry.isDirectory) {
    const reader = (entry as unknown as { createReader: () => FileSystemDirectoryReader }).createReader()
    const entries = await readEntriesAll(reader)
    // Deterministik sıralama.
    const sorted = [...entries].sort((a, b) => a.name.localeCompare(b.name, 'tr'))
    for (const child of sorted) {
      await collectFromEntry(child, files)
    }
  }
}

export interface DropResult {
  accepted: DroppedFile[]
  /** Top-level (klasör dışı) MP3 dışı dosya adları. */
  rejected: string[]
}

export async function collectDroppedFiles(dataTransfer: DataTransfer): Promise<DropResult> {
  const all: DroppedFile[] = []
  const entries: FileSystemEntry[] = []

  if (dataTransfer.items && dataTransfer.items.length > 0) {
    for (const item of Array.from(dataTransfer.items)) {
      const entry = item.webkitGetAsEntry()
      if (entry) {
        entries.push(entry)
      }
    }
  }

  if (entries.length > 0) {
    for (const entry of entries) {
      await collectFromEntry(entry, all)
    }
  } else if (dataTransfer.files) {
    for (const file of Array.from(dataTransfer.files)) {
      all.push({ name: file.name, file })
    }
  }

  const accepted: DroppedFile[] = []
  const rejected: string[] = []
  for (const dropped of all) {
    if (isMp3Name(dropped.name)) {
      accepted.push(dropped)
    } else if (entries.length > 0 && all.length === entries.length) {
      // Yalnızca top-level dosyalar açıkça reddedilir; klasör içi dosyalar
      // zaten toplanırken atlanır.
      rejected.push(dropped.name)
    }
  }

  return { accepted, rejected }
}

export async function readDroppedFile(file: File): Promise<Uint8Array> {
  const buffer = await file.arrayBuffer()
  return new Uint8Array(buffer)
}

export function isMp3FileName(name: string): boolean {
  return isMp3Name(name)
}

export function titleFromFileName(name: string): string {
  const withoutExt = name.replace(/\.mp3$/i, '')
  return withoutExt || name
}
