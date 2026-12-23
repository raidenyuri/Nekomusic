/**
 * Sürükle-bırak verisinden dosyaları toplar. Hem tek dosyalar hem klasörler
 * (DataTransferItem.webkitGetAsEntry ile recursive) desteklenir.
 *
 * Köken kuralları:
 * - Top-level MP3 dosyalar kabul edilir.
 * - Top-level MP3 dışı dosyalar rejected listesine açıkça girer.
 * - Klasör içi MP3 dosyalar kabul edilir.
 * - Klasör içi MP3 dışı dosyalar sessizce atlanır (rejected listesine girmez).
 */

interface DroppedFile {
  name: string
  file: File
}

interface TrackedFile extends DroppedFile {
  /** true: kullanıcı tarafından doğrudan düşürülen dosya; false: klasör içi. */
  topLevel: boolean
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

async function collectFromFileEntry(entry: FileSystemFileEntry, tracked: TrackedFile[]): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    entry.file((file) => {
      tracked.push({ name: file.name, file, topLevel: false })
      resolve()
    }, reject)
  })
}

async function collectFromDirectoryEntry(entry: FileSystemDirectoryEntry, tracked: TrackedFile[]): Promise<void> {
  const reader = entry.createReader()
  const entries = await readEntriesAll(reader)
  // Deterministik sıralama.
  const sorted = [...entries].sort((a, b) => a.name.localeCompare(b.name, 'tr'))
  for (const child of sorted) {
    await collectFromEntry(child, tracked)
  }
}

async function collectFromEntry(entry: FileSystemEntry, tracked: TrackedFile[]): Promise<void> {
  if (entry.isFile) {
    await collectFromFileEntry(entry as FileSystemFileEntry, tracked)
    return
  }
  if (entry.isDirectory) {
    await collectFromDirectoryEntry(entry as FileSystemDirectoryEntry, tracked)
  }
}

export interface DropResult {
  accepted: DroppedFile[]
  /** Top-level (klasör içi olmayan) MP3 dışı dosya adları. */
  rejected: string[]
}

/**
 * Drop verisini event handler çalışırken (senkron) yakalar.
 * DataTransfer nesnesi dispatch sonrasında geçersizleşebileceği için
 * entry ve File referansları burada toplanır; async işler bu anlık görüntü
 * üzerinden yürür.
 */
export interface CapturedDropData {
  entries: FileSystemEntry[]
  files: File[]
}

export function captureDataTransfer(dataTransfer: DataTransfer): CapturedDropData {
  const entries: FileSystemEntry[] = []
  const files: File[] = []

  if (dataTransfer.items && dataTransfer.items.length > 0) {
    for (const item of Array.from(dataTransfer.items)) {
      const entry = item.webkitGetAsEntry()
      if (entry) {
        entries.push(entry)
      }
    }
  }
  if (dataTransfer.files) {
    for (const file of Array.from(dataTransfer.files)) {
      files.push(file)
    }
  }
  return { entries, files }
}

export async function collectDroppedFiles(captured: CapturedDropData): Promise<DropResult> {
  const tracked: TrackedFile[] = []
  const entries = captured.entries

  if (entries.length > 0) {
    for (const entry of entries) {
      // Top-level girişlerin kökeni açıkça işaretlenir.
      if (entry.isFile) {
        await new Promise<void>((resolve, reject) => {
          ;(entry as FileSystemFileEntry).file((file) => {
            tracked.push({ name: file.name, file, topLevel: true })
            resolve()
          }, reject)
        })
      } else {
        await collectFromEntry(entry, tracked)
      }
    }
  } else if (captured.files.length > 0) {
    // Entry API'si yoksa tüm dosyalar top-level kabul edilir.
    for (const file of captured.files) {
      tracked.push({ name: file.name, file, topLevel: true })
    }
  }

  const accepted: DroppedFile[] = []
  const rejected: string[] = []
  for (const dropped of tracked) {
    if (isMp3Name(dropped.name)) {
      accepted.push({ name: dropped.name, file: dropped.file })
    } else if (dropped.topLevel) {
      rejected.push(dropped.name)
    }
    // Klasör içi MP3 dışı dosyalar sessizce atlanır.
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
