// B&T logo mark: same artwork as build/logo.svg (the app icon), drawn inline so it stays sharp at any size.
// The B&T letters never change; the tile colour and the mark under the letters follow the learning mode
// (English: the smile curve, Programming: a terminal prompt, ISTQB: a check mark). Colours come from the
// --brand-bg / --brand-mark variables of the current mode (styles.css), or from `mode` when given.
import type { AppMode } from '@shared/types'

const MODE_COLOURS: Record<AppMode, { bg: string; mark: string }> = {
  english: { bg: '#005FB8', mark: '#60CDFF' },
  code: { bg: '#0E7A4E', mark: '#8AF0BD' },
  istqb: { bg: '#4B3FB8', mark: '#FFC857' },
}

export function BrandMark({ className, mode }: { className?: string; mode?: AppMode }) {
  const shown = mode ?? (document.documentElement.dataset.mode as AppMode | undefined) ?? 'english'
  const bg = mode ? MODE_COLOURS[mode].bg : 'var(--brand-bg)'
  const mark = mode ? MODE_COLOURS[mode].mark : 'var(--brand-mark)'
  return (
    <svg viewBox="0 0 256 256" className={className} aria-hidden="true" focusable="false" data-brand-mode={shown}>
      <rect x="8" y="8" width="240" height="240" rx="56" style={{ fill: bg, transition: 'fill 200ms' }} />
      <g fill="none" stroke="#FFFFFF" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round">
        <path d="M54 56 H206" />
        <path d="M54 56 V168" />
        <path d="M84 56 A26 26 0 0 1 84 108 H54" />
        <path d="M54 108 H90 A30 30 0 0 1 90 168 H54" />
        <path d="M172 56 V170" />
      </g>
      <g fill="none" style={{ stroke: mark }} strokeLinecap="round" strokeLinejoin="round">
        {shown === 'code' ? (
          <>
            <path d="M56 188 L80 204 L56 220" strokeWidth="14" />
            <path d="M100 220 H150" strokeWidth="14" />
          </>
        ) : shown === 'istqb' ? (
          <path d="M60 200 L88 222 L150 182" strokeWidth="16" />
        ) : (
          <path d="M50 204 C100 218 160 216 206 188" strokeWidth="14" />
        )}
      </g>
    </svg>
  )
}
