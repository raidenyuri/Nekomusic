import { ipcMain } from 'electron'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  createEmptyQueueStateDto,
  isValidQueueItemId,
  parseQueueStateDto,
  type QueueLoadResult,
  type QueueStateDto
} from '../shared/queue-persistence'

const METADATA_VERSION = 1
const MAX_FILE_BYTES = 512 * 1024 * 1024

interface StoredQueueData {
  state: QueueStateDto
  /** Opak kuyruk ID'si → yalnızca items klasörü içindeki rastgele dosya adı. */
  files: Record<string, string>
}

interface StoredQueueJson extends StoredQueueData {
  version: typeof METADATA_VERSION
}

function emptyData(): StoredQueueData {
  return { state: createEmptyQueueStateDto(), files: {} }
}

function cloneState(state: QueueStateDto): QueueStateDto {
  return {
    ...state,
    items: state.items.map((item) => ({ ...item }))
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isErrorWithCode(error: unknown, code: string): boolean {
  return isRecord(error) && error.code === code
}

function isSafeAudioFileName(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.mp3$/.test(value)
}

async function writeAtomic(path: string, data: string | Uint8Array): Promise<void> {
  const temporary = `${path}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, data)
    await rename(temporary, path)
  } finally {
    await rm(temporary, { force: true }).catch(() => undefined)
  }
}

/**
 * Kuyruk meta verisini ve MP3 kopyalarını application userData altında tutar.
 * Renderer hiçbir zaman absolute path veya keyfi dosya okuma/yazma API'si almaz.
 * Tüm mutasyonlar serileştirilir; metadata atomik rename ile güncellenir.
 */
export class QueueStore {
  private readonly directory: string
  private readonly metadataPath: string
  private readonly itemsDirectory: string
  private data: StoredQueueData = emptyData()
  private loaded = false
  private loadError: string | null = null
  private operation: Promise<void> = Promise.resolve()

  constructor(directory: string) {
    this.directory = directory
    this.metadataPath = join(directory, 'queue.json')
    this.itemsDirectory = join(directory, 'items')
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.operation.then(task)
    this.operation = result.then(() => undefined, () => undefined)
    return result
  }

  private async initialize(): Promise<void> {
    if (this.loaded) {
      return
    }
    await mkdir(this.itemsDirectory, { recursive: true })
    try {
      const raw = await readFile(this.metadataPath, 'utf8')
      const parsed: unknown = JSON.parse(raw)
      if (!isRecord(parsed) || parsed.version !== METADATA_VERSION) {
        throw new Error('Desteklenmeyen kuyruk kaydı')
      }
      const state = parseQueueStateDto(parsed.state)
      if (!state || !isRecord(parsed.files)) {
        throw new Error('Geçersiz kuyruk kaydı')
      }
      const files: Record<string, string> = {}
      const itemIds = new Set(state.items.map((item) => item.id))
      for (const [id, fileName] of Object.entries(parsed.files)) {
        if (!itemIds.has(id) || !isSafeAudioFileName(fileName)) {
          throw new Error('Geçersiz kuyruk dosya eşlemesi')
        }
        files[id] = fileName
      }
      if (Object.keys(files).length !== itemIds.size) {
        throw new Error('Eksik kuyruk dosya eşlemesi')
      }
      this.data = { state, files }
    } catch (error) {
      if (isErrorWithCode(error, 'ENOENT')) {
        this.data = emptyData()
      } else {
        this.data = emptyData()
        this.loadError = 'Kuyruk kaydı okunamadı; yeni bir kuyruk başlatıldı. Bozuk kayıt korundu.'
        const corruptPath = join(this.directory, `queue.corrupt-${Date.now()}.json`)
        await rename(this.metadataPath, corruptPath).catch(() => undefined)
      }
    }
    this.loaded = true
  }

  load(): Promise<QueueLoadResult> {
    return this.enqueue(async () => {
      await this.initialize()
      return { state: cloneState(this.data.state), error: this.loadError }
    })
  }

  read(id: unknown): Promise<Uint8Array | null> {
    return this.enqueue(async () => {
      await this.initialize()
      if (!isValidQueueItemId(id)) {
        return null
      }
      const fileName = this.data.files[id]
      if (!fileName) {
        return null
      }
      try {
        const bytes = await readFile(join(this.itemsDirectory, fileName))
        return new Uint8Array(bytes)
      } catch {
        return null
      }
    })
  }

  sync(state: unknown, files: unknown): Promise<boolean> {
    return this.enqueue(async () => {
      await this.initialize()
      const parsed = parseQueueStateDto(state)
      if (!parsed || !Array.isArray(files)) {
        throw new Error('Geçersiz kuyruk güncellemesi')
      }

      const incoming = new Map<string, Uint8Array>()
      const itemIds = new Set(parsed.items.map((item) => item.id))
      for (const candidate of files as unknown[]) {
        if (!isRecord(candidate) || !isValidQueueItemId(candidate.id) || !itemIds.has(candidate.id)) {
          throw new Error('Geçersiz kuyruk dosyası')
        }
        if (incoming.has(candidate.id) || !(candidate.bytes instanceof Uint8Array)) {
          throw new Error('Geçersiz kuyruk dosya byte\'ları')
        }
        const bytes = candidate.bytes
        if (bytes.byteLength === 0 || bytes.byteLength > MAX_FILE_BYTES) {
          throw new Error('Kuyruk dosyası boyut sınırı dışında')
        }
        incoming.set(candidate.id, bytes)
      }

      const previousFiles = this.data.files
      const nextFiles: Record<string, string> = {}
      const createdPaths: string[] = []
      try {
        for (const item of parsed.items) {
          const bytes = incoming.get(item.id)
          if (bytes) {
            const fileName = `${randomUUID()}.mp3`
            const path = join(this.itemsDirectory, fileName)
            await writeAtomic(path, bytes)
            createdPaths.push(path)
            nextFiles[item.id] = fileName
          } else {
            const existing = previousFiles[item.id]
            if (!existing) {
              throw new Error('Yeni kuyruk öğesi için ses verisi gerekli')
            }
            nextFiles[item.id] = existing
          }
        }

        const nextData: StoredQueueData = { state: parsed, files: nextFiles }
        const json: StoredQueueJson = { version: METADATA_VERSION, ...nextData }
        await writeAtomic(this.metadataPath, JSON.stringify(json))
        this.data = nextData
        this.loadError = null
      } catch (error) {
        await Promise.all(createdPaths.map((path) => rm(path, { force: true }).catch(() => undefined)))
        throw error
      }

      const retained = new Set(Object.values(nextFiles))
      const obsolete = Object.values(previousFiles).filter((fileName) => !retained.has(fileName))
      await Promise.all(obsolete.map((fileName) => rm(join(this.itemsDirectory, fileName), { force: true }).catch(() => undefined)))
      return true
    })
  }

  clear(): Promise<boolean> {
    return this.enqueue(async () => {
      await this.initialize()
      const previousFiles = this.data.files
      const nextData = emptyData()
      const json: StoredQueueJson = { version: METADATA_VERSION, ...nextData }
      await writeAtomic(this.metadataPath, JSON.stringify(json))
      this.data = nextData
      this.loadError = null
      await Promise.all(Object.values(previousFiles).map((fileName) =>
        rm(join(this.itemsDirectory, fileName), { force: true }).catch(() => undefined)
      ))
      return true
    })
  }
}

export const NEKO_QUEUE_LOAD_CHANNEL = 'neko:queue-load'
export const NEKO_QUEUE_READ_CHANNEL = 'neko:queue-read'
export const NEKO_QUEUE_SYNC_CHANNEL = 'neko:queue-sync'
export const NEKO_QUEUE_CLEAR_CHANNEL = 'neko:queue-clear'

export function registerQueueIpcHandlers(store: QueueStore): void {
  ipcMain.handle(NEKO_QUEUE_LOAD_CHANNEL, async (): Promise<QueueLoadResult> => store.load())
  ipcMain.handle(NEKO_QUEUE_READ_CHANNEL, async (_event, payload: unknown): Promise<Uint8Array | null> => {
    if (!isRecord(payload)) {
      return null
    }
    return store.read(payload.id)
  })
  ipcMain.handle(NEKO_QUEUE_SYNC_CHANNEL, async (_event, payload: unknown): Promise<boolean> => {
    if (!isRecord(payload)) {
      return false
    }
    return store.sync(payload.state, payload.files)
  })
  ipcMain.handle(NEKO_QUEUE_CLEAR_CHANNEL, async (): Promise<boolean> => store.clear())
}
