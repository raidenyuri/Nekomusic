export type ShortcutAction =
  | { type: 'togglePlay' }
  | { type: 'seek'; seconds: number }
  | { type: 'setVolume'; volume: number }
  | { type: 'toggleMute' }
  | { type: 'toggleFavorite' }
  | { type: 'next' }
  | { type: 'previous' }

export interface ShortcutEventLike {
  readonly key: string
  readonly repeat: boolean
  readonly defaultPrevented: boolean
  readonly ctrlKey: boolean
  readonly metaKey: boolean
  readonly altKey: boolean
  readonly shiftKey: boolean
  readonly target: unknown
}

export interface ShortcutContext {
  readonly busy: boolean
  readonly hasCurrentTrack: boolean
  readonly canSeek: boolean
  readonly currentTime: number
  readonly duration: number
  readonly volume: number
  readonly canGoNext: boolean
  readonly canGoPrevious: boolean
}

interface ShortcutTarget {
  readonly tagName?: unknown
  readonly isContentEditable?: unknown
  readonly getAttribute?: (name: string) => unknown
  readonly closest?: (selector: string) => unknown
}

const EDITABLE_SELECTOR = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])'
const NATIVE_SPACE_SELECTOR = 'button, a, summary, [role="button"]'

function asTarget(value: unknown): ShortcutTarget | null {
  return (typeof value === 'object' && value !== null) || typeof value === 'function'
    ? value as ShortcutTarget
    : null
}

function tagName(target: ShortcutTarget): string {
  return typeof target.tagName === 'string' ? target.tagName.toLowerCase() : ''
}

function isEditableTarget(value: unknown): boolean {
  const target = asTarget(value)
  if (!target) {
    return false
  }
  const tag = tagName(target)
  return tag === 'input' || tag === 'textarea' || tag === 'select' ||
    target.isContentEditable === true || Boolean(target.closest?.(EDITABLE_SELECTOR))
}

function isNativeSpaceTarget(value: unknown): boolean {
  const target = asTarget(value)
  if (!target) {
    return false
  }
  const tag = tagName(target)
  return tag === 'button' || tag === 'a' || tag === 'summary' ||
    target.getAttribute?.('role') === 'button' || Boolean(target.closest?.(NATIVE_SPACE_SELECTOR))
}

function seekTarget(context: ShortcutContext, offset: number): number | null {
  if (
    !context.hasCurrentTrack ||
    !context.canSeek ||
    !Number.isFinite(context.currentTime) ||
    context.currentTime < 0 ||
    !Number.isFinite(context.duration) ||
    context.duration <= 0
  ) {
    return null
  }
  return Math.min(context.duration, Math.max(0, context.currentTime + offset))
}

function volumeTarget(value: number, offset: number): number | null {
  if (!Number.isFinite(value)) {
    return null
  }
  const clamped = Math.min(1, Math.max(0, value + offset))
  return Math.round(clamped * 100) / 100
}

/**
 * Klavye olayını saf bir komuta çevirir. DOM'a erişim yalnızca hedefi
 * okumak içindir; oynatma ve kalıcılık yan etkileri App katmanında uygulanır.
 */
export function resolveShortcutAction(
  event: ShortcutEventLike,
  context: ShortcutContext
): ShortcutAction | null {
  if (
    event.defaultPrevented ||
    context.busy ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.shiftKey ||
    isEditableTarget(event.target)
  ) {
    return null
  }

  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
  let action: ShortcutAction | null = null

  switch (key) {
    case ' ':
    case 'Spacebar':
      if (!context.hasCurrentTrack || isNativeSpaceTarget(event.target)) {
        return null
      }
      action = { type: 'togglePlay' }
      break
    case 'ArrowLeft': {
      const seconds = seekTarget(context, -5)
      if (seconds === null) {
        return null
      }
      action = { type: 'seek', seconds }
      break
    }
    case 'ArrowRight': {
      const seconds = seekTarget(context, 5)
      if (seconds === null) {
        return null
      }
      action = { type: 'seek', seconds }
      break
    }
    case 'ArrowUp': {
      const volume = volumeTarget(context.volume, 0.05)
      if (volume === null) {
        return null
      }
      action = { type: 'setVolume', volume }
      break
    }
    case 'ArrowDown': {
      const volume = volumeTarget(context.volume, -0.05)
      if (volume === null) {
        return null
      }
      action = { type: 'setVolume', volume }
      break
    }
    case 'm':
      action = { type: 'toggleMute' }
      break
    case 'f':
      if (!context.hasCurrentTrack) {
        return null
      }
      action = { type: 'toggleFavorite' }
      break
    case 'n':
      if (!context.hasCurrentTrack || !context.canGoNext) {
        return null
      }
      action = { type: 'next' }
      break
    case 'p':
      if (!context.hasCurrentTrack || !context.canGoPrevious) {
        return null
      }
      action = { type: 'previous' }
      break
    default:
      return null
  }

  if (!action) {
    return null
  }
  if (event.repeat && action.type !== 'seek' && action.type !== 'setVolume') {
    return null
  }
  return action
}
