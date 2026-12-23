import type { AudioAdapter } from './engine'

export function createHtmlAudioAdapter(): AudioAdapter {
  const element = new Audio()

  return {
    element,
    load(): void {
      element.load()
    },
    play(): Promise<void> {
      return element.play()
    },
    pause(): void {
      element.pause()
    },
    get currentTime(): number {
      return element.currentTime
    },
    set currentTime(seconds: number) {
      element.currentTime = seconds
    },
    get duration(): number {
      return element.duration
    },
    get volume(): number {
      return element.volume
    },
    set volume(value: number) {
      element.volume = value
    },
    get muted(): boolean {
      return element.muted
    },
    set muted(value: boolean) {
      element.muted = value
    }
  }
}
