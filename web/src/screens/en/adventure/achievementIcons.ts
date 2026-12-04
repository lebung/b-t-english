// Tên icon lucide của thành tích → component, có icon dự phòng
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

const ICONS: Record<string, LucideIcon> = {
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

// Chuẩn hoá tên về PascalCase rồi tra icon
export function resolveAchievementIcon(name: string | null | undefined): LucideIcon {
  if (!name) return Award
  const pascal = name
    .trim()
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join('')
  const pick = (k: string) => (Object.hasOwn(ICONS, k) ? ICONS[k] : undefined)
  return pick(name) ?? pick(pascal) ?? Award
}
