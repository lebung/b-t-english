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
  // Tiếng Anh: máy tính dùng màu học viên chọn (mặc định này), điện thoại giữ màu xanh mặc định
  english: { dark: '#60CDFF', light: '#005FB8', inkDark: '#000000', inkLight: '#FFFFFF' },
  // ISTQB: tím chàm; bản tối sáng hơn #A9A3FF một chút để chữ tím trên nền tím 15% của surface-2 đạt 4,5:1
  istqb: { dark: '#B0ABFF', light: '#4B40B8', inkDark: '#000000', inkLight: '#FFFFFF' },
  // Lập trình: xanh terminal; bản sáng đậm hơn #0B7A4B để đạt 4,5:1 trên nền nhạt của chính nó
  code: { dark: '#5BD6A0', light: '#086B41', inkDark: '#000000', inkLight: '#FFFFFF' },
} as const satisfies Record<AppMode, ModeAccent>
