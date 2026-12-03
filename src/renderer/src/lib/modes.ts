// Các chế độ học lấy từ module mang tới (`modeHome` trong manifest); thêm chế độ = thêm module
import type { ComponentType } from 'react'
import { MODULES_RENDERER } from '@modules/registry.renderer'
import type { ModeLook } from '@modules/types.renderer'
import type { AppMode } from '@shared/types'

export interface ModeEntry {
  id: AppMode
  path: string
  TopBar?: ComponentType
  look: ModeLook
}

// Chế độ của bản cài mới và dự phòng khi id chế độ không rõ
export const DEFAULT_MODE: AppMode = 'english'

export const MODES: ModeEntry[] = MODULES_RENDERER.flatMap((m) =>
  m.modeHome ? [{ id: m.modeHome.mode, path: m.modeHome.path, TopBar: m.modeHome.TopBar, look: m.modeHome.look }] : [],
).sort((a, b) => a.look.order - b.look.order)

export function modeEntry(id: AppMode | undefined): ModeEntry {
  return MODES.find((m) => m.id === id) ?? MODES.find((m) => m.id === DEFAULT_MODE) ?? MODES[0]!
}

// Màu của chế độ trong menu: accent, hoặc màu logo nếu chế độ dùng accent của học viên
export function modeColour(look: ModeLook, dark: boolean): string {
  if (look.accent) return dark ? look.accent.dark : look.accent.light
  return dark ? look.brand.mark : look.brand.bg
}

// Áp ngôn ngữ thiết kế của chế độ lên trang: accent, font heading, màu logo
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
