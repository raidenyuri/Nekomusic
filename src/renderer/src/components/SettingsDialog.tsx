import { useEffect, useRef, type JSX } from 'react'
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

export interface SettingsDialogProps {
  settings: AppearanceSettings
  onChange: (patch: AppearanceSettingsPatch) => void
  onClose: () => void
  saveError?: string | null
}

export default function SettingsDialog({
  settings,
  onChange,
  onClose,
  saveError = null
}: SettingsDialogProps): JSX.Element {
  const dialogRef = useRef<HTMLElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)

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
              Görünümü ekranına göre ayarla. Değişiklikler anında uygulanır ve bu cihazda kaydedilir.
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

        <p className="settings-footer">
          Bu seçenekler yalnızca görünümü değiştirir; kuyruk, çalma konumu ve oynatma durumu korunur.
          Kapatmak için <kbd>Escape</kbd> tuşunu da kullanabilirsin.
        </p>
      </section>
    </div>
  )
}
