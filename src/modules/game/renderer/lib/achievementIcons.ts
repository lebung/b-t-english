// Ánh xạ tên icon lucide của thành tựu sang component, có fallback an toàn
import {
  Award,
  BookOpen,
  Castle,
  Clapperboard,
  Compass,
  Feather,
  Film,
  Flame,
  Headphones,
  Heart,
  Leaf,
  Library,
  type LucideIcon,
  Medal,
  MessagesSquare,
  Mic,
  PenLine,
  ScrollText,
  Shield,
  Sparkles,
  Star,
  Sunrise,
  Swords,
  Target,
  Trees,
  Trophy,
  Waves,
  Zap,
} from 'lucide-react'

export const ACHIEVEMENT_ICONS: Record<string, LucideIcon> = {
  Award,
  BookOpen,
  Castle,
  Clapperboard,
  Compass,
  Feather,
  Film,
  Flame,
  Headphones,
  Heart,
  Leaf,
  Library,
  Medal,
  MessagesSquare,
  Mic,
  PenLine,
  ScrollText,
  Shield,
  Sparkles,
  Star,
  Sunrise,
  Swords,
  Target,
  Trees,
  Trophy,
  Waves,
  Zap,
}

export const FALLBACK_ACHIEVEMENT_ICON: LucideIcon = Award

// Chuẩn hoá tên về PascalCase của lucide
export function normalizeIconName(name: string): string {
  return name
    .trim()
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join('')
}

// Tìm icon của thành tựu, mặc định nếu tên lạ
export function resolveAchievementIcon(name: string | null | undefined): LucideIcon {
  if (!name) return FALLBACK_ACHIEVEMENT_ICON
  // Kiểm tra own-property để "constructor" không trỏ tới Object.prototype
  const pick = (k: string) => (Object.hasOwn(ACHIEVEMENT_ICONS, k) ? ACHIEVEMENT_ICONS[k] : undefined)
  return pick(name) ?? pick(normalizeIconName(name)) ?? FALLBACK_ACHIEVEMENT_ICON
}
