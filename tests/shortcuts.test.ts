import { describe, expect, it } from 'vitest'
import {
  resolveShortcutAction,
  type ShortcutContext,
  type ShortcutEventLike
} from '@renderer/shortcuts/shortcuts'

function event(overrides: Partial<ShortcutEventLike> = {}): ShortcutEventLike {
  return {
    key: ' ',
    repeat: false,
    defaultPrevented: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    target: null,
    ...overrides
  }
}

function context(overrides: Partial<ShortcutContext> = {}): ShortcutContext {
  return {
    busy: false,
    hasCurrentTrack: true,
    canSeek: true,
    currentTime: 20,
    duration: 100,
    volume: 0.5,
    canGoNext: true,
    canGoPrevious: true,
    ...overrides
  }
}

describe('klavye kısayolu çözümleyici', () => {
  it('Space oynat/duraklat komutu üretir', () => {
    expect(resolveShortcutAction(event(), context())).toEqual({ type: 'togglePlay' })
    expect(resolveShortcutAction(event({ key: 'Spacebar' }), context())).toEqual({ type: 'togglePlay' })
  })

  it('yön tuşları beş saniye sarar ve süre sınırlarına kırpar', () => {
    expect(resolveShortcutAction(event({ key: 'ArrowRight' }), context())).toEqual({ type: 'seek', seconds: 25 })
    expect(resolveShortcutAction(event({ key: 'ArrowLeft' }), context())).toEqual({ type: 'seek', seconds: 15 })
    expect(resolveShortcutAction(event({ key: 'ArrowLeft' }), context({ currentTime: 2 }))).toEqual({ type: 'seek', seconds: 0 })
    expect(resolveShortcutAction(event({ key: 'ArrowRight' }), context({ currentTime: 98 }))).toEqual({ type: 'seek', seconds: 100 })
  })

  it('ses tuşları yüzde beş değiştirir, iki basamağa yuvarlar ve kırpar', () => {
    expect(resolveShortcutAction(event({ key: 'ArrowUp' }), context({ volume: 0.333 }))).toEqual({ type: 'setVolume', volume: 0.38 })
    expect(resolveShortcutAction(event({ key: 'ArrowDown' }), context({ volume: 0.333 }))).toEqual({ type: 'setVolume', volume: 0.28 })
    expect(resolveShortcutAction(event({ key: 'ArrowUp' }), context({ volume: 0.99 }))).toEqual({ type: 'setVolume', volume: 1 })
    expect(resolveShortcutAction(event({ key: 'ArrowDown' }), context({ volume: 0.01 }))).toEqual({ type: 'setVolume', volume: 0 })
  })

  it('M, F, N ve P ilgili komutları üretir', () => {
    expect(resolveShortcutAction(event({ key: 'm' }), context())).toEqual({ type: 'toggleMute' })
    expect(resolveShortcutAction(event({ key: 'F' }), context())).toEqual({ type: 'toggleFavorite' })
    expect(resolveShortcutAction(event({ key: 'n' }), context())).toEqual({ type: 'next' })
    expect(resolveShortcutAction(event({ key: 'p' }), context())).toEqual({ type: 'previous' })
  })

  it('parça gerektiren komutları current track yokken yoksayar', () => {
    const empty = context({ hasCurrentTrack: false, canGoNext: false, canGoPrevious: false })
    for (const key of [' ', 'ArrowLeft', 'ArrowRight', 'f', 'n', 'p']) {
      expect(resolveShortcutAction(event({ key }), empty)).toBeNull()
    }
    expect(resolveShortcutAction(event({ key: 'm' }), empty)).toEqual({ type: 'toggleMute' })
    expect(resolveShortcutAction(event({ key: 'ArrowUp' }), empty)).toEqual({ type: 'setVolume', volume: 0.55 })
  })

  it('parça geçişlerini kuyruk sınırlarında yoksayar', () => {
    expect(resolveShortcutAction(event({ key: 'n' }), context({ canGoNext: false }))).toBeNull()
    expect(resolveShortcutAction(event({ key: 'p' }), context({ canGoPrevious: false }))).toBeNull()
  })

  it('seek uygun değilse veya metrikler geçersizse sarma üretmez', () => {
    expect(resolveShortcutAction(event({ key: 'ArrowRight' }), context({ canSeek: false }))).toBeNull()
    expect(resolveShortcutAction(event({ key: 'ArrowRight' }), context({ currentTime: Number.NaN }))).toBeNull()
    expect(resolveShortcutAction(event({ key: 'ArrowRight' }), context({ duration: 0 }))).toBeNull()
    expect(resolveShortcutAction(event({ key: 'ArrowRight' }), context({ duration: Number.POSITIVE_INFINITY }))).toBeNull()
  })

  it('geçersiz ses değeri için komut üretmez', () => {
    expect(resolveShortcutAction(event({ key: 'ArrowUp' }), context({ volume: Number.NaN }))).toBeNull()
    expect(resolveShortcutAction(event({ key: 'ArrowDown' }), context({ volume: Number.POSITIVE_INFINITY }))).toBeNull()
  })

  it.each(['ctrlKey', 'metaKey', 'altKey', 'shiftKey'] as const)('%s basılıyken kısayolu yoksayar', (modifier) => {
    expect(resolveShortcutAction(event({ [modifier]: true } as Partial<ShortcutEventLike>), context())).toBeNull()
  })

  it('defaultPrevented ve busy durumlarını yoksayar', () => {
    expect(resolveShortcutAction(event({ defaultPrevented: true }), context())).toBeNull()
    expect(resolveShortcutAction(event(), context({ busy: true }))).toBeNull()
  })

  it.each([
    { tagName: 'INPUT' },
    { tagName: 'TEXTAREA' },
    { tagName: 'SELECT' },
    { tagName: 'DIV', isContentEditable: true },
    { tagName: 'SPAN', closest: (selector: string) => selector.includes('contenteditable') ? {} : null }
  ])('düzenleme hedefinde kısayolu yoksayar: %o', (target) => {
    expect(resolveShortcutAction(event({ target }), context())).toBeNull()
    expect(resolveShortcutAction(event({ key: 'm', target }), context())).toBeNull()
  })

  it.each([
    { tagName: 'BUTTON' },
    { tagName: 'A' },
    { tagName: 'SUMMARY' },
    { tagName: 'DIV', getAttribute: (name: string) => name === 'role' ? 'button' : null },
    { tagName: 'SPAN', closest: (selector: string) => selector.includes('button') ? {} : null }
  ])('Space için doğal etkileşim hedefini korur: %o', (target) => {
    expect(resolveShortcutAction(event({ target }), context())).toBeNull()
    expect(resolveShortcutAction(event({ key: 'm', target }), context())).toEqual({ type: 'toggleMute' })
  })

  it('yalnızca seek ve volume komutlarında tuş tekrarına izin verir', () => {
    for (const key of [' ', 'm', 'f', 'n', 'p']) {
      expect(resolveShortcutAction(event({ key, repeat: true }), context())).toBeNull()
    }
    expect(resolveShortcutAction(event({ key: 'ArrowRight', repeat: true }), context())).toEqual({ type: 'seek', seconds: 25 })
    expect(resolveShortcutAction(event({ key: 'ArrowDown', repeat: true }), context())).toEqual({ type: 'setVolume', volume: 0.45 })
  })

  it('bilinmeyen tuşu yoksayar', () => {
    expect(resolveShortcutAction(event({ key: 'Enter' }), context())).toBeNull()
    expect(resolveShortcutAction(event({ key: 'x' }), context())).toBeNull()
  })
})
