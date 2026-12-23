import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ipcMain } from 'electron'
import { FileSelectionRegistry, registerFileIpcHandlers, scanFolderForMp3 } from '../src/main/files'

vi.mock('electron', () => ({
  dialog: { showOpenDialog: vi.fn() },
  ipcMain: { handle: vi.fn() }
}))

type Handler = (event: unknown, payload?: unknown) => Promise<unknown>

describe('FileSelectionRegistry', () => {
  it('register DTO yalnızca id ve name içerir; path sızması yok', () => {
    const registry = new FileSelectionRegistry()
    const dto = registry.register([{ name: 'a.mp3', path: '/gizli/klasor/a.mp3' }])

    expect(dto.files[0]).toEqual({ id: dto.files[0]?.id, name: 'a.mp3' })
    expect(JSON.stringify(dto)).not.toContain('/gizli')
    expect(JSON.stringify(dto)).not.toContain('path')
  })

  it('allowlist dışı okuma reddedilir', async () => {
    const registry = new FileSelectionRegistry()
    const dto = registry.register([{ name: 'a.mp3', path: '/biryer/a.mp3' }])
    const file = dto.files[0]

    expect(await registry.readFile('gecersiz-selection', file?.id ?? '')).toBeNull()
    expect(await registry.readFile(dto.id, 'gecersiz-file')).toBeNull()
    expect(await registry.readFile(dto.id, '')).toBeNull()
  })

  it("release sonrası eski ID'ler ile okuma yapılamaz; release idempotenttir", async () => {
    const registry = new FileSelectionRegistry()
    const dto = registry.register([{ name: 'a.mp3', path: '/biryer/a.mp3' }])
    const fileId = dto.files[0]?.id ?? ''

    registry.release(dto.id)
    registry.release(dto.id)
    expect(registry.has(dto.id)).toBe(false)
    expect(await registry.readFile(dto.id, fileId)).toBeNull()
  })

  it('okunamayan dosya null döner (hata fırlamaz)', async () => {
    const registry = new FileSelectionRegistry()
    const dto = registry.register([{ name: 'bozuk.mp3', path: '/boyle/bir/dosya/yok.mp3' }])
    const fileId = dto.files[0]?.id ?? ''
    expect(await registry.readFile(dto.id, fileId)).toBeNull()
  })

  it('clear tüm kayıtları temizler', () => {
    const registry = new FileSelectionRegistry()
    registry.register([{ name: 'a.mp3', path: '/a.mp3' }])
    expect(registry.size).toBe(1)
    registry.clear()
    expect(registry.size).toBe(0)
  })
})

describe('registerFileIpcHandlers', () => {
  let registry: FileSelectionRegistry
  let handlers: Map<string, Handler>
  let showDialog: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.clearAllMocks()
    registry = new FileSelectionRegistry()
    handlers = new Map()
    ;(ipcMain.handle as unknown as { mockImplementation: (fn: (channel: string, handler: Handler) => void) => void }).mockImplementation((channel: string, handler: Handler) => {
      handlers.set(channel, handler)
    })
    showDialog = vi.fn(async () => ({ canceled: true, filePaths: [] }))
    registerFileIpcHandlers(registry, {
      showDialog: showDialog as unknown as (options: never) => Promise<never>
    } as never)
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('select-files: iptal null döner', async () => {
    showDialog.mockResolvedValue({ canceled: true, filePaths: [] })
    const result = await handlers.get('neko:select-files')?.(null)
    expect(result).toBeNull()
  })

  it('select-files: MP3 dışı dosya rejected listesine girer, MP3 dosya path olmadan döner', async () => {
    showDialog.mockResolvedValue({
      canceled: false,
      filePaths: ['C:/muzik/ahmet.mp3', 'C:/muzik/notlar.txt']
    })
    const result = (await handlers.get('neko:select-files')?.(null)) as {
      id: string
      files: { id: string; name: string }[]
      rejected: string[]
    }

    expect(result.rejected).toEqual(['notlar.txt'])
    expect(result.files).toHaveLength(1)
    expect(result.files[0]?.name).toBe('ahmet.mp3')
    expect(JSON.stringify(result)).not.toContain('C:')
    expect(JSON.stringify(result)).not.toContain('path')
  })

  it("read-file: allowlist'li okuma çalışır, release sonrası geçersizleşir", async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'neko-test-'))
    const filePath = join(tempDir, 'ses.mp3')
    writeFileSync(filePath, Buffer.from([1, 2, 3]))

    try {
      showDialog.mockResolvedValue({ canceled: false, filePaths: [filePath] })
      const selection = (await handlers.get('neko:select-files')?.(null)) as {
        id: string
        files: { id: string; name: string }[]
      }
      const fileId = selection.files[0]?.id ?? ''

      const bytes = (await handlers.get('neko:read-file')?.(null, {
        selectionId: selection.id,
        fileId
      })) as Uint8Array
      expect([...bytes]).toEqual([1, 2, 3])

      await handlers.get('neko:release-selection')?.(null, { selectionId: selection.id })
      const afterRelease = await handlers.get('neko:read-file')?.(null, {
        selectionId: selection.id,
        fileId
      })
      expect(afterRelease).toBeNull()
    } finally {
      rmSync(tempDir, { recursive: true, force: true })
    }
  })

  it('read-file: geçersiz payload null döner', async () => {
    expect(await handlers.get('neko:read-file')?.(null, null)).toBeNull()
    expect(await handlers.get('neko:read-file')?.(null, { selectionId: 1, fileId: 2 })).toBeNull()
  })
})

describe('scanFolderForMp3', () => {
  let tempDir: string

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'neko-scan-'))
  })

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('recursive tarar, deterministic sıralar, MP3 filtreler ve symlink atlar', async () => {
    writeFileSync(join(tempDir, 'b.mp3'), 'x')
    writeFileSync(join(tempDir, 'a.mp3'), 'x')
    writeFileSync(join(tempDir, 'notlar.txt'), 'x')
    const sub = join(tempDir, 'sub')
    mkdirSync(sub)
    writeFileSync(join(sub, 'd.mp3'), 'x')
    writeFileSync(join(sub, 'c.mp3'), 'x')
    writeFileSync(join(sub, 'resim.png'), 'x')
    const deep = join(sub, 'deep')
    mkdirSync(deep)
    writeFileSync(join(deep, 'e.mp3'), 'x')

    // Symlink'ler takip edilmez.
    symlinkSync(join(tempDir, 'a.mp3'), join(tempDir, 'link.mp3'))
    const linkedDir = join(tempDir, 'linkdir')
    symlinkSync(sub, linkedDir)

    const results = await scanFolderForMp3(tempDir)
    expect(results.map((file) => file.name)).toEqual(['a.mp3', 'b.mp3', 'c.mp3', 'd.mp3', 'e.mp3'])
    // Symlink'e bağlı dosyalar taranmadı:
    expect(results).toHaveLength(5)
  })
})
