import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type JSX
} from 'react'
import type { PlaybackEngine, Track } from './playback/engine'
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
import { captureDataTransfer, collectDroppedFiles, readDroppedFile, titleFromFileName, type CapturedDropData } from './queue/drop-utils'
import { createTrackIdentity } from './library/track-identity'
import {
  getTrackLibraryId,
  isFavorite,
  readFavorites,
  toggleFavorite,
  writeFavorites,
  type FavoriteItem,
  type FavoriteTrack
} from './favorites/favorites'
import Header from './components/Header'
import NowPlayingPanel from './components/NowPlayingPanel'
import QueuePanel from './components/QueuePanel'

export interface AppProps {
  /**
   * Test edilebilirlik için inject edilebilir playback engine; verilmezse
   * hook kendi (owned) engine'ini oluşturur.
   */
  engine?: PlaybackEngine
}

export default function App({ engine: injectedEngine }: AppProps = {}): JSX.Element {
  const {
    state: engineState,
    load: engineLoad,
    togglePlay: engineTogglePlay,
    seek: engineSeek,
    setVolume: engineSetVolume,
    setMuted: engineSetMuted,
    clear: engineClear
  } = usePlaybackEngine(injectedEngine)

  const [queue, setQueueState] = useState<QueueState>(() => createQueueState())
  const [searchQuery, setSearchQuery] = useState('')
  const [summaryError, setSummaryError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [initialFavorites] = useState(() => readFavorites())
  const [favorites, setFavorites] = useState<FavoriteTrack[]>(initialFavorites.favorites)
  const [favoritesSaveError, setFavoritesSaveError] = useState<string | null>(null)
  const [favoritesOnly, setFavoritesOnly] = useState(false)

  const registry = useMemo(() => new ObjectUrlRegistry(), [])
  const favoritesRef = useRef(favorites)

  // Favori değişiklikleri event handler içinde senkron yazılır; effect
  // gecikmesi veya StrictMode çift çalıştırması depolamayı etkilemez.
  const updateFavorites = useCallback((item: FavoriteItem): void => {
    const next = toggleFavorite(favoritesRef.current, item)
    favoritesRef.current = next
    setFavorites(next)
    setFavoritesSaveError(writeFavorites(next))
  }, [])

  // Kuyruk referansı her geçişte senkron güncellenir: async akışlar bir
  // render'ı beklemeden art arda çalışsa bile hep güncel kuyruğu okur.
  const queueRef = useRef(queue)
  const setQueue = useCallback((next: QueueState): void => {
    queueRef.current = next
    setQueueState(next)
  }, [])

  // Ekleme akışları serileştirilir: eşzamanlı eklemeler birbirinin
  // kuyruk güncellemesini ezemez ve yetim object URL oluşmaz.
  const addChainRef = useRef<Promise<void>>(Promise.resolve())

  // Unmount sonrası tamamlanan okumalar yeni object URL oluşturamaz,
  // kuyruğu veya engine'i güncelleyemez.
  const mountedRef = useRef(true)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  /**
   * Ekleme işlemini kuyruğa alır. Yeni zincir ataması await'ten ÖNCE ve
   * senkron yapılır; önceki işlemin rejection'ı sonraki işlemleri
   * engellemez. Dönen promise reddedebilir; çağıran yakalayıp Türkçe
   * mesaj gösterir.
   */
  const enqueueAdd = useCallback((task: () => Promise<void>): Promise<void> => {
    const next = addChainRef.current.then(task)
    // Zincirin kendisi asla reddetmez: sonraki işlemler her zaman çalışır.
    addChainRef.current = next.catch(() => undefined)
    return next
  }, [])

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

  const buildSummaryError = useCallback((rejectedFormats: string[], unreadable: string[]): string | null => {
    const parts: string[] = []
    if (rejectedFormats.length > 0) {
      parts.push(`Şu dosyalar eklenmedi (yalnızca MP3 desteklenir): ${rejectedFormats.join(', ')}`)
    }
    if (unreadable.length > 0) {
      parts.push(`Okunamayan dosyalar: ${unreadable.join(', ')}`)
    }
    return parts.length > 0 ? parts.join(' ') : null
  }, [])

  /** Tek bir dosyayı okunan byte'larla kuyruğa ekler. */
  const appendOne = useCallback(
    async (title: string, bytes: Uint8Array): Promise<void> => {
      // Unmount sonrası tamamlanan okuma: URL oluşturma, kuyruk ve engine
      // güncellemesi yapılmaz.
      if (!mountedRef.current) {
        return
      }
      const libraryId = await createTrackIdentity(bytes)
      // Hash işlemi sırasında da unmount olmuş olabilir.
      if (!mountedRef.current) {
        return
      }
      const id = createQueueItemId()
      const result = addItem(queueRef.current, id, title, libraryId)
      registry.create(id, bytes)
      setQueue(result.state)
      if (result.becameCurrent) {
        // İlk ekleme: otomatik çalmadan yüklenir.
        loadQueueItem(result.becameCurrent, false)
      }
    },
    [loadQueueItem, registry, setQueue]
  )

  const addFromSelection = useCallback(
    async (selection: { id: string; files: { id: string; name: string }[]; rejected: string[] }): Promise<void> => {
      const unreadable: string[] = []
      const releaseErrors: string[] = []
      try {
        // Dosyalar tek tek işlenir: büyük seçimlerin tüm byte'ları aynı anda
        // renderer belleğinde birikmez.
        for (const file of selection.files) {
          try {
            const bytes = await window.neko.files.readFile(selection.id, file.id)
            if (!bytes) {
              unreadable.push(file.name)
              continue
            }
            await appendOne(titleFromFileName(file.name), bytes)
          } catch {
            unreadable.push(file.name)
          }
        }
      } finally {
        // Bütün okumalar tamamlandığında (hata durumlarında da) seçim
        // kapsamı serbest bırakılır; eski ID'lerle tekrar okuma yapılamaz.
        try {
          await window.neko.files.releaseSelection(selection.id)
        } catch {
          releaseErrors.push('Seçim kaydı serbest bırakılamadı.')
        }
      }

      const summary = buildSummaryError(selection.rejected, unreadable)
      setSummaryError(
        summary ? [summary, ...releaseErrors].join(' ') : releaseErrors.join(' ') || null
      )
    },
    [appendOne, buildSummaryError]
  )

  const showAddError = useCallback((): void => {
    setSummaryError('Dosya ekleme işlemi başarısız oldu. Lütfen tekrar deneyin.')
  }, [])

  const handleOpenFiles = useCallback(async (): Promise<void> => {
    if (busy) {
      return
    }
    setBusy(true)
    try {
      let selection: Awaited<ReturnType<typeof window.neko.files.selectFiles>>
      try {
        // Dialog iptali no-op'tir: null döner, kuyruk değişmez, hata üretilmez.
        selection = await window.neko.files.selectFiles()
      } catch {
        showAddError()
        return
      }
      if (!selection) {
        return
      }
      await enqueueAdd(() => addFromSelection(selection)).catch(showAddError)
    } finally {
      setBusy(false)
    }
  }, [addFromSelection, busy, enqueueAdd, showAddError])

  const handleOpenFolder = useCallback(async (): Promise<void> => {
    if (busy) {
      return
    }
    setBusy(true)
    try {
      let selection: Awaited<ReturnType<typeof window.neko.files.selectFolder>>
      try {
        selection = await window.neko.files.selectFolder()
      } catch {
        showAddError()
        return
      }
      if (!selection) {
        return
      }
      await enqueueAdd(() => addFromSelection(selection)).catch(showAddError)
    } finally {
      setBusy(false)
    }
  }, [addFromSelection, busy, enqueueAdd, showAddError])

  const handleDrop = useCallback(
    (event: DragEvent<HTMLElement>): void => {
      event.preventDefault()
      setDragActive(false)

      // DataTransfer, event handler çalışırken (senkron) yakalanır; async
      // okuma ve ekleme işleri bu anlık görüntü üzerinden sıraya alınır.
      const captured: CapturedDropData = captureDataTransfer(event.dataTransfer)

      const run = async (): Promise<void> => {
        const result = await collectDroppedFiles(captured)
        const unreadable: string[] = []

        // Dosyalar tek tek okunur ve eklenir; bir dosya okunamazsa diğerleri
        // eklenmeye devam eder ve mevcut kuyruk korunur.
        for (const dropped of result.accepted) {
          try {
            const bytes = await readDroppedFile(dropped.file)
            await appendOne(titleFromFileName(dropped.name), bytes)
          } catch {
            unreadable.push(dropped.name)
          }
        }

        setSummaryError(buildSummaryError(result.rejected, unreadable))
      }

      void enqueueAdd(run).catch(showAddError)
    },
    [appendOne, buildSummaryError, enqueueAdd, showAddError]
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
    [engineState.status, loadQueueItem, setQueue]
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
    [engineState.status, loadQueueItem, setQueue]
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
    [engineClear, engineState.status, loadQueueItem, registry, setQueue]
  )

  // Parça ended olduğunda sıradaki parça varsa otomatik yüklenir ve çalar;
  // son parçada ended durumunda kalınır (loop yok).
  useEffect(() => {
    if (engineState.status !== 'ended') {
      return
    }
    const result = nextTrack(queueRef.current)
    if (result.nextItem) {
      setQueue(result.state)
      loadQueueItem(result.nextItem, true)
    }
  }, [engineState.status, loadQueueItem, setQueue])

  // Unmount: önce engine temizlenir, sonra kalan tüm object URL'ler
  // (exactly-once) revoke edilir. Injected engine doğrudan temizlenir;
  // owned engine hook'un kendi cleanup'ında destroy edilir.
  useEffect(() => {
    return () => {
      if (injectedEngine) {
        injectedEngine.clear()
      } else {
        engineClear()
      }
      registry.revokeAll()
    }
  }, [engineClear, injectedEngine, registry])

  const favoriteIds = useMemo(
    () => new Set(favorites.map((favorite) => favorite.libraryId)),
    [favorites]
  )
  const visibleItems = useMemo(() => {
    const filtered = filterItems(queue, searchQuery)
    if (!favoritesOnly) {
      return filtered
    }
    return filtered.filter((item) => favoriteIds.has(getTrackLibraryId(item)))
  }, [favoriteIds, favoritesOnly, queue, searchQuery])
  const currentTrack = useMemo(
    () => queue.items.find((item) => item.id === queue.currentId) ?? null,
    [queue]
  )
  const currentIsFavorite = currentTrack ? isFavorite(favorites, currentTrack) : false
  const handleToggleCurrentFavorite = useCallback((): void => {
    if (currentTrack) {
      updateFavorites(currentTrack)
    }
  }, [currentTrack, updateFavorites])
  const handleToggleQueueFavorite = useCallback((id: string): void => {
    const item = queueRef.current.items.find((candidate) => candidate.id === id)
    if (item) {
      updateFavorites(item)
    }
  }, [updateFavorites])
  const handleMuteToggle = useCallback(() => {
    engineSetMuted(!engineState.muted)
  }, [engineSetMuted, engineState.muted])
  const panelError =
    [summaryError, initialFavorites.error, favoritesSaveError].filter((value) => value !== null).join(' ') || null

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
          isFavorite={currentIsFavorite}
          onToggleFavorite={handleToggleCurrentFavorite}
        />
        <QueuePanel
          items={visibleItems}
          totalItems={queue.items.length}
          currentId={queue.currentId}
          query={searchQuery}
          sort={queue.sort}
          busy={busy}
          dragActive={dragActive}
          summaryError={panelError}
          favoriteIds={favoriteIds}
          favoritesOnly={favoritesOnly}
          favoriteCount={favorites.length}
          onToggleFavorite={handleToggleQueueFavorite}
          onFavoritesOnlyChange={setFavoritesOnly}
          onQueryChange={setSearchQuery}
          onSortChange={(sort: SortMode) => setQueue(sortItems(queueRef.current, sort))}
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
