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

export interface ModuleRenderer {
  id: string
  routes: ModuleRoute[]
  nav?: ModuleNavItem[]
  /** Invisible component mounted once inside the shell on every page (e.g. habit tracking). */
  Background?: ComponentType
  /** The module is the home of a mode other than English: its start page and its top-bar level widget. */
  modeHome?: { mode: AppMode; path: string; TopBar: ComponentType }
}
