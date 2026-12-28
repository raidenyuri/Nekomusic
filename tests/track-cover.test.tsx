import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import TrackCover from '@renderer/components/TrackCover'

afterEach(cleanup)

describe('TrackCover', () => {
  it('blob kapağı dekoratif image olarak gösterir ve overlay i korur', () => {
    const { container } = render(
      <TrackCover coverUrl="blob:cover-1" className="player-cover" playing overlay={<span className="wave">wave</span>}>
        <svg className="fallback-note" />
      </TrackCover>
    )
    const root = container.querySelector('.track-cover')
    const image = container.querySelector<HTMLImageElement>('.track-cover-image')
    expect(root?.getAttribute('aria-hidden')).toBe('true')
    expect(root?.getAttribute('data-playing')).toBe('true')
    expect(image?.getAttribute('src')).toBe('blob:cover-1')
    expect(image?.getAttribute('alt')).toBe('')
    expect(container.querySelector('.fallback-note')).toBeNull()
    expect(container.querySelector('.wave')).not.toBeNull()
  })

  it('image decode hatasında mevcut fallback e döner; yeni URL tekrar image gösterir', () => {
    const { container, rerender } = render(
      <TrackCover coverUrl="blob:broken" overlay={<span className="wave">wave</span>}>
        <span className="fallback-note">note</span>
      </TrackCover>
    )
    fireEvent.error(container.querySelector('.track-cover-image')!)
    expect(container.querySelector('.track-cover-image')).toBeNull()
    expect(container.querySelector('.fallback-note')).not.toBeNull()
    expect(container.querySelector('.wave')).not.toBeNull()

    rerender(
      <TrackCover coverUrl="blob:new-cover" overlay={<span className="wave">wave</span>}>
        <span className="fallback-note">note</span>
      </TrackCover>
    )
    expect(container.querySelector('.track-cover-image')?.getAttribute('src')).toBe('blob:new-cover')
    expect(container.querySelector('.fallback-note')).toBeNull()
  })

  it('kapak yoksa image üretmez ve mevcut işareti aynen render eder', () => {
    const { container } = render(
      <TrackCover className="queue-item-marker">
        <span className="queue-item-index">4</span>
      </TrackCover>
    )
    expect(container.querySelector('.track-cover-image')).toBeNull()
    expect(container.querySelector('.queue-item-index')?.textContent).toBe('4')
    expect(container.querySelector('.queue-item-marker')?.getAttribute('aria-hidden')).toBe('true')
  })
})
