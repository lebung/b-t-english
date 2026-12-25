// Thể loại truyện (nhãn, icon, màu) và poster cho thẻ thư viện, theo genre.tsx của desktop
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
import { cx } from '../../../components/ui'
import { Backdrop, type BackdropId, type Mood } from './Backdrop'

export type Genre = CinemaStory['genre']

// Màu thể loại là màu minh hoạ của poster (giống desktop), không phải màu giao diện
export const GENRES: Record<Genre, { vi: string; icon: LucideIcon; color: string; bg: string }> = {
  'new-york-life': { vi: 'Cuộc sống thành phố lớn', icon: Building, color: '#f59e0b', bg: '#be123c' },
  travel: { vi: 'Du lịch', icon: Plane, color: '#06b6d4', bg: '#2563eb' },
  detective: { vi: 'Trinh thám', icon: Search, color: '#64748b', bg: '#1e1b4b' },
  'sci-fi': { vi: 'Khoa học viễn tưởng', icon: Rocket, color: '#a855f7', bg: '#0f172a' },
  'job-interview': { vi: 'Phỏng vấn xin việc', icon: Briefcase, color: '#10b981', bg: '#155e75' },
  office: { vi: 'Văn phòng', icon: Users, color: '#38bdf8', bg: '#334155' },
  business: { vi: 'Kinh doanh', icon: ChartLine, color: '#eab308', bg: '#14532d' },
  social: { vi: 'Giao tiếp xã hội', icon: Handshake, color: '#f472b6', bg: '#7c2d12' },
  'real-life': { vi: 'Đời thường', icon: House, color: '#84cc16', bg: '#1e3a8a' },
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
      style={backdrop ? undefined : { background: g.bg }}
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
      {title && (
        <div className="absolute inset-x-0 bottom-0 bg-black/65 px-3 py-2">
          <div className="font-display text-body-lg font-semibold leading-tight text-white">{title}</div>
        </div>
      )}
      {children}
    </div>
  )
}
