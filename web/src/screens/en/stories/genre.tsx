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
export const GENRES: Record<Genre, { vi: string; icon: LucideIcon; color: string }> = {
  'new-york-life': { vi: 'Cuộc sống thành phố lớn', icon: Building, color: '#f59e0b' },
  travel: { vi: 'Du lịch', icon: Plane, color: '#06b6d4' },
  detective: { vi: 'Trinh thám', icon: Search, color: '#64748b' },
  'sci-fi': { vi: 'Khoa học viễn tưởng', icon: Rocket, color: '#a855f7' },
  'job-interview': { vi: 'Phỏng vấn xin việc', icon: Briefcase, color: '#10b981' },
  office: { vi: 'Văn phòng', icon: Users, color: '#38bdf8' },
  business: { vi: 'Kinh doanh', icon: ChartLine, color: '#eab308' },
  social: { vi: 'Giao tiếp xã hội', icon: Handshake, color: '#f472b6' },
  'real-life': { vi: 'Đời thường', icon: House, color: '#84cc16' },
}

export const genreMeta = (g: string) => GENRES[g as Genre] ?? GENRES['real-life']

// Poster: nền cảnh mở đầu, icon thể loại, thanh tiêu đề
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
  backdrop: BackdropId
  mood?: Mood
  className?: string
  children?: ReactNode
}) {
  const g = genreMeta(genre)
  const Icon = g.icon
  return (
    <div className={cx('relative isolate overflow-hidden bg-black', className)}>
      <Backdrop backdrop={backdrop} mood={mood} still />
      <div
        className="absolute left-2 top-2 flex size-8 items-center justify-center rounded-control text-white"
        style={{ background: g.color }}
      >
        <Icon className="size-4" />
      </div>
      {title && (
        <div className="absolute inset-x-0 bottom-0 bg-black/65 px-3 py-2">
          <div className="font-display text-body-lg font-semibold leading-tight text-white">{title}</div>
        </div>
      )}
      {children}
    </div>
  )
}
