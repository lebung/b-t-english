// Hợp đồng mỗi module phải cài ở phía renderer
import type { LucideIcon } from 'lucide-react'
import type { ComponentType, LazyExoticComponent } from 'react'
import type { AppMode } from '@shared/types'

export interface ModuleRoute {
  /** Đường dẫn router, vd '/listening/:trackId' */
  path: string
  Component: LazyExoticComponent<ComponentType> | ComponentType
  /** Bố cục của Shell cho trang này. `focus`: chế độ tập trung (PLAN 2.1), trang dựng khung bằng `FocusLayout` */
  layout?: 'focus'
}

export interface ModuleNavItem {
  path: string
  label: { en: string; vi: string }
  icon: LucideIcon
  group: 'home' | 'skills' | 'play' | 'progress'
  order: number
  /** Huy hiệu tùy chọn, vd số thẻ đến hạn */
  badge?: 'dueCards'
  /** Chế độ hiện mục này (mặc định English) */
  mode?: AppMode
}

type Text = { en: string; vi: string }

// Giao diện của một chế độ học: chữ B&T của logo không đổi, mọi thứ ở đây đổi
export interface ModeLook {
  order: number
  name: Text
  word: string
  desc: Text
  tag: Text
  icon: LucideIcon
  /** Màu accent theme tối/sáng; bỏ qua để dùng accent học viên đã mở */
  accent?: { dark: string; light: string }
  /** Màu nền logo, màu dấu dưới chữ B&T và dấu đó dạng nét SVG trong khung 256×256 */
  brand: { bg: string; mark: string; marks: { d: string; width: number }[] }
  /** font-family của heading và từ chế độ (thân bài luôn Segoe UI) */
  displayFont?: string
}

export interface ModuleRenderer {
  id: string
  routes: ModuleRoute[]
  nav?: ModuleNavItem[]
  /** Component vô hình mount một lần trong shell ở mọi trang */
  Background?: ComponentType
  /** Module mang một chế độ học: trang bắt đầu, giao diện và widget cấp độ tùy chọn ở thanh trên */
  modeHome?: { mode: AppMode; path: string; TopBar?: ComponentType; look: ModeLook }
}
