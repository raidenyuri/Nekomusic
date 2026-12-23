import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import StatisticsPanel, { formatListeningDuration } from '@renderer/components/StatisticsPanel'
import type { ListeningStatistic } from '@renderer/statistics/statistics'

afterEach(cleanup)

const RECORDS: ListeningStatistic[] = [
  {
    libraryId: 'a'.repeat(64),
    title: 'Şarkı A',
    playCount: 2,
    listenedMs: 65_000,
    lastPlayedAt: 1000
  },
  {
    libraryId: 'b'.repeat(64),
    title: 'Şarkı B',
    playCount: 1,
    listenedMs: 5000,
    lastPlayedAt: 2000
  }
]

function openDetails(container: HTMLElement): HTMLDetailsElement {
  const details = container.querySelector('details')
  if (!details) {
    throw new Error('Statistics details bulunamadı')
  }
  fireEvent.click(details.querySelector('summary') as HTMLElement)
  expect(details.open).toBe(true)
  return details
}

describe('StatisticsPanel', () => {
  it('kayıt yokken gerçek boş durumu ve sıfır toplamını gösterir', () => {
    const { container } = render(<StatisticsPanel records={[]} />)
    openDetails(container)
    expect(screen.getByText('Toplam 0 çalma, 0 sn dinleme')).toBeDefined()
    expect(screen.getByText(/Henüz dinleme kaydı yok/)).toBeDefined()
    expect(screen.queryByRole('list', { name: 'Şarkı bazında dinleme istatistikleri' })).toBeNull()
  })

  it('toplamları, şarkı kayıtlarını ve son çalma sıralamasını gösterir', () => {
    const { container } = render(<StatisticsPanel records={RECORDS} />)
    openDetails(container)
    expect(screen.getByText('Toplam 3 çalma, 1 dk 10 sn dinleme')).toBeDefined()
    expect(screen.getByText('1 dk 5 sn dinleme')).toBeDefined()
    expect(screen.getByText('5 sn dinleme')).toBeDefined()

    const items = within(screen.getByRole('list', { name: 'Şarkı bazında dinleme istatistikleri' })).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]?.textContent).toContain('Şarkı B')
    expect(items[1]?.textContent).toContain('Şarkı A')
    expect(items[1]?.textContent).toContain('2 çalma')
    expect(items[1]?.querySelector('time')?.getAttribute('datetime')).toBe(new Date(1000).toISOString())
  })

  it('süre biçimlendirme saat, dakika, saniye ve geçersiz girdiyi yönetir', () => {
    expect(formatListeningDuration(3_661_000)).toBe('1 sa 1 dk 1 sn')
    expect(formatListeningDuration(61_000)).toBe('1 dk 1 sn')
    expect(formatListeningDuration(999)).toBe('0 sn')
    expect(formatListeningDuration(Number.NaN)).toBe('0 sn')
    expect(formatListeningDuration(-5)).toBe('0 sn')
  })
})
