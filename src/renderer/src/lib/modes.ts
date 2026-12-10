// Các chế độ học lấy từ module mang tới (`modeHome` trong manifest); thêm chế độ = thêm module
import type { ComponentType } from 'react'
import { MODULES_RENDERER } from '@modules/registry.renderer'
import type { ModeLook, ModeShell, ShortcutRow } from '@modules/types.renderer'
import { NAMES } from '@shared/names'
import type { AppMode } from '@shared/types'

export interface ModeEntry {
  id: AppMode
  path: string
  TopBar?: ComponentType
  look: ModeLook
  shell: ModeShell
}

// Chế độ của bản cài mới và dự phòng khi id chế độ không rõ
export const DEFAULT_MODE: AppMode = 'english'

export const MODES: ModeEntry[] = MODULES_RENDERER.flatMap((m) =>
  m.modeHome
    ? [
        {
          id: m.modeHome.mode,
          path: m.modeHome.path,
          TopBar: m.modeHome.TopBar,
          look: m.modeHome.look,
          shell: m.modeHome.shell,
        },
      ]
    : [],
).sort((a, b) => a.look.order - b.look.order)

export function modeEntry(id: AppMode | undefined): ModeEntry {
  return MODES.find((m) => m.id === id) ?? MODES.find((m) => m.id === DEFAULT_MODE) ?? MODES[0]!
}

// Chế độ của một trang: module chế độ → chế độ đó; module tính năng khác → English; trang chung (Cài đặt, Yêu
// thích, chào mừng) → null. Nhận cả đường dẫn có ?query (kết quả Ctrl+K)
export function modeOfPath(pathname: string): AppMode | null {
  const seg = pathname.split(/[?#]/)[0]!.split('/')[1] ?? ''
  if (!seg) return null
  for (const m of MODULES_RENDERER) {
    if (!m.routes.some((r) => r.path.split('/')[1] === seg)) continue
    return m.modeHome?.mode ?? DEFAULT_MODE
  }
  return null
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

/**
 * Bảng phím tắt F1 của một chế độ (PLAN 3.3): phím chung, Ctrl+R khi chế độ có trang ôn, rồi phím riêng của chế độ.
 * `navCount` là số mục thanh bên (Ctrl+1…n).
 */
export function shortcutsFor(mode: AppMode, navCount: number): ShortcutRow[] {
  const { shell } = modeEntry(mode)
  const last = Math.min(9, Math.max(1, navCount))
  return [
    { keys: ['Ctrl', 'K'], en: 'Search', vi: 'Tìm kiếm' },
    { keys: ['Ctrl', last > 1 ? `1…${last}` : '1'], en: 'Jump to a sidebar item', vi: 'Chuyển nhanh giữa các mục' },
    { keys: ['Ctrl', ','], en: 'Settings', vi: 'Cài đặt' },
    ...(shell.review ? [{ keys: ['Ctrl', 'R'], en: shell.review.label.en, vi: shell.review.label.vi }] : []),
    { keys: ['F1'], en: 'Keyboard shortcuts', vi: 'Phím tắt' },
    { keys: ['Esc'], en: 'Close dialogs', vi: 'Đóng hộp thoại' },
    ...(shell.shortcuts ?? []),
  ]
}

/** Tên ngắn của chế độ theo bảng tên 4.7 (Tiếng Anh, ISTQB, Lập trình) cho thông báo, nhãn và lệnh nhanh */
export function modeName(mode: AppMode): { en: string; vi: string } {
  return (NAMES.mode as Record<string, { en: string; vi: string }>)[mode] ?? modeEntry(mode).look.name
}
