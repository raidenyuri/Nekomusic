import { useEffect, useRef, type JSX } from 'react'
import type { NekoUpdateApi, UpdateStateDto } from '../../../shared/update'
import { useUpdateSettings } from '../settings/update'
import {
  DENSITY_IDS,
  LAYOUT_IDS,
  MOTION_IDS,
  ACCENT_IDS,
  ACCENT_LABELS,
  isDensityId,
  isLayoutId,
  isMotionId,
  isAccentId,
  type AppearanceSettings,
  type AppearanceSettingsPatch,
  type DensityId,
  type LayoutId,
  type MotionId
} from '../settings/settings'

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(', ')

const DENSITY_LABELS: Record<DensityId, string> = {
  comfortable: 'Rahat',
  compact: 'Kompakt'
}

const LAYOUT_LABELS: Record<LayoutId, string> = {
  fluid: 'Akışkan',
  centered: 'Ortalanmış'
}

const MOTION_LABELS: Record<MotionId, string> = {
  system: 'Sistem tercihi',
  reduce: 'Azaltılmış hareket'
}

function getUpdateStatusMessage(
  state: UpdateStateDto | null,
  loading: boolean,
  error: string | null
): string {
  if (error) {
    return error
  }
  if (loading || !state) {
    return 'Güncelleme durumu yükleniyor…'
  }
  if (state.message) {
    return state.message
  }
  if (state.status === 'error') {
    return 'Güncelleme işlemi başarısız. Lütfen tekrar dene.'
  }
  if (state.mode === 'disabled') {
    return 'Bu paket otomatik güncellemeyi desteklemiyor. Updater içeren NSIS kurulumunu kullan; portable exe desteklenmez.'
  }
  if (state.currentVersion) {
    return `Mevcut sürüm: ${state.currentVersion}. Güncellemeleri elle kontrol edebilirsin.`
  }
  return 'Güncellemeleri elle kontrol edebilirsin.'
}

export interface SettingsDialogProps {
  settings: AppearanceSettings
  onChange: (patch: AppearanceSettingsPatch) => void
  onClose: () => void
  saveError?: string | null
  updateApi?: NekoUpdateApi
}

export default function SettingsDialog({
  settings,
  onChange,
  onClose,
  saveError = null,
  updateApi
}: SettingsDialogProps): JSX.Element {
  const dialogRef = useRef<HTMLElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const {
    state: updateState,
    error: updateError,
    checkForUpdates,
    installUpdate
  } = useUpdateSettings(updateApi)

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
    closeButtonRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onClose()
        return
      }
      if (event.key !== 'Tab') {
        return
      }

      const dialog = dialogRef.current
      if (!dialog) {
        return
      }
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (!first || !last) {
        event.preventDefault()
        dialog.focus()
        return
      }

      const active = document.activeElement
      if (!dialog.contains(active)) {
        event.preventDefault()
        first.focus()
      } else if (event.shiftKey && active === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown, true)
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true)
      previousFocus?.focus()
    }
  }, [onClose])

  const updateLoading = updateApi !== undefined && updateState === null && updateError === null
  const updateBusy = updateLoading ||
    updateState?.status === 'checking' ||
    updateState?.status === 'downloading' ||
    updateState?.promptOpen === true
  const updateCheckDisabled = updateApi === undefined || updateBusy ||
    updateState?.status === 'downloaded' ||
    (updateState?.mode === 'disabled' && updateError === null)
  const updateStatusMessage = getUpdateStatusMessage(updateState, updateLoading, updateError)
  const updateHasError = updateError !== null || updateState?.status === 'error'

  return (
    <div
      className="settings-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
    >
      <section
        ref={dialogRef}
        className="settings-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        aria-describedby="settings-description"
        tabIndex={-1}
      >
        <div className="settings-dialog-header">
          <div>
            <h2 id="settings-title">NekoMusic Ayarları</h2>
            <p id="settings-description">
              Görünüm seçeneklerini ekranına göre ayarla; güncellemeleri de buradan kontrol et. Görünüm değişiklikleri anında uygulanır ve bu cihazda kaydedilir.
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="icon-button settings-close"
            aria-label="Ayarları kapat"
            onClick={onClose}
          >
            Kapat
          </button>
        </div>

        {saveError ? <p className="settings-save-error" role="alert">{saveError}</p> : null}

        <div className="settings-form">
          <div className="settings-field">
            <label htmlFor="settings-accent">Vurgu rengi</label>
            <select
              id="settings-accent"
              value={settings.accent}
              onChange={(event) => {
                const next: unknown = event.target.value
                if (isAccentId(next)) {
                  onChange({ accent: next })
                }
              }}
            >
              {ACCENT_IDS.map((id) => <option key={id} value={id}>{ACCENT_LABELS[id]}</option>)}
            </select>
            <p>AMOLED siyah zemin korunur; yalnızca vurgu rengi değişir. Header’daki hızlı Renk seçicisi de aynı ayarı kullanır.</p>
          </div>

          <div className="settings-field">
            <label htmlFor="settings-density">Yoğunluk</label>
            <select
              id="settings-density"
              value={settings.density}
              onChange={(event) => {
                const next: unknown = event.target.value
                if (isDensityId(next)) {
                  onChange({ density: next })
                }
              }}
            >
              {DENSITY_IDS.map((id) => <option key={id} value={id}>{DENSITY_LABELS[id]}</option>)}
            </select>
            <p>Rahat geniş aralıklar kullanır; Kompakt panel aralıklarını daraltır.</p>
          </div>

          <div className="settings-field">
            <label htmlFor="settings-layout">Yerleşim genişliği</label>
            <select
              id="settings-layout"
              value={settings.layout}
              onChange={(event) => {
                const next: unknown = event.target.value
                if (isLayoutId(next)) {
                  onChange({ layout: next })
                }
              }}
            >
              {LAYOUT_IDS.map((id) => <option key={id} value={id}>{LAYOUT_LABELS[id]}</option>)}
            </select>
            <p>Akışkan pencereyi kullanır; Ortalanmış içeriği 1320 px ile sınırlar.</p>
          </div>

          <div className="settings-field">
            <label htmlFor="settings-motion">Hareket</label>
            <select
              id="settings-motion"
              value={settings.motion}
              onChange={(event) => {
                const next: unknown = event.target.value
                if (isMotionId(next)) {
                  onChange({ motion: next })
                }
              }}
            >
              {MOTION_IDS.map((id) => <option key={id} value={id}>{MOTION_LABELS[id]}</option>)}
            </select>
            <p>Sistem tercihi Windows ayarını izler; Azaltılmış hareket animasyonları kapatır.</p>
          </div>
        </div>

        <section className="settings-update" aria-labelledby="settings-update-title">
          <div className="settings-update-header">
            <div>
              <h3 id="settings-update-title">Güncelleme</h3>
              <p>GitHub Releases üzerindeki yeni stable sürümü uygulama içinden tara ve indir.</p>
            </div>
            <button
              type="button"
              className="settings-update-button"
              disabled={updateCheckDisabled}
              aria-busy={updateBusy}
              onClick={() => {
                void checkForUpdates()
              }}
            >
              Güncellemeleri kontrol et
            </button>
          </div>

          {updateState?.currentVersion ? (
            <p className="settings-update-version">Mevcut sürüm: {updateState.currentVersion}</p>
          ) : null}
          <p
            className="settings-update-status"
            data-tone={updateHasError ? 'error' : 'normal'}
            role={updateHasError ? 'alert' : 'status'}
            aria-live="polite"
          >
            {updateStatusMessage}
          </p>

          {updateState?.status === 'downloading' && updateState.progress !== null ? (
            <div className="settings-update-progress-row">
              <progress
                className="settings-update-progress"
                max={100}
                value={updateState.progress}
                aria-label="Güncelleme indirme ilerlemesi"
              />
              <span>%{Math.round(updateState.progress)}</span>
            </div>
          ) : null}

          {updateState?.status === 'downloaded' ? (
            <div className="settings-update-actions">
              <button
                type="button"
                className="settings-update-button"
                disabled={updateState.promptOpen}
                onClick={() => {
                  void installUpdate()
                }}
              >
                {updateState.promptOpen ? 'Kurulum onayı pencerede' : 'Kurulum onayını aç'}
              </button>
            </div>
          ) : null}

          {updateState?.mode === 'unsigned' ? (
            <p className="settings-update-warning">
              İmzasız güncelleme: Authenticode yayıncı doğrulaması yapılmaz. Kurulumu yalnızca güvendiğin release için onayla.
            </p>
          ) : null}
        </section>

        <p className="settings-footer">
          Görünüm seçenekleri yalnızca görünümü değiştirir; kuyruk, çalma konumu ve oynatma durumu korunur.
          Kapatmak için <kbd>Escape</kbd> tuşunu da kullanabilirsin.
        </p>
      </section>
    </div>
  )
}
