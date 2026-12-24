import type { JSX } from 'react'

interface PixelDecorProps {
  className: string
}

function PixelNote({ className }: PixelDecorProps): JSX.Element {
  return (
    <svg
      className={`pixel-decor ${className}`}
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="currentColor"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6 0h2v2H6zM8 0h6v2H8zM8 2h2v2H8zM12 2h2v8h-2zM4 8h2v2H4zM2 10h6v2H2zM0 12h6v4H0zM12 10h4v2h-4zM14 12h2v4h-2z" />
    </svg>
  )
}

function PixelStar({ className }: PixelDecorProps): JSX.Element {
  return (
    <svg
      className={`pixel-decor ${className}`}
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="currentColor"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6 0h4v6h6v4h-6v6H6v-6H0V6h6z" />
    </svg>
  )
}

function PixelCat({ className }: PixelDecorProps): JSX.Element {
  return (
    <svg
      className={`pixel-decor ${className}`}
      width="32"
      height="32"
      viewBox="0 0 16 16"
      fill="currentColor"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M2 0h3v3h6V0h3v5h1v4h1v4h-2v2h-2v1H4v-1H2v-2H0V9h1V5h1z" />
      <path d="M5 7h2v2H5zM10 7h2v2h-2zM8 10h1v1H8z" fill="var(--surface)" />
    </svg>
  )
}

/** Cover köşelerindeki statik, ekran okuyucudan gizli pixel detayları. */
export function CoverPixelDecor(): JSX.Element {
  return (
    <>
      <PixelNote className="pixel-decor--cover-note" />
      <PixelStar className="pixel-decor--cover-star" />
    </>
  )
}

/** Boş kuyruğun arkasında kalan seyrek pixel kedi ve yıldızlar. */
export function QueuePixelDecor(): JSX.Element {
  return (
    <>
      <PixelStar className="pixel-decor--queue-star-left" />
      <PixelCat className="pixel-decor--queue-cat" />
      <PixelStar className="pixel-decor--queue-star-right" />
    </>
  )
}
