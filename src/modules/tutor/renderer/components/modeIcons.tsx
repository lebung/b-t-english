// Icon cho từng chế độ tutor. Một biểu tượng – một nghĩa (luật chung ở src/shared/tutorRoom.ts):
// trái tim dành cho Yêu thích, mũ tốt nghiệp cho IELTS, AudioLines cho Lộ trình phát âm.
import { Briefcase, ClipboardCheck, Coffee, Gavel, Smile, Speech, SpellCheck, type LucideIcon } from 'lucide-react'
import { TUTOR_STYLE_ICON, type TutorIconName } from '@shared/tutorRoom'
import type { TutorStyle } from '@shared/types'

const ICONS: Record<TutorIconName, LucideIcon> = { Briefcase, ClipboardCheck, Coffee, Gavel, Smile, Speech, SpellCheck }

export const MODE_ICONS = Object.fromEntries(
  (Object.keys(TUTOR_STYLE_ICON) as TutorStyle[]).map((m) => [m, ICONS[TUTOR_STYLE_ICON[m]]]),
) as Record<TutorStyle, LucideIcon>
