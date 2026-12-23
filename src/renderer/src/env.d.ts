export {}

declare global {
  interface Window {
    neko: Readonly<{ version: string }>
  }
}
