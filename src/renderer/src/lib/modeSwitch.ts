// Thông báo khi app tự đổi chế độ vì mở trang của chế độ khác (PLAN 3.3)
import type { AppMode } from '@shared/types'
import { modeName } from './modes'
import { useApp } from './store'

/** Lời thông báo đổi chế độ theo ngôn ngữ giao diện */
export function modeSwitchedTitle(mode: AppMode, lang: 'vi' | 'en'): string {
  const name = modeName(mode)
  return lang === 'vi' ? `Đã chuyển sang chế độ ${name.vi}` : `Switched to ${name.en} mode`
}

/** Hiện toast "Đã chuyển sang chế độ …" */
export function announceModeSwitch(mode: AppMode): void {
  const { toast, settings } = useApp.getState()
  toast({ kind: 'info', title: modeSwitchedTitle(mode, settings?.uiLanguage === 'en' ? 'en' : 'vi') })
}
