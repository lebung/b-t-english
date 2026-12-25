// Màu nhấn của từng chế độ học: nguồn duy nhất cho máy tính (modeHome.look), điện thoại (luật CSS data-mode
// trong web/src/styles.css, test tests/unit/ui-tokens.test.ts so khớp) và scripts/ui_contrast.py.
// dark/light là màu nhấn theo giao diện; inkDark/inkLight là màu chữ, icon đặt trên nền nhấn.
// Mọi cặp đã kiểm bằng ui_contrast.py: chữ nhấn trên nền nhấn 15% ≥ 4,5:1, chữ trên nền nhấn ≥ 4,5:1.
import type { AppMode } from './types'

export interface ModeAccent {
  dark: string
  light: string
  inkDark: string
  inkLight: string
}

export const MODE_ACCENTS = {
  // Tiếng Anh: xanh biển sâu (bản mẫu A); máy tính dùng màu học viên chọn (mặc định này)
  english: { dark: '#7BC4F9', light: '#0E426C', inkDark: '#071929', inkLight: '#FFFFFF' },
  // ISTQB: tím chàm (bản mẫu A)
  istqb: { dark: '#BDB1FF', light: '#362A7A', inkDark: '#120E2D', inkLight: '#FFFFFF' },
  // Lập trình: xanh ngọc sâu (bản mẫu A)
  code: { dark: '#68DFD7', light: '#0D4F4C', inkDark: '#061D1C', inkLight: '#FFFFFF' },
} as const satisfies Record<AppMode, ModeAccent>
