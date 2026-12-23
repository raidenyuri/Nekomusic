import { useCallback, useEffect, useMemo, useRef, useState, type JSX, type DragEvent } from 'react'
import type { Track } from './playback/engine'
import { usePlaybackEngine } from './playback/usePlaybackEngine'
import {
  addItem,
  canGoNext,
  canGoPrevious,
  createQueueItemId,
  createQueueState,
  filterItems,
  nextTrack,
  previousTrack,
  removeItem,
  selectItem,
  sortItems,
  type QueueItem,
  type QueueState,
  type SortMode
} from './queue/queue'
import { ObjectUrlRegistry } from './queue/object-urls'
import { collectDroppedFiles, readDroppedFile, titleFromFileName } from './queue/drop-utils'
import Header from './components/Header'
import NowPlayingPanel from './components/NowPlayingPanel'
import QueuePanel from './components/QueuePanel'

interface AcceptedFileInput {
  title: string
  bytes: Uint8Array
}

export default function App(): JSX.Element {
  const [queue, setQueue] = useState<QueueState>(() => createQueueState())
  const [searchQuery, setSearchQuery] = useState('')
  const [summaryError, setSummaryError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [dragActive, setDragActive] = useState(false)

  const {
    state: engineState,
    load: engineLoad,
    togglePlay: engineTogglePlay,
    seek: engineSeek,
    setVolume: engineSetVolume,
    setMuted: engineSetMuted,
    clear: engineClear
  } = usePlaybackEngine()
  const registry = useMemo(() => new ObjectUrlRegistry(), [])
  // Render sırasında ref güncellenmez; commit sonrası senkronize edilir.
  const queueRef = useRef(queue)
  useEffect(() => {
    queueRef.current = queue
  }, [queue])


  const loadQueueItem = useCallback(
    (item: QueueItem, autoplay: boolean): void => {
      const url = registry.getUrl(item.id)
      if (!url) {
        return
      }
      const track: Track = { id: item.id, title: item.title, src: url }
      engineLoad(track, { autoplay })
    },
    [engineLoad, registry]
  )

  const appendFiles = useCallback(
    (accepted: AcceptedFileInput[], rejectedNames: string[]): void => {
      const rejectedMessage =
        rejectedNames.length > 0
          ? `Şu dosyalar eklenmedi (yalnızca MP3 desteklenir): ${rejectedNames.join(', ')}`
          : null

      // Functional updater yerine doğrudan hesaplama: updater StrictMode'da
      // çift çağrılabilir; ID üretimi ve URL oluşturma yan etkileri
      // updater dışında, tam olarak bir kez yapılır.
      const added: { item: QueueItem; autoplay: boolean }[] = []
      let working = queueRef.current
      for (const file of accepted) {
        const id = createQueueItemId()
        const result = addItem(working, id, file.title)
        working = result.state
        registry.create(id, file.bytes)
        if (result.becameCurrent) {
          added.push({ item: result.becameCurrent, autoplay: false })
        }
      }
      setQueue(working)

      for (const entry of added) {
        loadQueueItem(entry.item, entry.autoplay)
      }

      setSummaryError(rejectedMessage)
    },
    [loadQueueItem, registry]
  )

  const addFromSelection = useCallback(
    async (selection: { id: string; files: { id: string; name: string }[]; rejected: string[] } | null): Promise<void> => {
      if (!selection) {
        return
      }

      const accepted: AcceptedFileInput[] = []
      const failed: string[] = []

      for (const file of selection.files) {
        try {
          const bytes = await window.neko.files.readFile(selection.id, file.id)
          if (!bytes) {
            failed.push(file.name)
            continue
          }
          accepted.push({ title: titleFromFileName(file.name), bytes })
        } catch {
          failed.push(file.name)
        }
      }

      // Kısmi okuma hatası: başarılı dosyalar eklenir, mevcut kuyruk korunur.
      appendFiles(accepted, [...selection.rejected, ...failed])
    },
    [appendFiles]
  )

  const handleOpenFiles = useCallback(async (): Promise<void> => {
    if (busy) {
      return
    }
    setBusy(true)
    try {
      // Dialog iptali no-op'tir: null döner, kuyruk değişmez, hata üretilmez.
      const selection = await window.neko.files.selectFiles()
      await addFromSelection(selection)
    } finally {
      setBusy(false)
    }
  }, [addFromSelection, busy])

  const handleOpenFolder = useCallback(async (): Promise<void> => {
    if (busy) {
      return
    }
    setBusy(true)
    try {
      const selection = await window.neko.files.selectFolder()
      await addFromSelection(selection)
    } finally {
      setBusy(false)
    }
  }, [addFromSelection, busy])

  const handleDrop = useCallback(
    async (event: DragEvent<HTMLElement>): Promise<void> => {
      event.preventDefault()
      setDragActive(false)
      const result = await collectDroppedFiles(event.dataTransfer)
      const accepted: AcceptedFileInput[] = []
      for (const dropped of result.accepted) {
        const bytes = await readDroppedFile(dropped.file)
        accepted.push({ title: titleFromFileName(dropped.name), bytes })
      }
      appendFiles(accepted, result.rejected)
    },
    [appendFiles]
  )

  const stepTo = useCallback(
    (result: { state: QueueState; nextItem: QueueItem | null }): void => {
      if (!result.nextItem) {
        return
      }
      setQueue(result.state)
      const wasPlaying = engineState.status === 'playing'
      loadQueueItem(result.nextItem, wasPlaying)
    },
    [engineState.status, loadQueueItem]
  )

  const handleNext = useCallback((): void => {
    stepTo(nextTrack(queueRef.current))
  }, [stepTo])

  const handlePrevious = useCallback((): void => {
    stepTo(previousTrack(queueRef.current))
  }, [stepTo])

  const handleSelectItem = useCallback(
    (id: string): void => {
      const next = selectItem(queueRef.current, id)
      setQueue(next)
      const item = next.items.find((candidate) => candidate.id === id)
      if (item) {
        const wasPlaying = engineState.status === 'playing'
        loadQueueItem(item, wasPlaying)
      }
    },
    [engineState.status, loadQueueItem]
  )

  const handleRemoveItem = useCallback(
    (id: string): void => {
      const isCurrent = queueRef.current.currentId === id
      const wasPlaying = engineState.status === 'playing'
      const result = removeItem(queueRef.current, id)

      if (isCurrent) {
        // Önce engine eski src'den clear ile ayrılır, sonra URL revoke edilir.
        engineClear()
      }
      registry.revoke(id)

      setQueue(result.state)
      if (result.newCurrent) {
        loadQueueItem(result.newCurrent, isCurrent ? wasPlaying : false)
      }
    },
    [engineClear, engineState.status, loadQueueItem, registry]
  )

  // Parça ended olduğunda sıradaki parça varsa otomatik yüklenir ve çalar;
  // son parçada ended durumunda kalınır.
  useEffect(() => {
    if (engineState.status !== 'ended') {
      return
    }
    const result = nextTrack(queueRef.current)
    if (result.nextItem) {
      setQueue(result.state)
      loadQueueItem(result.nextItem, true)
    }
  }, [engineState.status, loadQueueItem])

  // Unmount: önce engine temizlenir, sonra kalan tüm object URL'ler
  // (exactly-once) revoke edilir.
  useEffect(() => {
    return () => {
      engineClear()
      registry.revokeAll()
    }
  }, [engineClear, registry])

  const visibleItems = useMemo(() => filterItems(queue, searchQuery), [queue, searchQuery])
  const currentTrack = useMemo(() => queue.items.find((item) => item.id === queue.currentId) ?? null, [queue])
  const handleMuteToggle = useCallback(() => {
    engineSetMuted(!engineState.muted)
  }, [engineSetMuted, engineState.muted])

  return (
    <div className="app">
      <Header onOpenFiles={handleOpenFiles} onOpenFolder={handleOpenFolder} busy={busy} />
      <main className="content">
        <NowPlayingPanel
          track={currentTrack}
          playback={engineState}
          onTogglePlay={engineTogglePlay}
          onSeek={engineSeek}
          onVolumeChange={engineSetVolume}
          onMuteToggle={handleMuteToggle}
          onPrevious={handlePrevious}
          onNext={handleNext}
          canGoPrevious={canGoPrevious(queue)}
          canGoNext={canGoNext(queue)}
        />
        <QueuePanel
          items={visibleItems}
          totalItems={queue.items.length}
          currentId={queue.currentId}
          query={searchQuery}
          sort={queue.sort}
          busy={busy}
          dragActive={dragActive}
          summaryError={summaryError}
          onQueryChange={setSearchQuery}
          onSortChange={(sort: SortMode) => setQueue((prev) => sortItems(prev, sort))}
          onSelectItem={handleSelectItem}
          onRemoveItem={handleRemoveItem}
          onDragOver={(event) => {
            event.preventDefault()
            setDragActive(true)
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
        />
      </main>
    </div>
  )
}
