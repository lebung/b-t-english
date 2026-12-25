// Metadata thể loại (nhãn, icon, màu) và poster cho thẻ thư viện
import {
  Briefcase,
  Building,
  ChartLine,
  Handshake,
  House,
  Plane,
  Rocket,
  Search,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { CinemaStory } from '@shared/content'
import { cx } from '@/components/ui'
import { Backdrop, type BackdropId, type Mood } from '@/components/scene/Backdrop'

export type Genre = CinemaStory['genre']

// Nhãn, icon, màu theo thể loại
export const GENRES: Record<Genre, { en: string; vi: string; icon: LucideIcon; from: string; to: string }> = {
  'new-york-life': {
    en: 'Big-city life',
    vi: 'Cuộc sống thành phố lớn',
    icon: Building,
    from: '#f59e0b',
    to: '#be123c',
  },
  travel: { en: 'Travel', vi: 'Du lịch', icon: Plane, from: '#06b6d4', to: '#2563eb' },
  detective: { en: 'Detective', vi: 'Trinh thám', icon: Search, from: '#64748b', to: '#1e1b4b' },
  'sci-fi': { en: 'Sci-fi', vi: 'Khoa học viễn tưởng', icon: Rocket, from: '#a855f7', to: '#0f172a' },
  'job-interview': { en: 'Job interview', vi: 'Phỏng vấn xin việc', icon: Briefcase, from: '#10b981', to: '#155e75' },
  office: { en: 'Office', vi: 'Văn phòng', icon: Users, from: '#38bdf8', to: '#334155' },
  business: { en: 'Business', vi: 'Kinh doanh', icon: ChartLine, from: '#eab308', to: '#14532d' },
  social: { en: 'Social life', vi: 'Giao tiếp xã hội', icon: Handshake, from: '#f472b6', to: '#7c2d12' },
  'real-life': { en: 'Real life', vi: 'Đời thường', icon: House, from: '#84cc16', to: '#1e3a8a' },
}

export const genreMeta = (g: string) => GENRES[g as Genre] ?? GENRES['real-life']

// Poster: bìa toàn cảnh 16:9 không che ô biểu tượng; thiếu cảnh (truyện AI cũ) dùng mảng màu đặc theo thể loại
export function Poster({
  title,
  genre,
  backdrop,
  mood,
  className,
  children,
}: {
  title: string
  genre: string
  backdrop?: BackdropId | null
  mood?: Mood
  className?: string
  children?: ReactNode
}) {
  const g = genreMeta(genre)
  return (
    <div
      className={cx('relative isolate overflow-hidden', backdrop ? 'bg-black' : undefined, className)}
      style={backdrop ? undefined : { background: g.to }}
    >
      {backdrop ? (
        <Backdrop backdrop={backdrop} mood={mood} still />
      ) : (
        <svg
          viewBox="0 0 1600 900"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 size-full"
          aria-hidden="true"
        >
          <rect x="0" y="610" width="1600" height="290" fill="#000000" opacity="0.22" />
          <circle cx="1260" cy="240" r="110" fill="#ffffff" opacity="0.12" />
          <rect x="140" y="340" width="380" height="270" rx="18" fill="#ffffff" opacity="0.08" />
          <rect x="590" y="420" width="260" height="190" rx="18" fill="#ffffff" opacity="0.06" />
        </svg>
      )}
      {/* Bìa nhỏ không tên (thẻ thư viện) thì bỏ dải tên */}
      {title && (
        <div className="absolute inset-x-0 bottom-0 bg-black/65 px-4 py-3">
          <div className="font-display text-subtitle leading-tight font-semibold text-white">{title}</div>
        </div>
      )}
      {children}
    </div>
  )
}
