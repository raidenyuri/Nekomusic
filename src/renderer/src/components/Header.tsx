import type { JSX, ReactElement } from 'react'
import { isAccentId, ACCENT_LABELS, ACCENT_IDS, type AccentId } from '../settings/settings'

function MusicLogo(): JSX.Element {
  return (
    <svg
      className="header-logo"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  )
}

function FolderIcon(): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
    </svg>
  )
}

function FileIcon(): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
    </svg>
  )
}

function PaletteIcon(): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="13.5" cy="6.5" r="0.5" />
      <circle cx="17.5" cy="10.5" r="0.5" />
      <circle cx="8.5" cy="7.5" r="0.5" />
      <circle cx="6.5" cy="12.5" r="0.5" />
      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746.888-1.638.247-.953-.104-1.995-.808-2.53-.735-.571-1.08-1.49-.832-2.332C11.5 14.5 12.5 14 14 14h4a4 4 0 0 0 4-4c0-4.4-4.5-8-10-8z" />
    </svg>
  )
}

function HelpIcon(): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <path d="M12 17h.01" />
    </svg>
  )
}

function SettingsIcon(): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06-2.83 2.83-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21h-4v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06-2.83-2.83.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3v-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06 2.83-2.83.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3h4v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06 2.83 2.83-.06.06A1.65 1.65 0 0 0 19.4 9c.12.36.37.67.7.87.3.18.65.28 1 .3H21v4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  )
}

export interface HeaderProps {
  onOpenFiles?: () => void
  onOpenFolder?: () => void
  busy?: boolean
  accent?: AccentId
  onAccentChange?: (accent: AccentId) => void
  onHelp?: () => void
  helpOpen?: boolean
  onSettings?: () => void
  settingsOpen?: boolean
}

interface HeaderButtonProps {
  label: string
  title: string
  icon: ReactElement
  disabled: boolean
  ariaBusy?: boolean
  ariaHaspopup?: 'dialog'
  ariaExpanded?: boolean
  onClick?: () => void
}

function HeaderButton({ label, title, icon, disabled, ariaBusy, ariaHaspopup, ariaExpanded, onClick }: HeaderButtonProps): JSX.Element {
  return (
    <button
      type="button"
      className="icon-button"
      disabled={disabled}
      aria-label={label}
      aria-busy={ariaBusy ?? false}
      aria-haspopup={ariaHaspopup}
      aria-expanded={ariaExpanded}
      title={title}
      onClick={() => {
        if (!disabled && onClick) {
          onClick()
        }
      }}
    >
      {icon}
      <span aria-hidden="true">{label}</span>
    </button>
  )
}

export default function Header({
  onOpenFiles,
  onOpenFolder,
  busy = false,
  accent = 'purple',
  onAccentChange,
  onHelp,
  helpOpen = false,
  onSettings,
  settingsOpen = false
}: HeaderProps): JSX.Element {
  const accentDisabled = onAccentChange === undefined
  return (
    <header className="header">
      <div className="header-inner">
        <div className="header-brand">
          <span className="header-logo-badge">
            <MusicLogo />
          </span>
          <h1 className="header-title">NekoMusic</h1>
        </div>
        <div className="header-actions">
          <HeaderButton
            label="Dosya Aç"
            title={onOpenFiles && !busy ? 'MP3 dosyalarını seç' : 'Dosya açma şu an meşgul'}
            icon={<FileIcon />}
            disabled={onOpenFiles === undefined || busy}
            ariaBusy={busy}
            onClick={onOpenFiles}
          />
          <HeaderButton
            label="Klasör Aç"
            title={onOpenFolder && !busy ? 'Klasördeki MP3 dosyalarını ekle' : 'Klasör açma şu an meşgul'}
            icon={<FolderIcon />}
            disabled={onOpenFolder === undefined || busy}
            ariaBusy={busy}
            onClick={onOpenFolder}
          />
          <div className="accent-control" data-disabled={accentDisabled} title="Vurgu rengini seç">
            <PaletteIcon />
            <span className="accent-control-label" aria-hidden="true">Renk</span>
            <select
              className="accent-select"
              aria-label="Renk"
              value={accent}
              disabled={accentDisabled}
              onChange={(event) => {
                const nextAccent: unknown = event.target.value
                if (isAccentId(nextAccent)) {
                  onAccentChange?.(nextAccent)
                }
              }}
            >
              {ACCENT_IDS.map((id) => (
                <option key={id} value={id}>{ACCENT_LABELS[id]}</option>
              ))}
            </select>
          </div>
          <HeaderButton
            label="Ayarlar"
            title={onSettings && !busy ? 'Görünüm ayarlarını aç' : 'Ayarlar şu an kullanılamıyor'}
            icon={<SettingsIcon />}
            disabled={onSettings === undefined || busy}
            ariaHaspopup="dialog"
            ariaExpanded={settingsOpen}
            onClick={onSettings}
          />
          <HeaderButton
            label="Yardım"
            title={onHelp && !busy ? 'NekoMusic kullanım yardımını aç' : 'Yardım şu an kullanılamıyor'}
            icon={<HelpIcon />}
            disabled={onHelp === undefined || busy}
            ariaHaspopup="dialog"
            ariaExpanded={helpOpen}
            onClick={onHelp}
          />
        </div>
      </div>
    </header>
  )
}
