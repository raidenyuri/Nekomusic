import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CoverPixelDecor, QueuePixelDecor } from '@renderer/components/PixelDecor'

afterEach(cleanup)

describe('Pixel dekorları', () => {
  it('cover dekorları 16 px, crisp-edge ve erişilebilirlikten gizli olur', () => {
    const { container } = render(<CoverPixelDecor />)
    const decorations = container.querySelectorAll('svg.pixel-decor')

    expect(decorations).toHaveLength(2)
    expect(container.querySelector('.pixel-decor--cover-note')).not.toBeNull()
    expect(container.querySelector('.pixel-decor--cover-star')).not.toBeNull()
    for (const decoration of decorations) {
      expect(decoration.getAttribute('width')).toBe('16')
      expect(decoration.getAttribute('height')).toBe('16')
      expect(decoration.getAttribute('shape-rendering')).toBe('crispEdges')
      expect(decoration.getAttribute('aria-hidden')).toBe('true')
      expect(decoration.getAttribute('focusable')).toBe('false')
    }
  })

  it('kuyruk dekoru 32 px kedi ve iki seyrek 16 px yıldız içerir', () => {
    const { container } = render(<QueuePixelDecor />)
    const decorations = container.querySelectorAll('svg.pixel-decor')
    const cat = container.querySelector('.pixel-decor--queue-cat')

    expect(decorations).toHaveLength(3)
    expect(cat?.getAttribute('width')).toBe('32')
    expect(cat?.getAttribute('height')).toBe('32')
    expect(cat?.getAttribute('aria-hidden')).toBe('true')
    expect(container.querySelectorAll('.pixel-decor--queue-star-left, .pixel-decor--queue-star-right')).toHaveLength(2)
    for (const decoration of decorations) {
      expect(decoration.getAttribute('aria-hidden')).toBe('true')
      expect(decoration.getAttribute('focusable')).toBe('false')
    }
  })
})
