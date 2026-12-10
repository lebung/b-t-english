// Icon cho từng chế độ tutor. Một biểu tượng – một nghĩa: trái tim dành cho Yêu thích,
// mũ tốt nghiệp cho IELTS, AudioLines cho Lộ trình phát âm, nên gia sư dùng biểu tượng khác
import { Briefcase, ClipboardCheck, Coffee, Gavel, Smile, Speech, SpellCheck, type LucideIcon } from 'lucide-react'
import type { TutorStyle } from '@shared/types'

export const MODE_ICONS: Record<TutorStyle, LucideIcon> = {
  friendly: Smile,
  strict: Gavel,
  grammar: SpellCheck,
  pronunciation: Speech,
  professional: Briefcase,
  ielts: ClipboardCheck,
  casual: Coffee,
}
