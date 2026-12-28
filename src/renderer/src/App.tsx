import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type DragEvent,
  type JSX
} from 'react'
import { canSeekPlayback } from './playback/engine'
import type { PlaybackEngine, Track } from './playback/engine'
import { ShuffleOrder } from './playback/playback-modes'
import { resolveShortcutAction } from './shortcuts/shortcuts'
import { parseQueueStateDto } from '../../shared/queue-persistence'
import { usePlaybackEngine } from './playback/usePlaybackEngine'
import {
  addItem,
  addItemsToQueue,
  canGoNext,
  canGoPrevious,
  createQueueItemId,
  createQueueState,
  ensureItemInQueue,
  getQueueItems,
  moveItemBy,
  nextTrack,
  previousTrack,
  removeFromQueue,
  replaceQueueItems,
  selectItem,
  sortItems,
  type QueueItem,
  type QueueState
} from './queue/queue'
import { ObjectUrlRegistry } from './queue/object-urls'
import { CoverUrlRegistry } from './cover/cover-url-registry'
import { extractCoverArt } from './cover/id3-cover'
import { describeQueueChange, type QueueFeedbackContent } from './queue/queue-feedback'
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
import {
  addPlaylist,
  createPlaylistId,
  deletePlaylist,
  readPlaylists,
  renamePlaylist,
  togglePlaylistTrack,
  writePlaylists,
  type Playlist
} from './playlists/playlists'
import {
  createStatisticsStore,
  readStatistics,
  type PlaybackSample
} from './statistics/statistics'
import {
  nextRepeatMode,
  readSettings,
  writeSettings,
  type AppearanceSettingsPatch,
  type RepeatMode,
  type AccentId
} from './settings/settings'
import Header from './components/Header'
import NowPlayingPanel from './components/NowPlayingPanel'
import QueuePanel, { type QueueFeedback } from './components/QueuePanel'
import HelpDialog from './components/HelpDialog'
import SettingsDialog from './components/SettingsDialog'
import type { CollectionKind } from './components/CollectionDetail'

export interface AppProps {
  /**
   * Test edilebilirlik için inject edilebilir playback engine; verilmezse
   * hook kendi (owned) engine'ini oluşturur.
   */
  engine?: PlaybackEngine
}

function findLibraryItem(items: readonly QueueItem[], libraryId: string): QueueItem | undefined {
  return items.find((item) => item.inQueue !== false && getTrackLibraryId(item) === libraryId)
    ?? items.find((item) => getTrackLibraryId(item) === libraryId)
}

function resolveLibraryItems(items: readonly QueueItem[], libraryIds: readonly string[]): { items: QueueItem[]; missing: number } {
  const resolved: QueueItem[] = []
  const seen = new Set<string>()
  let missing = 0
  for (const libraryId of libraryIds) {
    if (seen.has(libraryId)) {
      continue
    }
    seen.add(libraryId)
    const item = findLibraryItem(items, libraryId)
    if (item) {
      resolved.push(item)
    } else {
      missing += 1
    }
  }
  return { items: resolved, missing }
}

function createCoverUrl(registry: CoverUrlRegistry, itemId: string, bytes: Uint8Array): string | null {
  try {
    const cover = extractCoverArt(bytes)
    return cover ? registry.create(itemId, cover) : null
  } catch {
    // Kapak hatası ses eklemeyi veya restore'u asla engellemez.
    return null
  }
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
  const [queueRestoreError, setQueueRestoreError] = useState<string | null>(null)
  const [queueSaveError, setQueueSaveError] = useState<string | null>(null)
  const [queueFeedback, setQueueFeedback] = useState<QueueFeedback | null>(null)
  const [initialSettings] = useState(() => readSettings())
  const [accent, setAccent] = useState<AccentId>(initialSettings.settings.accent)
  const [density, setDensity] = useState(initialSettings.settings.density)
  const [layout, setLayout] = useState(initialSettings.settings.layout)
  const [motion, setMotion] = useState(initialSettings.settings.motion)
  const [shuffle, setShuffle] = useState(initialSettings.settings.shuffle)
  const [repeat, setRepeat] = useState<RepeatMode>(initialSettings.settings.repeat)
  const [settingsSaveError, setSettingsSaveError] = useState<string | null>(null)
  const [summaryError, setSummaryError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [playerExpanded, setPlayerExpanded] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [initialFavorites] = useState(() => readFavorites())
  const [favorites, setFavorites] = useState<FavoriteTrack[]>(initialFavorites.favorites)
  const [favoritesSaveError, setFavoritesSaveError] = useState<string | null>(null)
  const [initialPlaylists] = useState(() => readPlaylists())
  const [playlists, setPlaylists] = useState<Playlist[]>(initialPlaylists.playlists)
  const [playlistsSaveError, setPlaylistsSaveError] = useState<string | null>(null)
  const [playlistActionError, setPlaylistActionError] = useState<string | null>(null)
  const [openCollection, setOpenCollection] = useState<CollectionKind | null>(null)
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null)
  const [statisticsStore] = useState(() => createStatisticsStore(readStatistics()))
  const statisticsSnapshot = useSyncExternalStore(
    statisticsStore.subscribe,
    statisticsStore.getSnapshot,
    statisticsStore.getSnapshot
  )
  const handlePlayerExpandedChange = useCallback((next: boolean): void => {
    setPlayerExpanded(next)
  }, [])

  const registry = useMemo(() => new ObjectUrlRegistry(), [])
  const coverRegistry = useMemo(() => new CoverUrlRegistry(), [])
  const shuffleOrder = useMemo(() => new ShuffleOrder(), [])
  const favoritesRef = useRef(favorites)
  const playlistsRef = useRef(playlists)
  const settingsRef = useRef(initialSettings.settings)
  const engineStateRef = useRef(engineState)
  const busyRef = useRef(busy)
  const helpOpenRef = useRef(helpOpen)
  const settingsOpenRef = useRef(settingsOpen)
  const shuffleRef = useRef(shuffle)
  const repeatRef = useRef(repeat)

  // Klavye dinleyicisi timeupdate sırasında yeniden bağlanmaz; en güncel
  // playback, dialog ve mod durumunu bu referanslardan okur.
  useEffect(() => {
    engineStateRef.current = engineState
    busyRef.current = busy
    helpOpenRef.current = helpOpen
    settingsOpenRef.current = settingsOpen
    shuffleRef.current = shuffle
    repeatRef.current = repeat
  }, [busy, engineState, helpOpen, repeat, settingsOpen, shuffle])

  // Accent ve görünüm boyamadan önce uygulanır; kayıtlı tercihler açılışta flash oluşturmaz.
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.accent = accent
    root.dataset.density = density
    root.dataset.layout = layout
    root.dataset.motion = motion
    root.style.colorScheme = 'dark'
    return () => {
      delete root.dataset.accent
      delete root.dataset.density
      delete root.dataset.layout
      delete root.dataset.motion
      root.style.colorScheme = ''
    }
  }, [accent, density, layout, motion])

  // Kayıtlı ses ayarları yalnızca açılışta engine'e uygulanır; bu effect
  // varsayılanları kullanıcının kaydının üzerine yazmaz.
  useEffect(() => {
    engineSetVolume(initialSettings.settings.volume)
    engineSetMuted(initialSettings.settings.muted)
  }, [engineSetMuted, engineSetVolume, initialSettings.settings])

  // Favori değişiklikleri event handler içinde senkron yazılır; effect
  // gecikmesi veya StrictMode çift çalıştırması depolamayı etkilemez.
  const updateFavorites = useCallback((item: FavoriteItem): void => {
    const next = toggleFavorite(favoritesRef.current, item)
    favoritesRef.current = next
    setFavorites(next)
    setFavoritesSaveError(writeFavorites(next))
  }, [])

  const applyPlaylistMutation = useCallback((mutation: (current: Playlist[]) => Playlist[]): boolean => {
    try {
      const next = mutation(playlistsRef.current)
      playlistsRef.current = next
      setPlaylists(next)
      setPlaylistsSaveError(writePlaylists(next))
      setPlaylistActionError(null)
      return true
    } catch (error) {
      setPlaylistActionError(error instanceof Error ? error.message : 'Çalma listesi işlemi başarısız oldu.')
      return false
    }
  }, [])

  // Kuyruk referansı her geçişte senkron güncellenir: async akışlar bir
  // render'ı beklemeden art arda çalışsa bile hep güncel kuyruğu okur.
  const queueRef = useRef(queue)
  const queueFeedbackIdRef = useRef(0)
  const queueFeedbackTimerRef = useRef<number | null>(null)
  const pendingQueueBytesRef = useRef<Map<string, Uint8Array>>(new Map())
  const persistenceChainRef = useRef<Promise<void>>(Promise.resolve())

  /** UI'ı bekletmeden sıralı kalıcı yazma; hata kullanıcıya açıkça gösterilir. */
  const persistQueue = useCallback((next: QueueState): Promise<boolean> => {
    const api = window.neko?.queue
    if (!api) {
      setQueueSaveError('Kuyruk depolaması kullanılamıyor; değişiklikler yalnızca bu oturumda geçerli.')
      return Promise.resolve(false)
    }

    // Runtime coverUrl alanını IPC'ya göndermeden strict DTO'ya indirge.
    const persisted = parseQueueStateDto(next)
    if (!persisted) {
      setQueueSaveError('Kuyruk kalıcı olarak kaydedilemedi; değişiklikler yeniden açıldığında geri gelmeyebilir.')
      return Promise.resolve(false)
    }
    const nextIds = new Set(persisted.items.map((item) => item.id))
    for (const id of [...pendingQueueBytesRef.current.keys()]) {
      if (!nextIds.has(id)) {
        pendingQueueBytesRef.current.delete(id)
      }
    }
    const files = [...pendingQueueBytesRef.current.entries()]
      .filter(([id]) => nextIds.has(id))
      .map(([id, bytes]) => ({ id, bytes }))

    const operation = persistenceChainRef.current.then(() => api.sync(persisted, files))
    const tracked = operation.then((saved) => {
      if (!saved) {
        throw new Error('Kuyruk kaydedilemedi')
      }
      for (const { id, bytes } of files) {
        if (pendingQueueBytesRef.current.get(id) === bytes) {
          pendingQueueBytesRef.current.delete(id)
        }
      }
      setQueueSaveError(null)
      return true
    }).catch(() => {
      setQueueSaveError('Kuyruk kalıcı olarak kaydedilemedi; değişiklikler yeniden açıldığında geri gelmeyebilir.')
      return false
    })
    persistenceChainRef.current = tracked.then(() => undefined)
    return tracked
  }, [])

  const showQueueFeedback = useCallback((content: QueueFeedbackContent): void => {
    if (queueFeedbackTimerRef.current !== null) {
      window.clearTimeout(queueFeedbackTimerRef.current)
    }
    queueFeedbackIdRef.current += 1
    const id = queueFeedbackIdRef.current
    setQueueFeedback({ ...content, id })
    queueFeedbackTimerRef.current = window.setTimeout(() => {
      setQueueFeedback((current) => current?.id === id ? null : current)
      if (queueFeedbackIdRef.current === id) {
        queueFeedbackTimerRef.current = null
      }
    }, 3200)
  }, [])

  useEffect(() => {
    return () => {
      if (queueFeedbackTimerRef.current !== null) {
        window.clearTimeout(queueFeedbackTimerRef.current)
      }
    }
  }, [])

  const setQueue = useCallback((next: QueueState): void => {
    const feedback = describeQueueChange(queueRef.current, next)
    queueRef.current = next
    if (shuffleRef.current) {
      shuffleOrder.sync(getQueueItems(next), next.currentId)
    }
    if (feedback) {
      showQueueFeedback(feedback)
    }
    const nextCurrentTrack = next.items.find((item) => item.id === next.currentId && item.inQueue !== false) ?? null
    if (nextCurrentTrack === null) {
      setPlayerExpanded(false)
    }
    setQueueState(next)
    void persistQueue(next)
  }, [persistQueue, showQueueFeedback, shuffleOrder])

  // İstatistikler engine'in gerçek durum örneklerinden üretilir. Kuyruk ID'si
  // yalnızca o anki içerik kimliğini bulmak için kullanılır, saklanmaz.
  useEffect(() => {
    const trackId = engineState.track?.id ?? null
    const item = trackId === null
      ? undefined
      : queueRef.current.items.find((candidate) => candidate.id === trackId)
    const sample: PlaybackSample = {
      trackId,
      libraryId: item?.libraryId ?? null,
      title: item?.title ?? engineState.track?.title ?? '',
      status: engineState.status,
      currentTime: engineState.currentTime,
      observedAt: Date.now()
    }
    statisticsStore.record(sample)
  }, [engineState, statisticsStore])

  // Kısa dinleme parçalarını kaybetmemek için sayfadan çıkışta ve unmount'ta
  // son bellek içi kaydı da yaz. Normal zaman güncellemelerinde yazma seyreltilir.
  useEffect(() => {
    const handlePageHide = (): void => {
      statisticsStore.flush()
    }
    window.addEventListener('pagehide', handlePageHide)
    return () => {
      window.removeEventListener('pagehide', handlePageHide)
      statisticsStore.flush()
    }
  }, [statisticsStore])

  // Ekleme akışları serileştirilir: eşzamanlı eklemeler birbirinin
  // kuyruk güncellemesini ezemez ve yetim object URL oluşmaz.
  const addChainRef = useRef<Promise<void>>(Promise.resolve())

  // Unmount sonrası tamamlanan okumalar yeni object URL oluşturamaz,
  // kuyruğu veya engine'i güncelleyemez.
  const mountedRef = useRef(true)
  const restoreGenerationRef = useRef(0)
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
      const track: Track = {
        id: item.id,
        title: item.title,
        src: url,
        ...(item.coverUrl ? { coverUrl: item.coverUrl } : {})
      }
      engineLoad(track, { autoplay })
    },
    [engineLoad, registry]
  )

  // Tam uygulama yeniden başlatmasında kuyruk meta verisini ve ses byte'larını
  // geri yükle. Her içerik hash'i yeniden doğrulanır; otomatik çalma yapılmaz.
  useEffect(() => {
    const api = window.neko?.queue
    if (!api) {
      return undefined
    }
    const generation = ++restoreGenerationRef.current
    let cancelled = false
    const createdIds = new Set<string>()
    const createdCoverIds = new Set<string>()
    const isCurrent = (): boolean => !cancelled && mountedRef.current && restoreGenerationRef.current === generation
    const revokeCreated = (): void => {
      for (const id of createdIds) {
        registry.revoke(id)
      }
      for (const id of createdCoverIds) {
        coverRegistry.revoke(id)
      }
      createdIds.clear()
      createdCoverIds.clear()
    }
    const stopIfStale = (): boolean => {
      if (isCurrent()) {
        return false
      }
      revokeCreated()
      return true
    }

    const restore = async (): Promise<void> => {
      setBusy(true)
      try {
        const loaded = await api.load()
        if (stopIfStale()) {
          return
        }
        const parsed = parseQueueStateDto(loaded.state)
        if (!parsed) {
          throw new Error('Geçersiz kayıtlı kuyruk')
        }
        const warnings: string[] = []
        if (loaded.error) {
          warnings.push(loaded.error)
        }
        const items: QueueItem[] = []
        let skipped = false
        for (const candidate of parsed.items) {
          const bytes = await api.read(candidate.id)
          if (stopIfStale()) {
            return
          }
          if (!bytes) {
            skipped = true
            continue
          }
          const actualLibraryId = await createTrackIdentity(bytes)
          if (stopIfStale()) {
            return
          }
          if (candidate.libraryId && candidate.libraryId !== actualLibraryId) {
            skipped = true
            continue
          }
          // Ses URL sırası korunur; kapak URL'si her zaman ondan sonra oluşur.
          registry.create(candidate.id, bytes)
          createdIds.add(candidate.id)
          const coverUrl = createCoverUrl(coverRegistry, candidate.id, bytes)
          if (coverUrl) {
            createdCoverIds.add(candidate.id)
          }
          items.push({
            ...candidate,
            libraryId: actualLibraryId,
            ...(coverUrl ? { coverUrl } : {})
          })
        }
        if (stopIfStale()) {
          return
        }
        if (skipped) {
          warnings.push('Bazı kuyruk şarkıları okunamadı veya içerik doğrulaması geçemedi; atlandı.')
        }
        setQueueRestoreError(warnings.join(' ') || null)

        const activeItems = items.filter((item) => item.inQueue !== false)
        const currentId = parsed.currentId && activeItems.some((item) => item.id === parsed.currentId)
          ? parsed.currentId
          : activeItems[0]?.id ?? null
        const restored: QueueState = {
          items,
          currentId,
          sort: 'added',
          nextAddedAt: parsed.nextAddedAt
        }
        // Eski title sort kayıtları manuel added sırasına normalize edilir.
        // Zaten added olan kayıtlarda dizi sırası kullanıcı taşımasını temsil eder.
        const next = parsed.sort === 'added' ? restored : sortItems(restored, 'added')
        queueRef.current = next
        if (shuffleRef.current) {
          shuffleOrder.sync(getQueueItems(next), next.currentId)
        }
        setQueueState(next)
        // Sağlıklı restore gereksiz yazma yapmaz. Yalnızca atlanan kayıtları
        // ve eksik libraryId alanlarını depoda da temizle.
        const needsCleanup = skipped || parsed.sort !== 'added' || parsed.items.some((item) => !item.libraryId)
        if (needsCleanup) {
          await persistQueue(next)
        }
        if (stopIfStale()) {
          return
        }
        const current = items.find((item) => item.id === currentId)
        if (current) {
          loadQueueItem(current, false)
        }
      } catch {
        if (isCurrent()) {
          setQueueRestoreError('Kayıtlı kuyruk geri yüklenemedi; yeni bir kuyruk başlatıldı.')
        }
      } finally {
        if (isCurrent()) {
          setBusy(false)
        }
      }
    }

    void enqueueAdd(restore)
    return () => {
      cancelled = true
      revokeCreated()
    }
  }, [coverRegistry, enqueueAdd, loadQueueItem, persistQueue, registry, shuffleOrder])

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
      pendingQueueBytesRef.current.set(id, bytes)
      // Mevcut ses URL sırası değişmez; kapak ikinci object URL'dir.
      registry.create(id, bytes)
      const coverUrl = createCoverUrl(coverRegistry, id, bytes)
      const next = coverUrl
        ? {
            ...result.state,
            items: result.state.items.map((item) => item.id === id ? { ...item, coverUrl } : item)
          }
        : result.state
      setQueue(next)
      if (result.becameCurrent) {
        // İlk ekleme: otomatik çalmadan yüklenir.
        const current = next.items.find((item) => item.id === id)
        if (current) {
          loadQueueItem(current, false)
        }
      }
    },
    [coverRegistry, loadQueueItem, registry, setQueue]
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

  // Repeat one yalnızca ended akışında geçerlidir; manuel next/previous
  // ve kısayollar normal sınır kurallarını kullanır.
  const effectiveManualRepeat = useCallback((): RepeatMode => {
    return repeatRef.current === 'one' ? 'off' : repeatRef.current
  }, [])

  // Aşağıdaki iki yardımcı yalnızca klavye olayı içinde çalışır; render
  // panelinin saf peek hesabından bilinçli olarak ayrıdır.
  const canStepNext = useCallback((state: QueueState): boolean => {
    const repeatMode = effectiveManualRepeat()
    return shuffleRef.current
      ? shuffleOrder.canNext(getQueueItems(state), state.currentId, repeatMode)
      : canGoNext(state, repeatMode)
  }, [effectiveManualRepeat, shuffleOrder])

  const canStepPrevious = useCallback((state: QueueState): boolean => {
    const repeatMode = effectiveManualRepeat()
    return shuffleRef.current
      ? shuffleOrder.canPrevious(getQueueItems(state), state.currentId, repeatMode)
      : canGoPrevious(state, repeatMode)
  }, [effectiveManualRepeat, shuffleOrder])

  const handleNext = useCallback((): void => {
    const state = queueRef.current
    const repeatMode = effectiveManualRepeat()
    if (shuffleRef.current) {
      const nextItem = shuffleOrder.next(getQueueItems(state), state.currentId, repeatMode)
      if (nextItem) {
        stepTo({ state: { ...state, currentId: nextItem.id }, nextItem })
      }
      return
    }
    stepTo(nextTrack(state, repeatMode))
  }, [effectiveManualRepeat, shuffleOrder, stepTo])

  const handlePrevious = useCallback((): void => {
    const state = queueRef.current
    const repeatMode = effectiveManualRepeat()
    if (shuffleRef.current) {
      const nextItem = shuffleOrder.previous(getQueueItems(state), state.currentId, repeatMode)
      if (nextItem) {
        stepTo({ state: { ...state, currentId: nextItem.id }, nextItem })
      }
      return
    }
    stepTo(previousTrack(state, repeatMode))
  }, [effectiveManualRepeat, shuffleOrder, stepTo])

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
      const result = removeFromQueue(queueRef.current, id)

      if (isCurrent) {
        engineClear()
      }

      setQueue(result.state)
      if (result.newCurrent) {
        loadQueueItem(result.newCurrent, isCurrent ? wasPlaying : false)
      }
    },
    [engineClear, engineState.status, loadQueueItem, setQueue]
  )

  const handleMoveItem = useCallback((id: string, offset: number): void => {
    setQueue(moveItemBy(queueRef.current, id, offset))
  }, [setQueue])

  // Ended yalnızca gerçek medya olayından gelir. Repeat one aynı kaydı baştan
  // ve autoplay ile yükler; diğer modlar seçilen oynatma sırasını izler.
  useEffect(() => {
    if (engineState.status !== 'ended') {
      return
    }
    const state = queueRef.current
    const repeatMode = repeatRef.current
    const currentItem = state.items.find((item) => item.id === state.currentId)
    if (repeatMode === 'one' && currentItem) {
      loadQueueItem(currentItem, true)
      return
    }

    if (shuffleRef.current) {
      const nextItem = shuffleOrder.next(getQueueItems(state), state.currentId, repeatMode)
      if (nextItem) {
        setQueue({ ...state, currentId: nextItem.id })
        loadQueueItem(nextItem, true)
      }
      return
    }

    const result = nextTrack(state, repeatMode)
    if (result.nextItem) {
      setQueue(result.state)
      loadQueueItem(result.nextItem, true)
    }
  }, [engineState.status, loadQueueItem, setQueue, shuffleOrder])

  // Unmount: önce engine temizlenir, sonra ses ve kapak object URL'leri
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
      coverRegistry.revokeAll()
    }
  }, [coverRegistry, engineClear, injectedEngine, registry])

  const selectedPlaylist = useMemo(
    () => playlists.find((playlist) => playlist.id === selectedPlaylistId) ?? null,
    [playlists, selectedPlaylistId]
  )
  const handleOpenPlaylist = useCallback((id: string | null): void => {
    setSelectedPlaylistId(id)
    setOpenCollection(id ? 'playlist' : null)
    setPlaylistActionError(null)
  }, [])
  const handleOpenLibrary = useCallback((): void => {
    setSelectedPlaylistId(null)
    setOpenCollection('library')
    setPlaylistActionError(null)
  }, [])
  const handleOpenFavorites = useCallback((): void => {
    setSelectedPlaylistId(null)
    setOpenCollection('favorites')
    setPlaylistActionError(null)
  }, [])
  const handleCloseCollection = useCallback((): void => {
    setOpenCollection(null)
    setPlaylistActionError(null)
  }, [])
  const handleCreatePlaylist = useCallback((name: string): boolean => {
    let id: string
    try {
      id = createPlaylistId()
    } catch (error) {
      setPlaylistActionError(error instanceof Error ? error.message : 'Çalma listesi kimliği oluşturulamadı.')
      return false
    }
    const succeeded = applyPlaylistMutation((current) => addPlaylist(current, id, name))
    if (succeeded) {
      setSelectedPlaylistId(id)
      setOpenCollection('playlist')
    }
    return succeeded
  }, [applyPlaylistMutation])
  const handleRenamePlaylist = useCallback((name: string): boolean => {
    if (!selectedPlaylistId) {
      setPlaylistActionError('Yeniden adlandırmak için önce çalma listesi seç.')
      return false
    }
    const playlistId = selectedPlaylistId
    return applyPlaylistMutation((current) => renamePlaylist(current, playlistId, name))
  }, [applyPlaylistMutation, selectedPlaylistId])
  const handleDeletePlaylist = useCallback((): void => {
    if (!selectedPlaylistId) {
      return
    }
    const playlistId = selectedPlaylistId
    const succeeded = applyPlaylistMutation((current) => deletePlaylist(current, playlistId))
    if (succeeded) {
      setSelectedPlaylistId(null)
      setOpenCollection(null)
    }
  }, [applyPlaylistMutation, selectedPlaylistId])

  const handleTogglePlaylistTrack = useCallback((libraryId: string): void => {
    const playlistId = selectedPlaylistId
    if (!playlistId) {
      setPlaylistActionError('Şarkı eklemek için önce çalma listesi seç.')
      return
    }
    const item = findLibraryItem(queueRef.current.items, libraryId)
    const savedTrack = playlistsRef.current
      .find((playlist) => playlist.id === playlistId)
      ?.tracks.find((track) => track.libraryId === libraryId)
    const title = item?.title ?? savedTrack?.title
    if (!title) {
      setPlaylistActionError('Şarkı ortak kitaplıkta bulunamadı.')
      return
    }
    applyPlaylistMutation((current) => togglePlaylistTrack(current, playlistId, { title, libraryId }))
  }, [applyPlaylistMutation, selectedPlaylistId])

  const handleToggleFavorite = useCallback((libraryId: string): void => {
    const item = findLibraryItem(queueRef.current.items, libraryId)
    const savedFavorite = favoritesRef.current.find((favorite) => favorite.libraryId === libraryId)
    const title = item?.title ?? savedFavorite?.title
    if (!title) {
      setPlaylistActionError('Şarkı ortak kitaplıkta bulunamadı.')
      return
    }
    updateFavorites({ id: item?.id ?? libraryId, title, libraryId })
    setPlaylistActionError(null)
  }, [updateFavorites])

  const handlePlayTrack = useCallback((libraryId: string): void => {
    const item = findLibraryItem(queueRef.current.items, libraryId)
    if (!item) {
      setPlaylistActionError('Bu şarkının ses dosyası ortak kitaplıkta bulunamadı. MP3 dosyasını yeniden ekle.')
      return
    }
    const withItem = ensureItemInQueue(queueRef.current, item.id)
    const next = selectItem(withItem, item.id)
    const nextItem = next.items.find((candidate) => candidate.id === item.id)
    setQueue(next)
    setPlaylistActionError(null)
    if (nextItem) {
      loadQueueItem(nextItem, true)
    }
  }, [loadQueueItem, setQueue])

  const handlePlayCollection = useCallback((libraryIds: readonly string[]): void => {
    const resolved = resolveLibraryItems(queueRef.current.items, libraryIds)
    if (resolved.items.length === 0) {
      setPlaylistActionError('Koleksiyonda çalınabilecek ses dosyası bulunamadı.')
      return
    }
    const next = replaceQueueItems(queueRef.current, resolved.items.map((item) => item.id))
    const current = next.items.find((item) => item.id === next.currentId)
    setQueue(next)
    setPlaylistActionError(resolved.missing > 0
      ? `${resolved.missing} şarkının ses dosyası kitaplıkta olmadığı için atlandı.`
      : null)
    if (current) {
      loadQueueItem(current, true)
    }
  }, [loadQueueItem, setQueue])

  const handleAddCollectionToQueue = useCallback((libraryIds: readonly string[]): void => {
    const resolved = resolveLibraryItems(queueRef.current.items, libraryIds)
    if (resolved.items.length === 0) {
      setPlaylistActionError('Koleksiyonda kuyruğa eklenebilecek ses dosyası bulunamadı.')
      return
    }
    let next = addItemsToQueue(queueRef.current, resolved.items.map((item) => item.id))
    let prepared: QueueItem | null = null
    if (next.currentId === null) {
      prepared = getQueueItems(next)[0] ?? null
      if (prepared) {
        next = { ...next, currentId: prepared.id }
      }
    }
    setQueue(next)
    setPlaylistActionError(resolved.missing > 0
      ? `${resolved.missing} şarkının ses dosyası kitaplıkta olmadığı için atlandı.`
      : null)
    if (prepared) {
      loadQueueItem(prepared, false)
    }
  }, [loadQueueItem, setQueue])

  const queueItems = useMemo(() => getQueueItems(queue), [queue])
  const currentTrack = useMemo(
    () => queue.items.find((item) => item.id === queue.currentId && item.inQueue !== false) ?? null,
    [queue]
  )
  const currentIsFavorite = currentTrack ? isFavorite(favorites, currentTrack) : false
  // Panel hesabı render sırasında ref okumaz veya shuffle durumunu değiştirmez.
  // Sıra; setQueue, restore ve shuffle toggle olaylarında önceden senkronlanır.
  const panelRepeat: RepeatMode = repeat === 'one' ? 'off' : repeat
  const panelCanGoPrevious = shuffle
    ? shuffleOrder.peekCanPrevious(queueItems, queue.currentId, panelRepeat)
    : canGoPrevious(queue, panelRepeat)
  const panelCanGoNext = shuffle
    ? shuffleOrder.peekCanNext(queueItems, queue.currentId, panelRepeat)
    : canGoNext(queue, panelRepeat)
  const handleToggleCurrentFavorite = useCallback((): void => {
    if (currentTrack) {
      updateFavorites(currentTrack)
    }
  }, [currentTrack, updateFavorites])
  const handleToggleShuffle = useCallback((): void => {
    const next = !shuffleRef.current
    shuffleRef.current = next
    shuffleOrder.reset()
    if (next) {
      shuffleOrder.sync(getQueueItems(queueRef.current), queueRef.current.currentId)
    }
    setShuffle(next)
    const nextSettings = { ...settingsRef.current, shuffle: next }
    settingsRef.current = nextSettings
    setSettingsSaveError(writeSettings(nextSettings))
  }, [shuffleOrder])

  const handleCycleRepeat = useCallback((): void => {
    const next = nextRepeatMode(repeatRef.current)
    repeatRef.current = next
    setRepeat(next)
    const nextSettings = { ...settingsRef.current, repeat: next }
    settingsRef.current = nextSettings
    setSettingsSaveError(writeSettings(nextSettings))
  }, [])

  const handleAppearanceChange = useCallback((patch: AppearanceSettingsPatch): void => {
    const next = { ...settingsRef.current, ...patch }
    settingsRef.current = next
    if (patch.accent !== undefined) {
      setAccent(patch.accent)
    }
    if (patch.density !== undefined) {
      setDensity(patch.density)
    }
    if (patch.layout !== undefined) {
      setLayout(patch.layout)
    }
    if (patch.motion !== undefined) {
      setMotion(patch.motion)
    }
    setSettingsSaveError(writeSettings(next))
  }, [])
  const handleAccentChange = useCallback((nextAccent: AccentId): void => {
    handleAppearanceChange({ accent: nextAccent })
  }, [handleAppearanceChange])
  const handleVolumeChange = useCallback((volume: number): void => {
    engineSetVolume(volume)
    const next = { ...settingsRef.current, volume }
    settingsRef.current = next
    setSettingsSaveError(writeSettings(next))
  }, [engineSetVolume])
  const handleMuteToggle = useCallback((): void => {
    const muted = !settingsRef.current.muted
    engineSetMuted(muted)
    const next = { ...settingsRef.current, muted }
    settingsRef.current = next
    setSettingsSaveError(writeSettings(next))
  }, [engineSetMuted])

  const handleOpenHelp = useCallback((): void => {
    helpOpenRef.current = true
    setHelpOpen(true)
  }, [])
  const handleCloseHelp = useCallback((): void => {
    helpOpenRef.current = false
    setHelpOpen(false)
  }, [])
  const handleOpenSettings = useCallback((): void => {
    settingsOpenRef.current = true
    setSettingsOpen(true)
  }, [])
  const handleCloseSettings = useCallback((): void => {
    settingsOpenRef.current = false
    setSettingsOpen(false)
  }, [])

  const shortcutActionsRef = useRef({
    togglePlay: engineTogglePlay,
    seek: engineSeek,
    setVolume: handleVolumeChange,
    toggleMute: handleMuteToggle,
    toggleFavorite: handleToggleCurrentFavorite,
    next: handleNext,
    previous: handlePrevious
  })
  useEffect(() => {
    shortcutActionsRef.current = {
      togglePlay: engineTogglePlay,
      seek: engineSeek,
      setVolume: handleVolumeChange,
      toggleMute: handleMuteToggle,
      toggleFavorite: handleToggleCurrentFavorite,
      next: handleNext,
      previous: handlePrevious
    }
  })

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      const playback = engineStateRef.current
      const currentQueue = queueRef.current
      const currentId = currentQueue.currentId
      const action = resolveShortcutAction(event, {
        busy: busyRef.current || helpOpenRef.current || settingsOpenRef.current,
        hasCurrentTrack: currentId !== null && playback.track?.id === currentId,
        canSeek: canSeekPlayback(playback),
        currentTime: playback.currentTime,
        duration: playback.duration,
        volume: settingsRef.current.volume,
        canGoNext: canStepNext(currentQueue),
        canGoPrevious: canStepPrevious(currentQueue)
      })
      if (!action) {
        return
      }

      event.preventDefault()
      const actions = shortcutActionsRef.current
      switch (action.type) {
        case 'togglePlay':
          actions.togglePlay()
          break
        case 'seek':
          actions.seek(action.seconds)
          break
        case 'setVolume':
          actions.setVolume(action.volume)
          break
        case 'toggleMute':
          actions.toggleMute()
          break
        case 'toggleFavorite':
          actions.toggleFavorite()
          break
        case 'next':
          actions.next()
          break
        case 'previous':
          actions.previous()
          break
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [canStepNext, canStepPrevious])

  const panelError =
    [
      summaryError,
      queueRestoreError,
      queueSaveError,
      initialSettings.error,
      settingsSaveError,
      initialFavorites.error,
      favoritesSaveError,
      initialPlaylists.error,
      playlistsSaveError,
      playlistActionError,
      statisticsSnapshot.error
    ].filter((value) => value !== null).join(' ') || null

  return (
    <div className="app">
      <Header
        onOpenFiles={handleOpenFiles}
        onOpenFolder={handleOpenFolder}
        busy={busy}
        accent={accent}
        onAccentChange={handleAccentChange}
        onHelp={handleOpenHelp}
        helpOpen={helpOpen}
        onSettings={handleOpenSettings}
        settingsOpen={settingsOpen}
      />
      <main className="content">
        <QueuePanel
          items={queueItems}
          libraryItems={queue.items}
          currentId={queue.currentId}
          busy={busy}
          dragActive={dragActive}
          summaryError={panelError}
          feedback={queueFeedback}
          shuffle={shuffle}
          favorites={favorites}
          playlists={playlists}
          selectedPlaylist={selectedPlaylist}
          openCollection={openCollection}
          onSelectItem={handleSelectItem}
          onRemoveItem={handleRemoveItem}
          onMoveItem={handleMoveItem}
          onOpenLibrary={handleOpenLibrary}
          onOpenFavorites={handleOpenFavorites}
          onOpenPlaylist={handleOpenPlaylist}
          onCloseCollection={handleCloseCollection}
          onCreatePlaylist={handleCreatePlaylist}
          onRenamePlaylist={handleRenamePlaylist}
          onDeletePlaylist={handleDeletePlaylist}
          onPlayTrack={handlePlayTrack}
          onPlayCollection={handlePlayCollection}
          onAddCollectionToQueue={handleAddCollectionToQueue}
          onToggleFavorite={handleToggleFavorite}
          onTogglePlaylistTrack={handleTogglePlaylistTrack}
          onDragOver={(event) => {
            event.preventDefault()
            setDragActive(true)
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
        />
      </main>
      <NowPlayingPanel
        track={currentTrack}
        playback={engineState}
        onTogglePlay={engineTogglePlay}
        onSeek={engineSeek}
        onVolumeChange={handleVolumeChange}
        onMuteToggle={handleMuteToggle}
        onPrevious={handlePrevious}
        onNext={handleNext}
        canGoPrevious={panelCanGoPrevious}
        canGoNext={panelCanGoNext}
        shuffle={shuffle}
        onToggleShuffle={handleToggleShuffle}
        repeat={repeat}
        onCycleRepeat={handleCycleRepeat}
        isFavorite={currentIsFavorite}
        onToggleFavorite={handleToggleCurrentFavorite}
        statistics={statisticsSnapshot.records}
        expanded={playerExpanded && currentTrack !== null}
        onExpandedChange={handlePlayerExpandedChange}
      />
      {helpOpen ? <HelpDialog onClose={handleCloseHelp} /> : null}
      {settingsOpen ? (
        <SettingsDialog
          settings={{ accent, density, layout, motion }}
          onChange={handleAppearanceChange}
          onClose={handleCloseSettings}
          saveError={settingsSaveError}
          updateApi={window.neko?.update}
        />
      ) : null}
    </div>
  )
}
