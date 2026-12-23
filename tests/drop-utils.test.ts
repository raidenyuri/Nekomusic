import { describe, expect, it } from 'vitest'
import { captureDataTransfer, collectDroppedFiles, isMp3FileName, titleFromFileName } from '@renderer/queue/drop-utils'

interface FakeFileEntryLike {
  isFile: boolean
  isDirectory: boolean
  name: string
  file?: (cb: (file: File) => void, err: (error: unknown) => void) => void
  createReader?: () => { readEntries: (cb: (entries: unknown[]) => void, err: (error: unknown) => void) => void }
}

function fakeFileEntry(name: string, content = 'mp3'): FakeFileEntryLike {
  return {
    isFile: true,
    isDirectory: false,
    name,
    file: (cb, err) => {
      try {
        cb(new File([content], name, { type: 'audio/mpeg' }))
      } catch (error) {
        err(error)
      }
    }
  }
}

function fakeDirEntry(name: string, children: FakeFileEntryLike[]): FakeFileEntryLike {
  let readCount = 0
  return {
    isFile: false,
    isDirectory: true,
    name,
    createReader: () => ({
      readEntries: (cb) => {
        readCount += 1
        // İlk çağrıda çocuklar, ikincide boş dizi (API sözleşmesi).
        cb(readCount === 1 ? children : [])
      }
    })
  }
}

function fakeDataTransfer(entries: FakeFileEntryLike[], files: File[] = []): DataTransfer {
  return {
    items: entries.map((entry) => ({
      webkitGetAsEntry: () => entry
    })),
    files
  } as unknown as DataTransfer
}

describe('collectDroppedFiles: köken takibi', () => {
  it('yalnızca TXT içeren klasör: sessizce atlanır, rejected listesi boş kalır', async () => {
    const folder = fakeDirEntry('klasor', [fakeFileEntry('notlar.txt', 'text')])
    const result = await collectDroppedFiles(captureDataTransfer(fakeDataTransfer([folder])))

    expect(result.accepted).toHaveLength(0)
    expect(result.rejected).toEqual([])
  })

  it('top-level TXT ve çok dosyalı klasör birlikte: TXT rejected listesine girer', async () => {
    const txt = fakeFileEntry('okunmayacak.txt', 'text')
    const folder = fakeDirEntry('klasor', [
      fakeFileEntry('bir.mp3'),
      fakeFileEntry('iki.mp3'),
      fakeFileEntry('resim.png', 'png')
    ])
    const result = await collectDroppedFiles(captureDataTransfer(fakeDataTransfer([txt, folder])))

    expect(result.rejected).toEqual(['okunmayacak.txt'])
    expect(result.accepted.map((file) => file.name).sort()).toEqual(['bir.mp3', 'iki.mp3'])
  })

  it('MP3 ve MP3 dışı dosyaların karışık düşürülmesi (top-level)', async () => {
    const result = await collectDroppedFiles(
      captureDataTransfer(fakeDataTransfer([fakeFileEntry('a.mp3'), fakeFileEntry('b.txt', 'text'), fakeFileEntry('c.MP3')]))
    )

    expect(result.accepted.map((file) => file.name)).toEqual(['a.mp3', 'c.MP3'])
    expect(result.rejected).toEqual(['b.txt'])
  })

  it('recursive klasör koleksiyonu deterministic sıralanır', async () => {
    const inner = fakeDirEntry('ic', [fakeFileEntry('z.mp3'), fakeFileEntry('a.mp3')])
    const outer = fakeDirEntry('dis', [fakeFileEntry('m.mp3'), inner])
    const result = await collectDroppedFiles(captureDataTransfer(fakeDataTransfer([outer])))

    // Sıralama: dis altında ada göre — 'ic' klasörü 'm.mp3'ten önce gelir.
    expect(result.accepted.map((file) => file.name)).toEqual(['a.mp3', 'z.mp3', 'm.mp3'])
  })

  it('entry API yoksa dosyalar top-level kabul edilir', async () => {
    const fileA = new File(['x'], 'a.mp3', { type: 'audio/mpeg' })
    const fileB = new File(['x'], 'b.txt', { type: 'text/plain' })
    const result = await collectDroppedFiles(captureDataTransfer({ items: [], files: [fileA, fileB] } as unknown as DataTransfer))

    expect(result.accepted.map((file) => file.name)).toEqual(['a.mp3'])
    expect(result.rejected).toEqual(['b.txt'])
  })

  it('klasör içi MP3 dışı dosya rejected listesine girmez (sessizce atlanır)', async () => {
    const folder = fakeDirEntry('klasor', [fakeFileEntry('a.mp3'), fakeFileEntry('gizli.doc', 'doc')])
    const result = await collectDroppedFiles(captureDataTransfer(fakeDataTransfer([folder])))

    expect(result.accepted.map((file) => file.name)).toEqual(['a.mp3'])
    expect(result.rejected).toEqual([])
  })
})

describe('drop-utils yardımcıları', () => {
  it('isMp3FileName case-insensitive çalışır', () => {
    expect(isMp3FileName('a.mp3')).toBe(true)
    expect(isMp3FileName('A.MP3')).toBe(true)
    expect(isMp3FileName('a.Mp3')).toBe(true)
    expect(isMp3FileName('a.txt')).toBe(false)
    expect(isMp3FileName('mp3')).toBe(false)
  })

  it('titleFromFileName uzantıyı kaldırır', () => {
    expect(titleFromFileName('Sarkı.mp3')).toBe('Sarkı')
    expect(titleFromFileName('SARKI.MP3')).toBe('SARKI')
    expect(titleFromFileName('mp3suz')).toBe('mp3suz')
  })

  it('collectDroppedFiles okuma hatasında fırlatır (App katmanı yakalar)', async () => {
    const broken = {
      isFile: true,
      isDirectory: false,
      name: 'bozuk.mp3',
      file: (_cb: (file: File) => void, err: (error: unknown) => void) => {
        err(new Error('okunamadı'))
      }
    }
    await expect(collectDroppedFiles(captureDataTransfer(fakeDataTransfer([broken])))).rejects.toThrow()
  })
})

describe('Entry API kenar durumları', () => {
  it('entry dönmeyen item ile files fallback kullanılır', async () => {
    const dt = {
      items: [{ webkitGetAsEntry: () => null }],
      files: [new File(['x'], 'fallback.mp3', { type: 'audio/mpeg' })]
    } as unknown as DataTransfer
    const result = await collectDroppedFiles(captureDataTransfer(dt))
    // Entry yok + items boş küme → files fallback çalışır.
    expect(result.accepted.map((file) => file.name)).toEqual(['fallback.mp3'])
  })
})
