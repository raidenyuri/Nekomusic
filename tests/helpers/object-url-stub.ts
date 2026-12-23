import { vi } from 'vitest'

let counter = 0
let revokeSpy: ReturnType<typeof vi.fn> | null = null
let createSpy: ReturnType<typeof vi.fn> | null = null

/**
 * jsdom URL.createObjectURL uygulamadığı için registry testlerinde
 * stub sağlar. restoreObjectUrl ile temizlenir.
 */
export function createObjectUrlStub(): void {
  counter = 0
  const original = URL as unknown as Record<string, unknown>
  createSpy = vi.fn(() => {
    counter += 1
    return `blob:app-test-${counter}`
  })
  revokeSpy = vi.fn()
  original.createObjectURL = createSpy
  original.revokeObjectURL = revokeSpy
}

export function restoreObjectUrl(): void {
  const original = URL as unknown as Record<string, unknown>
  delete original.createObjectURL
  delete original.revokeObjectURL
  createSpy = null
  revokeSpy = null
}

export function getObjectUrlSpies(): { createSpy: ReturnType<typeof vi.fn>; revokeSpy: ReturnType<typeof vi.fn> } | null {
  if (!createSpy || !revokeSpy) {
    return null
  }
  return { createSpy, revokeSpy }
}
