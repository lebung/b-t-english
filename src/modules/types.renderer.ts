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
  /** Nhóm trên thanh bên, theo thứ tự: home (không tiêu đề) · learn (Học) · practice (Luyện) · skills · play · progress */
  group: 'home' | 'learn' | 'practice' | 'skills' | 'play' | 'progress'
  /** Thứ tự trong cả chế độ; giữ tăng dần theo nhóm để Ctrl+1–9 đi đúng thứ tự trên thanh bên */
  order: number
  /** Tiền tố đường dẫn con cũng làm sáng mục này (vd trang thi sáng "Hôm nay", trang kết quả sáng "Lịch sử") */
  activeFor?: string[]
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

/** Một dòng của bảng phím tắt (F1) */
export interface ShortcutRow {
  keys: string[]
  en: string
  vi: string
}

/**
 * Phần khung app của một chế độ (PLAN 3.3): ô tìm, Ctrl+R, phím tắt riêng và Yêu thích chạy theo chế độ, để không
 * nút nào của khung kéo người học sang chế độ khác ngoài ý muốn.
 */
export interface ModeShell {
  /** Chữ gợi ý của ô tìm kiếm (thanh trên và Ctrl+K) */
  search: Text
  /** Ctrl+R: trang ôn của chế độ. Không có thì Ctrl+R không làm gì (và không có trong bảng F1) */
  review?: { path: string; label: Text }
  /** Phím tắt riêng của chế độ, hiện trong bảng F1 sau các phím chung */
  shortcuts?: ShortcutRow[]
  /** Chế độ có nội dung lưu được vào Yêu thích: hiện mục Yêu thích ở chân thanh bên */
  favorites?: boolean
}

export interface ModuleRenderer {
  id: string
  routes: ModuleRoute[]
  nav?: ModuleNavItem[]
  /** Component vô hình mount một lần trong shell ở mọi trang */
  Background?: ComponentType
  /** Module mang một chế độ học: trang bắt đầu, giao diện và widget cấp độ tùy chọn ở thanh trên */
  modeHome?: { mode: AppMode; path: string; TopBar?: ComponentType; look: ModeLook; shell: ModeShell }
}
