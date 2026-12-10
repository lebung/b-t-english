// Tab Học: mọi mảng học tiếng Anh như trên máy tính, xếp theo nhóm, có số liệu nhỏ của từng mảng
import {
  BookA,
  BookOpen,
  ChevronRight,
  Clapperboard,
  Compass,
  Headphones,
  HeartPulse,
  Map as MapIcon,
  Mic,
  PenLine,
  Radio,
  Sparkles,
  Spline,
  Trophy,
} from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { NAMES } from '@shared/names'
import { SectionTitle } from '../components/ui'
import { localDateKey } from '@core/dates'
import { useApp } from '../store'
import type { SyncCache } from '../lib/sync'

interface Item {
  to: string
  title: string
  desc: string
  icon: ReactNode
  /** Module trong activity_log để đếm số lần học hôm nay. */
  modules: string[]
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
        modules: ['journey', 'assessment', 'course'],
      },
      {
        to: '/adventure',
        title: E.adventure.vi,
        desc: 'Bản đồ, nhiệm vụ ngày, thành tích',
        icon: ic(Trophy),
        modules: [],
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
        modules: ['vocabulary'],
      },
      {
        to: '/grammar',
        title: E.grammar.vi,
        desc: '20 chủ điểm, giải thích và bài luyện',
        icon: ic(Spline),
        modules: ['grammar'],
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
        modules: ['reading'],
      },
      {
        to: '/listening',
        title: E.listening.vi,
        desc: 'Nghe ý chính, chép chính tả, nói đuổi',
        icon: ic(Headphones),
        modules: ['listening'],
      },
      {
        to: '/speaking',
        title: E.speaking.vi,
        desc: 'Luyện nói, phát âm, nhập vai',
        icon: ic(Mic),
        modules: ['speaking'],
      },
      {
        to: '/writing',
        title: E.writing.vi,
        desc: 'Viết bài, AI chấm và sửa',
        icon: ic(PenLine),
        modules: ['writing'],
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
        modules: ['voa'],
      },
      {
        to: '/stories',
        title: E.stories.vi,
        desc: 'Chọn hướng đi, nghe và đọc theo cảnh',
        icon: ic(Clapperboard),
        modules: ['cinema'],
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
        modules: ['ielts'],
      },
      {
        to: '/coach',
        title: E.coach.vi,
        desc: 'Thói quen học, hỏi AI, lịch nhắc',
        icon: ic(HeartPulse),
        modules: ['coach'],
      },
      {
        to: '/reports',
        title: E.coachReports.vi,
        desc: 'Báo cáo ngày, tuần, tháng của Huấn luyện AI',
        icon: ic(Sparkles),
        modules: [],
      },
    ],
  },
]

// Số hoạt động hôm nay theo module
function todayCounts(cache: SyncCache | null): Map<string, number> {
  const out = new Map<string, number>()
  const today = localDateKey(new Date())
  for (const r of Object.values(cache?.rows.activity_log ?? {})) {
    if (r.deleted || r.data.date !== today) continue
    const m = String(r.data.module ?? '')
    out.set(m, (out.get(m) ?? 0) + 1)
  }
  return out
}

export function LearnHub() {
  const cache = useApp((s) => s.cache)
  const counts = useMemo(() => todayCounts(cache), [cache])
  return (
    <div className="space-y-4">
      {GROUPS.map((g) => (
        <section key={g.title}>
          <SectionTitle>{g.title}</SectionTitle>
          <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
            {g.items.map((it) => {
              const n = it.modules.reduce((a, m) => a + (counts.get(m) ?? 0), 0)
              return (
                <Link
                  key={it.to}
                  to={it.to}
                  className="flex min-h-16 items-center gap-3 px-4 py-3 active:bg-surface-2"
                  data-testid={`hub-${it.to.slice(1)}`}
                >
                  <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-control bg-accent/12 text-accent">
                    {it.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{it.title}</span>
                    <span className="block truncate text-caption text-muted">{it.desc}</span>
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
