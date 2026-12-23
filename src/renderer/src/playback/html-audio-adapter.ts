import type { AudioAdapter } from './engine'

export function createHtmlAudioAdapter(): AudioAdapter {
  const element = new Audio()

  return {
    element,
    setSource(src: string): void {
      element.src = src
    },
    load(): void {
      element.load()
    },
    play(): Promise<void> {
      return element.play()
    },
    pause(): void {
      element.pause()
    },
    reset(): void {
      element.removeAttribute('src')
      element.load()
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
    set volume(value: number) {
      element.volume = value
    },
    get volume(): number {
      return element.volume
    },
    set muted(value: boolean) {
      element.muted = value
    },
    get muted(): boolean {
      return element.muted
    }
  }
}
