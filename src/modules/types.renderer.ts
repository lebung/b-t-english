// Contract every feature module implements on the renderer side.
import type { LucideIcon } from 'lucide-react'
import type { ComponentType, LazyExoticComponent } from 'react'
import type { AppMode } from '@shared/types'

export interface ModuleRoute {
  /** Router path, e.g. '/listening' or '/listening/:trackId'. */
  path: string
  Component: LazyExoticComponent<ComponentType> | ComponentType
}

export interface ModuleNavItem {
  path: string
  label: { en: string; vi: string }
  icon: LucideIcon
  group: 'home' | 'skills' | 'play' | 'progress'
  order: number
  /** Optional badge, e.g. number of due cards (read from the global store). */
  badge?: 'dueCards'
  /** Which mode shows this entry (default: English). */
  mode?: AppMode
}

type Text = { en: string; vi: string }

/**
 * How a learning mode looks. The B&T letters of the logo never change; everything here does. A module that brings a
 * mode declares it in `modeHome.look`, and the shell, the logo, the mode menu and the colours read it from there.
 */
export interface ModeLook {
  /** Position in the mode menu. */
  order: number
  /** Name in the mode menu, e.g. "Tiếng Anh". */
  name: Text
  /** Word after "B&T" in the sidebar, e.g. "English". */
  word: string
  /** One line in the mode menu. */
  desc: Text
  /** Short line under the logo. */
  tag: Text
  icon: LucideIcon
  /** Accent colour in the dark and the light theme. Omit it to use the learner's unlocked accent colours. */
  accent?: { dark: string; light: string }
  /**
   * Logo tile colour, colour of the mark under the B&T letters, and that mark as SVG strokes in the logo's 256×256
   * box (keep them between y 176 and 232, under the letters).
   */
  brand: { bg: string; mark: string; marks: { d: string; width: number }[] }
  /** CSS font-family of headings and the mode word (body text is always Segoe UI). Omit for Segoe UI Display. */
  displayFont?: string
}

export interface ModuleRenderer {
  id: string
  routes: ModuleRoute[]
  nav?: ModuleNavItem[]
  /** Invisible component mounted once inside the shell on every page (e.g. habit tracking). */
  Background?: ComponentType
  /**
   * The module brings a learning mode: its start page, its look and, optionally, its own level widget in the top bar
   * (without one the top bar shows the XP level). To add a mode: add its id to APP_MODES and declare this.
   */
  modeHome?: { mode: AppMode; path: string; TopBar?: ComponentType; look: ModeLook }
}
