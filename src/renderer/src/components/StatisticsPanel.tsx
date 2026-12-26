import type { JSX } from 'react'
import type { ListeningStatistic } from '../statistics/statistics'

export interface StatisticsPanelProps {
  records: ListeningStatistic[]
  compact?: boolean
}

export function formatListeningDuration(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(Number.isFinite(milliseconds) ? milliseconds / 1000 : 0))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours > 0) {
    return `${hours} sa ${minutes} dk ${seconds} sn`
  }
  if (minutes > 0) {
    return `${minutes} dk ${seconds} sn`
  }
  return `${seconds} sn`
}

function formatLastPlayed(timestamp: number): string {
  return new Intl.DateTimeFormat('tr-TR', {
    dateStyle: 'short',
    timeStyle: 'short'
  }).format(new Date(timestamp))
}

export default function StatisticsPanel({ records, compact = false }: StatisticsPanelProps): JSX.Element {
  const totalPlayCount = records.reduce((total, record) => total + record.playCount, 0)
  const totalListenedMs = records.reduce((total, record) => total + record.listenedMs, 0)
  const sortedRecords = [...records].sort((left, right) =>
    right.lastPlayedAt - left.lastPlayedAt || left.title.localeCompare(right.title, 'tr-TR')
  )

  return (
    <details className="statistics-panel">
      <summary className={compact ? 'statistics-summary statistics-summary--compact' : 'statistics-summary'}>
        <span>{compact ? 'İstatistik' : 'Dinleme istatistikleri'}</span>
        {compact ? null : (
          <span className="statistics-summary-value">{formatListeningDuration(totalListenedMs)}</span>
        )}
      </summary>
      <div className="statistics-content">
        <p className="statistics-total">
          Toplam {totalPlayCount} çalma, {formatListeningDuration(totalListenedMs)} dinleme
        </p>
        {sortedRecords.length === 0 ? (
          <p className="statistics-empty">
            Henüz dinleme kaydı yok. Bir şarkıyı oynattığında çalma sayısı, dinleme süresi ve son çalma zamanı burada birikir.
          </p>
        ) : (
          <ul className="statistics-list" aria-label="Şarkı bazında dinleme istatistikleri">
            {sortedRecords.map((record) => (
              <li key={record.libraryId} className="statistics-item">
                <span className="statistics-item-title" title={record.title}>{record.title}</span>
                <span>{record.playCount} çalma</span>
                <span>{formatListeningDuration(record.listenedMs)} dinleme</span>
                <time dateTime={new Date(record.lastPlayedAt).toISOString()}>
                  Son: {formatLastPlayed(record.lastPlayedAt)}
                </time>
              </li>
            ))}
          </ul>
        )}
        <p className="statistics-hint">
          Süre gerçek oynatma ilerlemesinden ölçülür. Duraklatma ve büyük ileri atlamalar dinleme süresine eklenmez; devam ettirme yeni çalma sayılmaz.
        </p>
      </div>
    </details>
  )
}
