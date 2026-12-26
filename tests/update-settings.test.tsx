import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SettingsDialog from '@renderer/components/SettingsDialog'
import type { AppearanceSettings } from '@renderer/settings/settings'
import type { NekoUpdateApi, UpdateStateDto } from '../src/shared/update'

const defaults: AppearanceSettings = {
  accent: 'purple',
  density: 'comfortable',
  layout: 'fluid',
  motion: 'system'
}

function makeState(patch: Partial<UpdateStateDto> = {}): UpdateStateDto {
  return {
    mode: 'signed',
    currentVersion: '0.3.0',
    status: 'idle',
    version: null,
    progress: null,
    message: null,
    promptOpen: false,
    ...patch
  }
}

function renderDialog(updateApi?: NekoUpdateApi) {
  return render(
    <SettingsDialog
      settings={defaults}
      onChange={vi.fn()}
      onClose={vi.fn()}
      updateApi={updateApi}
    />
  )
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('SettingsDialog güncelleme bölümü', () => {
  it('updater API’si yoksa kontrolü devre dışı bırakır ve nedeni açıklar', () => {
    renderDialog()

    const button = screen.getByRole('button', { name: 'Güncellemeleri kontrol et' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    expect(screen.getByRole('status').textContent).toContain('portable exe desteklenmez')
  })

  it('manuel taramayı başlatır ve indirme yüzdesini gösterir', async () => {
    let current = makeState()
    let listener: ((state: UpdateStateDto) => void) | undefined
    const unsubscribe = vi.fn()
    const checkForUpdates = vi.fn(async () => {
      current = {
        ...current,
        status: 'downloading',
        version: '0.4.0',
        progress: 42,
        message: 'NekoMusic 0.4.0 indiriliyor…'
      }
      listener?.(current)
      return current
    })
    const api: NekoUpdateApi = {
      getState: vi.fn(async () => current),
      checkForUpdates,
      installUpdate: vi.fn(async () => current),
      subscribe: vi.fn((next) => {
        listener = next
        return unsubscribe
      })
    }
    const { unmount } = renderDialog(api)
    const button = screen.getByRole('button', { name: 'Güncellemeleri kontrol et' }) as HTMLButtonElement
    await waitFor(() => expect(button.disabled).toBe(false))

    fireEvent.click(button)

    await waitFor(() => expect(checkForUpdates).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByText(/%42/)).toBeDefined())
    const progress = screen.getByLabelText('Güncelleme indirme ilerlemesi') as HTMLProgressElement
    expect(progress.value).toBe(42)
    unmount()
    expect(unsubscribe).toHaveBeenCalledTimes(1)
  })

  it('kontrol IPC hatasında yeniden deneme düğmesini kullanılabilir bırakır', async () => {
    const current = makeState()
    const checkForUpdates = vi.fn(async () => current)
    checkForUpdates.mockRejectedValueOnce(new Error('IPC kapalı'))
    const api: NekoUpdateApi = {
      getState: vi.fn(async () => current),
      checkForUpdates,
      installUpdate: vi.fn(async () => current),
      subscribe: vi.fn(() => vi.fn())
    }
    renderDialog(api)

    const button = screen.getByRole('button', { name: 'Güncellemeleri kontrol et' }) as HTMLButtonElement
    await waitFor(() => expect(button.disabled).toBe(false))
    fireEvent.click(button)

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('tekrar dene'))
    await waitFor(() => expect(button.disabled).toBe(false))
    fireEvent.click(button)
    await waitFor(() => expect(checkForUpdates).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  it('indirilen imzasız güncelleme için uyarı ve native onay düğmesi gösterir', async () => {
    let current = makeState({
      mode: 'unsigned',
      status: 'downloaded',
      version: '0.4.0',
      progress: 100,
      message: 'NekoMusic 0.4.0 indirildi.'
    })
    let listener: ((state: UpdateStateDto) => void) | undefined
    const installUpdate = vi.fn(async () => {
      current = { ...current, promptOpen: true }
      listener?.(current)
      return current
    })
    const api: NekoUpdateApi = {
      getState: vi.fn(async () => current),
      checkForUpdates: vi.fn(async () => current),
      installUpdate,
      subscribe: vi.fn((next) => {
        listener = next
        return vi.fn()
      })
    }
    renderDialog(api)

    const installButton = await screen.findByRole('button', { name: 'Kurulum onayını aç' })
    expect(screen.getByText(/Authenticode yayıncı doğrulaması yapılmaz/)).toBeDefined()
    fireEvent.click(installButton)

    await waitFor(() => expect(installUpdate).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Kurulum onayı pencerede' })).toBeDefined())
    expect((screen.getByRole('button', { name: 'Kurulum onayı pencerede' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
