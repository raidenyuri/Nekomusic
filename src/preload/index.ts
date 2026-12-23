import { contextBridge } from 'electron'

const api = {
  version: 'stage-1'
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('neko', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // contextIsolation kapalıysa hiçbir şey expose edilmez.
}
