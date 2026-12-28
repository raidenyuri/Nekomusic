import { useMemo, useState, type JSX } from 'react'
import { getTrackLibraryId } from '../favorites/favorites'
import type { QueueItem } from '../queue/queue'
import { HeartIcon, LibraryIcon, PlaylistIcon, PlusIcon } from './LibraryIcons'
import TrackCover from './TrackCover'

export type CollectionKind = 'library' | 'favorites' | 'playlist'

export interface CollectionTrack {
  libraryId: string
  title: string
}

export interface CollectionDetailProps {
  kind: CollectionKind
  title: string
  tracks: readonly CollectionTrack[]
  libraryItems: readonly QueueItem[]
  busy?: boolean
  onClose: () => void
  onPlayTrack: (libraryId: string) => void
  onPlayAll: (libraryIds: readonly string[]) => void
  onAddToQueue: (libraryIds: readonly string[]) => void
  onToggleTrack?: (libraryId: string) => void
}

function findLibraryItem(items: readonly QueueItem[], libraryId: string): QueueItem | undefined {
  return items.find((item) => item.inQueue !== false && getTrackLibraryId(item) === libraryId)
    ?? items.find((item) => getTrackLibraryId(item) === libraryId)
}

export default function CollectionDetail({
  kind,
  title,
  tracks,
  libraryItems,
  busy = false,
  onClose,
  onPlayTrack,
  onPlayAll,
  onAddToQueue,
  onToggleTrack
}: CollectionDetailProps): JSX.Element {
  const [pickerOpen, setPickerOpen] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const collectionName = kind === 'favorites' ? 'Favoriler' : kind === 'library' ? 'Tüm şarkılar' : title
  const kindLabel = kind === 'favorites' ? 'FAVORİLER' : kind === 'library' ? 'ORTAK KİTAPLIK' : 'ÇALMA LİSTESİ'
  const canEdit = kind !== 'library' && onToggleTrack !== undefined
  const rows = useMemo(() => tracks.map((track) => ({
    ...track,
    item: findLibraryItem(libraryItems, track.libraryId)
  })), [libraryItems, tracks])
  const playableIds = useMemo(() => rows.flatMap((row) => row.item ? [row.libraryId] : []), [rows])
  const available = useMemo(() => {
    if (kind === 'library') {
      return []
    }
    const memberIds = new Set(tracks.map((track) => track.libraryId))
    const seen = new Set<string>()
    return libraryItems.filter((item) => {
      const libraryId = getTrackLibraryId(item)
      if (memberIds.has(libraryId) || seen.has(libraryId)) {
        return false
      }
      seen.add(libraryId)
      return true
    })
  }, [kind, libraryItems, tracks])
  const selectedAvailableId = available.some((item) => getTrackLibraryId(item) === selectedId)
    ? selectedId
    : available[0] ? getTrackLibraryId(available[0]) : ''
  const missingCount = rows.length - playableIds.length

  return (
    <section className="collection-detail" aria-labelledby={`collection-${kind}-title`}>
      <div className="collection-detail-header">
        <div className="collection-detail-heading">
          <span className="collection-detail-icon" aria-hidden="true">
            {kind === 'favorites' ? <HeartIcon filled /> : kind === 'library' ? <LibraryIcon /> : <PlaylistIcon active />}
          </span>
          <div>
            <span className="collection-detail-kind">{kindLabel}</span>
            <h3 id={`collection-${kind}-title`}>{title}</h3>
            <p>{tracks.length} şarkı{missingCount > 0 ? `, ${missingCount} dosya eksik` : ''}</p>
          </div>
        </div>
        <button type="button" className="icon-button collection-close" onClick={onClose}>
          Listelere dön
        </button>
      </div>

      <div className="collection-actions" role="group" aria-label={`${collectionName} çalma işlemleri`}>
        <button
          type="button"
          className="collection-primary-action"
          disabled={busy || playableIds.length === 0}
          title="Aktif kuyruğu bu koleksiyonla değiştirir ve ilk şarkıyı çalar; diğer kitaplık kayıtlarını silmez"
          onClick={() => {
            onPlayAll(playableIds)
          }}
        >
          Tümünü çal
        </button>
        <button
          type="button"
          className="icon-button collection-action"
          disabled={busy || playableIds.length === 0}
          onClick={() => {
            onAddToQueue(playableIds)
          }}
        >
          Kuyruğa ekle
        </button>
        {canEdit ? (
          <button
            type="button"
            className="icon-button collection-action"
            aria-expanded={pickerOpen}
            aria-controls={`collection-${kind}-picker`}
            disabled={busy}
            onClick={() => {
              setPickerOpen((open) => !open)
            }}
          >
            <PlusIcon />
            Şarkı ekle
          </button>
        ) : null}
      </div>

      <p className="playlist-hint">
        Tümünü çal aktif kuyruğu değiştirir. Kuyruğa ekle mevcut sırayı korur; iki işlem de kitaplıktaki diğer şarkıları silmez.
      </p>

      {canEdit && pickerOpen ? (
        <div className="collection-picker" id={`collection-${kind}-picker`}>
          <label htmlFor={`collection-${kind}-track`}>Ortak kitaplıktan şarkı seç</label>
          <div className="collection-picker-row">
            <select
              id={`collection-${kind}-track`}
              value={selectedAvailableId}
              disabled={busy || available.length === 0}
              onChange={(event) => {
                setSelectedId(event.target.value)
              }}
            >
              {available.length === 0 ? <option value="">Eklenebilecek şarkı yok</option> : null}
              {available.map((item) => {
                const libraryId = getTrackLibraryId(item)
                return <option key={libraryId} value={libraryId}>{item.title}</option>
              })}
            </select>
            <button
              type="button"
              className="icon-button collection-action"
              disabled={busy || !selectedAvailableId}
              onClick={() => {
                onToggleTrack?.(selectedAvailableId)
                setSelectedId('')
              }}
            >
              Koleksiyona ekle
            </button>
          </div>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <div className="collection-empty">
          <h4>{kind === 'library' ? 'Ortak kitaplık henüz boş' : 'Bu koleksiyon henüz boş'}</h4>
          <p>{kind === 'library'
            ? 'Dosya Aç, Klasör Aç veya sürükle bırak ile MP3 ekleyebilirsin.'
            : 'Şarkı ekle düğmesiyle ortak kitaplıktan parça seçebilirsin.'}</p>
        </div>
      ) : (
        <ul className="collection-list" aria-label={`${collectionName} şarkıları`}>
          {rows.map((row) => (
            <li key={row.libraryId} className="collection-item">
              <TrackCover coverUrl={row.item?.coverUrl} className="collection-item-marker">
                {kind === 'favorites' ? <HeartIcon filled /> : kind === 'library' ? <LibraryIcon /> : <PlaylistIcon active />}
              </TrackCover>
              <div className="collection-item-copy">
                {row.item ? (
                  <button
                    type="button"
                    className="collection-item-title"
                    disabled={busy}
                    aria-label={`${row.title} parçasını çal`}
                    onClick={() => {
                      onPlayTrack(row.libraryId)
                    }}
                  >
                    {row.title}
                  </button>
                ) : (
                  <span className="collection-item-title collection-item-title--missing">{row.title}</span>
                )}
                <span className={row.item ? 'collection-item-status' : 'collection-item-status collection-item-status--missing'}>
                  {row.item
                    ? kind === 'library'
                      ? row.item.inQueue === false ? 'Yalnızca ortak kitaplıkta' : 'Aktif kuyrukta'
                      : 'Ortak kitaplıkta'
                    : 'Ses dosyası kitaplıkta yok; yeniden MP3 ekle'}
                </span>
              </div>
              <div className="collection-item-actions">
                {row.item ? (
                  <button
                    type="button"
                    className="icon-button collection-play"
                    disabled={busy}
                    aria-label={`${row.title} parçasını şimdi çal`}
                    onClick={() => {
                      onPlayTrack(row.libraryId)
                    }}
                  >
                    Çal
                  </button>
                ) : null}
                {canEdit ? (
                  <button
                    type="button"
                    className="icon-button collection-remove"
                    disabled={busy}
                    aria-label={`${row.title} parçasını ${collectionName} koleksiyonundan çıkar`}
                    title="Yalnızca koleksiyondan çıkarır; ortak kitaplığı ve kuyruğu silmez"
                    onClick={() => {
                      onToggleTrack?.(row.libraryId)
                    }}
                  >
                    Çıkar
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
