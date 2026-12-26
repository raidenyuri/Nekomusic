import { useCallback, useEffect, useRef, useState } from 'react'
import {
  createDisabledUpdateState,
  type NekoUpdateApi,
  type UpdateStateDto
} from '../../../shared/update'

export interface UpdateSettingsController {
  state: UpdateStateDto | null
  error: string | null
  checkForUpdates: () => Promise<void>
  installUpdate: () => Promise<void>
}

/** Main process'teki updater durumunu renderer'a dar bir API ile taşır. */
export function useUpdateSettings(api: NekoUpdateApi | undefined): UpdateSettingsController {
  const [state, setState] = useState<UpdateStateDto | null>(() => (
    api ? null : createDisabledUpdateState()
  ))
  const [error, setError] = useState<string | null>(null)
  const mountedRef = useRef(false)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    let active = true
    let receivedEvent = false
    let unsubscribe: (() => void) | undefined

    // IPC kurulumu ve ilk durum yüklemesi async boundary içinde başlar;
    // effect gövdesi senkron bir render zinciri oluşturmaz.
    void Promise.resolve().then(() => {
      if (!active || !mountedRef.current) {
        return
      }
      setError(null)
      if (!api) {
        setState(createDisabledUpdateState())
        return
      }

      setState(null)
      try {
        unsubscribe = api.subscribe((next) => {
          receivedEvent = true
          if (active && mountedRef.current) {
            setState(next)
          }
        })
        void api.getState().then((next) => {
          if (!receivedEvent && active && mountedRef.current) {
            setState(next)
          }
        }).catch(() => {
          if (active && mountedRef.current) {
            setState(createDisabledUpdateState())
            setError('Güncelleme durumu alınamadı. Tekrar denemek için kontrol düğmesini kullanabilirsin.')
          }
        })
      } catch {
        if (active && mountedRef.current) {
          setState(createDisabledUpdateState())
          setError('Güncelleme durumu alınamadı. Tekrar denemek için kontrol düğmesini kullanabilirsin.')
        }
      }
    })

    return () => {
      active = false
      unsubscribe?.()
    }
  }, [api])

  const checkForUpdates = useCallback(async (): Promise<void> => {
    if (!api) {
      return
    }
    setError(null)
    setState((current) => current
      ? { ...current, status: 'checking', progress: null, message: 'Güncellemeler kontrol ediliyor…' }
      : current)
    try {
      const next = await api.checkForUpdates()
      if (mountedRef.current) {
        setState(next)
      }
    } catch {
      if (mountedRef.current) {
        const message = 'Güncelleme kontrolü başlatılamadı. Lütfen tekrar dene.'
        setState((current) => {
          const next = current ?? createDisabledUpdateState()
          const status: UpdateStateDto['status'] = next.status === 'downloaded'
            ? 'downloaded'
            : next.mode === 'disabled' ? 'disabled' : 'error'
          return {
            ...next,
            status,
            progress: null,
            message,
            promptOpen: false
          }
        })
        setError(message)
      }
    }
  }, [api])

  const installUpdate = useCallback(async (): Promise<void> => {
    if (!api) {
      return
    }
    setError(null)
    try {
      const next = await api.installUpdate()
      if (mountedRef.current) {
        setState(next)
      }
    } catch {
      if (mountedRef.current) {
        setError('Kurulum onay penceresi açılamadı. Lütfen tekrar dene.')
      }
    }
  }, [api])

  return { state, error, checkForUpdates, installUpdate }
}
