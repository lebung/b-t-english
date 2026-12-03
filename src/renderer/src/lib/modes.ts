// Learning modes, read from the modules that bring them (`modeHome` in each module's renderer manifest). Nothing
// here knows a mode by name except the default: adding a mode is adding a module.
import type { ComponentType } from 'react'
import { MODULES_RENDERER } from '@modules/registry.renderer'
import type { ModeLook } from '@modules/types.renderer'
import type { AppMode } from '@shared/types'

export interface ModeEntry {
  id: AppMode
  /** Start page of the mode. */
  path: string
  TopBar?: ComponentType
  look: ModeLook
}

/** The mode a fresh install starts in, and the fallback for an unknown mode id. */
export const DEFAULT_MODE: AppMode = 'english'

export const MODES: ModeEntry[] = MODULES_RENDERER.flatMap((m) =>
  m.modeHome ? [{ id: m.modeHome.mode, path: m.modeHome.path, TopBar: m.modeHome.TopBar, look: m.modeHome.look }] : [],
).sort((a, b) => a.look.order - b.look.order)

export function modeEntry(id: AppMode | undefined): ModeEntry {
  return MODES.find((m) => m.id === id) ?? MODES.find((m) => m.id === DEFAULT_MODE) ?? MODES[0]!
}

/** Colour of a mode in menus: its accent, or (for a mode on the learner's accent) its logo colours. */
export function modeColour(look: ModeLook, dark: boolean): string {
  if (look.accent) return dark ? look.accent.dark : look.accent.light
  return dark ? look.brand.mark : look.brand.bg
}

/**
 * Applies a mode's design language to the page: accent colour (unless the mode uses the learner's accent), heading
 * face and logo colours as CSS variables on <html> (inline, so they win over the theme's data-accent rules), plus
 * `--mode-<id>` for every mode (menu icons) and `data-mode` for tests and mode-specific CSS.
 */
export function applyModeTheme(root: HTMLElement, mode: AppMode | undefined, dark: boolean) {
  const { id, look } = modeEntry(mode)
  const set = (name: string, value: string | undefined) =>
    value ? root.style.setProperty(name, value) : root.style.removeProperty(name)
  root.dataset.mode = id
  set('--accent', look.accent ? (dark ? look.accent.dark : look.accent.light) : undefined)
  set('--display-font', look.displayFont)
  set('--brand-bg', look.brand.bg)
  set('--brand-mark', look.brand.mark)
  for (const m of MODES) set(`--mode-${m.id}`, modeColour(m.look, dark))
}
