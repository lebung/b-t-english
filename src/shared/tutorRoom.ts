// Gia sư AI (PLAN UX 4.10; d-en-productive-05, d-en-productive-22, p-shell-core-18): luật và lời chung hai nền tảng.
// Thuần (không React, không Electron, không DOM): máy tính và điện thoại tự ánh xạ tên biểu tượng sang lucide.
import type { TutorStyle } from './types'

/**
 * Một biểu tượng – một nghĩa: trái tim chỉ dùng cho Yêu thích, mũ tốt nghiệp chỉ dùng cho IELTS, AudioLines
 * chỉ dùng cho Lộ trình phát âm. Vì vậy Gia sư thân thiện là Smile, Giám khảo IELTS là ClipboardCheck,
 * Huấn luyện phát âm là Speech. Tên là tên component của lucide-react.
 */
export const TUTOR_STYLE_ICON = {
  friendly: 'Smile',
  strict: 'Gavel',
  grammar: 'SpellCheck',
  pronunciation: 'Speech',
  professional: 'Briefcase',
  ielts: 'ClipboardCheck',
  casual: 'Coffee',
} as const satisfies Record<TutorStyle, string>
export type TutorIconName = (typeof TUTOR_STYLE_ICON)[TutorStyle]

/** Biểu tượng không được dùng cho kiểu gia sư (đã mang nghĩa khác trong app). */
export const TUTOR_RESERVED_ICONS = ['Heart', 'GraduationCap', 'AudioLines'] as const

export const TUTOR_TEXT = {
  vi: {
    mistakes: 'Lỗi của tôi',
    mistakesTitle: 'Lỗi hay lặp lại của tôi',
    retry: 'Thử lại',
    styleTitle: 'Phong cách gia sư',
    bestFor: 'Hợp với',
  },
  en: {
    mistakes: 'My mistakes',
    mistakesTitle: 'My recurring mistakes',
    retry: 'Try again',
    styleTitle: 'Tutor style',
    bestFor: 'Best for',
  },
} as const

/** Nhãn nút "Lỗi của tôi" có số lỗi đang ghi nhớ: "Lỗi của tôi (3)"; chưa có lỗi thì không kèm số. */
export function mistakesLabel(count: number, lang: 'vi' | 'en' = 'vi'): string {
  const base = TUTOR_TEXT[lang].mistakes
  return count > 0 ? `${base} (${count})` : base
}
