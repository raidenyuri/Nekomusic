import { useState, type JSX, type ReactNode } from 'react'

export interface TrackCoverProps {
  coverUrl?: string | null
  className?: string
  playing?: boolean
  /** Kapak yoksa veya image decode hata verirse gösterilen mevcut görünüm. */
  children?: ReactNode
  /** Dalga gibi kapak görseli değişse de korunacak dekoratif katman. */
  overlay?: ReactNode
}

export default function TrackCover({
  coverUrl = null,
  className = '',
  playing,
  children = null,
  overlay = null
}: TrackCoverProps): JSX.Element {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const imageUrl = coverUrl && failedUrl !== coverUrl ? coverUrl : null
  const classes = ['track-cover', className].filter(Boolean).join(' ')

  return (
    <span
      className={classes}
      data-playing={playing === undefined ? undefined : playing ? 'true' : 'false'}
      aria-hidden="true"
    >
      {imageUrl ? (
        <img
          className="track-cover-image"
          src={imageUrl}
          alt=""
          draggable={false}
          onError={() => {
            setFailedUrl(imageUrl)
          }}
        />
      ) : children}
      {overlay}
    </span>
  )
}
