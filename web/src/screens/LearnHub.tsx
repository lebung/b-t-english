// Tab Học: mọi mảng học tiếng Anh như trên máy tính, xếp theo nhóm. Mỗi mảng ghi tiến độ (PLAN UX 3.6),
// mô tả xuống dòng thay vì bị cắt ở 320px, quay lại tab thì giữ chỗ đang cuộn.
import {
  BookA,
  BookOpen,
  CalendarRange,
  ChevronRight,
  Clapperboard,
  Compass,
  Headphones,
  HeartPulse,
  Map as MapIcon,
  Mic,
  PenLine,
  Radio,
  Spline,
  Trophy,
} from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { NAMES } from '@shared/names'
import { SectionTitle } from '../components/ui'
import { hubProgress } from '../lib/hub'
import { useMainScrollMemory } from '../lib/scroll'
import { useApp } from '../store'

interface Item {
  to: string
  title: string
  desc: string
  icon: ReactNode
}

const ic = (C: typeof BookA) => <C className="size-5" />
const E = NAMES.english

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: 'Kế hoạch học',
    items: [
      {
        to: '/journey',
        title: E.journey.vi,
        desc: 'Bài xếp lớp, kế hoạch 12 tuần, giáo trình A1–C2',
        icon: ic(Compass),
      },
      {
        to: '/journey/roadmap',
        title: E.plan12w.vi,
        desc: 'Trọng tâm từng tuần theo mục tiêu của bạn',
        icon: ic(CalendarRange),
      },
      {
        to: '/adventure',
        title: E.adventure.vi,
        desc: 'Bản đồ, nhiệm vụ ngày, thành tích',
        icon: ic(Trophy),
      },
    ],
  },
  {
    title: 'Nền tảng',
    items: [
      {
        to: '/vocab',
        title: E.vocabulary.vi,
        desc: 'Kho từ, tra từ, gói từ theo CEFR, luyện tập',
        icon: ic(BookA),
      },
      {
        to: '/grammar',
        title: E.grammar.vi,
        desc: '20 chủ điểm, giải thích và bài luyện',
        icon: ic(Spline),
      },
    ],
  },
  {
    title: 'Kỹ năng',
    items: [
      {
        to: '/reading',
        title: E.reading.vi,
        desc: 'Bài đọc theo trình độ, sách của bạn',
        icon: ic(BookOpen),
      },
      {
        to: '/listening',
        title: E.listening.vi,
        desc: 'Nghe ý chính, chép chính tả, nói đuổi',
        icon: ic(Headphones),
      },
      {
        to: '/speaking',
        title: E.speaking.vi,
        desc: 'Luyện nói, phát âm, nhập vai',
        icon: ic(Mic),
      },
      {
        to: '/writing',
        title: E.writing.vi,
        desc: 'Viết bài, AI chấm và sửa',
        icon: ic(PenLine),
      },
    ],
  },
  {
    title: 'Học qua nội dung',
    items: [
      {
        to: '/voa',
        title: E.voa.vi,
        desc: '81 bài có video và lời thoại',
        icon: ic(Radio),
      },
      {
        to: '/stories',
        title: E.stories.vi,
        desc: 'Chọn hướng đi, nghe và đọc theo cảnh',
        icon: ic(Clapperboard),
      },
    ],
  },
  {
    title: 'Thi và theo dõi',
    items: [
      {
        to: '/ielts',
        title: E.ielts.vi,
        desc: 'Đề Listening, Reading, Writing, Speaking',
        icon: ic(MapIcon),
      },
      {
        // Báo cáo chỉ còn một trang, trong Huấn luyện AI (/reports chuyển về /coach/reports)
        to: '/coach',
        title: E.coach.vi,
        desc: 'Thói quen học, báo cáo, hỏi AI, lịch nhắc',
        icon: ic(HeartPulse),
      },
    ],
  },
]

export function LearnHub() {
  const cache = useApp((s) => s.cache)
  const progress = useMemo(() => hubProgress(cache, new Date()), [cache])
  useMainScrollMemory('learn-hub')
  return (
    <div className="space-y-4">
      {GROUPS.map((g) => (
        <section key={g.title}>
          <SectionTitle>{g.title}</SectionTitle>
          <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
            {g.items.map((it) => {
              const p = progress[it.to]
              const n = p?.today ?? 0
              return (
                <Link
                  key={it.to}
                  to={it.to}
                  className="flex min-h-16 items-center gap-3 px-4 py-3 active:bg-surface-2"
                  data-testid={`hub-${it.to.slice(1).replace('/', '-')}`}
                >
                  <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-control bg-accent/12 text-accent">
                    {it.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{it.title}</span>
                    <span className="block text-caption text-muted">{it.desc}</span>
                    <span className="mt-0.5 block text-caption text-faint" data-testid="hub-progress">
                      {p?.text ?? 'Chưa bắt đầu'}
                    </span>
                  </span>
                  {n > 0 && (
                    <span className="shrink-0 rounded-full bg-success/15 px-2 py-0.5 text-caption font-semibold text-success">
                      {n} hôm nay
                    </span>
                  )}
                  <ChevronRight className="size-4 shrink-0 text-faint" />
                </Link>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
