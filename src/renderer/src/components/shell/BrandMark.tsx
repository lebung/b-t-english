// B&T logo mark: same artwork as build/logo.svg (the app icon), drawn inline so it stays sharp at any size.
// The B&T letters never change; the tile colour and the mark under the letters come from the mode's look
// (declared by the module that brings the mode, see lib/modes.ts).
import type { AppMode } from '@shared/types'
import { modeEntry } from '../../lib/modes'

export function BrandMark({ className, mode }: { className?: string; mode?: AppMode }) {
  const { id, look } = modeEntry(mode ?? (document.documentElement.dataset.mode as AppMode | undefined))
  return (
    <svg viewBox="0 0 256 256" className={className} aria-hidden="true" focusable="false" data-brand-mode={id}>
      <rect x="8" y="8" width="240" height="240" rx="56" style={{ fill: look.brand.bg, transition: 'fill 200ms' }} />
      <g fill="none" stroke="#FFFFFF" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round">
        <path d="M54 56 H206" />
        <path d="M54 56 V168" />
        <path d="M84 56 A26 26 0 0 1 84 108 H54" />
        <path d="M54 108 H90 A30 30 0 0 1 90 168 H54" />
        <path d="M172 56 V170" />
      </g>
      <g fill="none" stroke={look.brand.mark} strokeLinecap="round" strokeLinejoin="round">
        {look.brand.marks.map((m) => (
          <path key={m.d} d={m.d} strokeWidth={m.width} />
        ))}
      </g>
    </svg>
  )
}
