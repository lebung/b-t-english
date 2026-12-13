// Phần dùng chung của các màn lộ trình: nhãn, icon, lưới kỹ năng, danh sách kế hoạch, tải nội dung lười
import {
  BookOpen,
  BookText,
  CheckCircle2,
  Circle,
  CircleHelp,
  Clapperboard,
  Ear,
  GraduationCap,
  Layers,
  MessageCircle,
  Mic,
  MinusCircle,
  PenLine,
  Puzzle,
  RotateCcw,
  SkipForward,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Cefr } from '@shared/content'
import type { Skill, SkillLevel } from '@shared/types'
import { ActionBar, Chip, ListCard, ProgressBar, Sheet, cx } from '../../../components/ui'
import { displayPlanTitle } from '@core/roadmap'
import { NAMES, type Lang } from '@shared/names'
import { MODULE_VI, SKILL_VI, type PlanItem, type PlanStatus } from '../../../lib/en-path/journey'

// Tải một bộ nội dung lười (journeyContent); lỗi thì cho thử lại
export function useLoad<T>(loader: () => Promise<T>): { data: T | null; error: string | null; reload: () => void } {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [n, setN] = useState(0)
  useEffect(() => {
    let alive = true
    setError(null)
    loader()
      .then((d) => alive && setData(d))
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : 'Không tải được nội dung.'))
    return () => {
      alive = false
    }
    // loader là hàm once() cố định
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n])
  const reload = useCallback(() => setN((x) => x + 1), [])
  return { data, error, reload }
}

export const SKILL_ICON: Record<Skill, LucideIcon> = {
  vocabulary: Layers,
  grammar: Puzzle,
  reading: BookOpen,
  listening: Ear,
  writing: PenLine,
  speaking: Mic,
}

const MODULE_ICON: Record<string, LucideIcon> = {
  vocabulary: Layers,
  grammar: Puzzle,
  reading: BookOpen,
  listening: Ear,
  writing: PenLine,
  speaking: Mic,
  cinema: Clapperboard,
  voa: Clapperboard,
  tutor: MessageCircle,
  journey: GraduationCap,
  review: BookText,
}

export const moduleLabel = (m: string) => MODULE_VI[m] ?? MODULE_VI.journey ?? m

// Tên mảng theo ngôn ngữ giao diện (bảng tên 4.7); tiếng Việt giữ đúng moduleLabel
const MODULE_EN: Record<string, string> = {
  vocabulary: NAMES.english.vocabulary.en,
  listening: NAMES.english.listening.en,
  speaking: NAMES.english.speaking.en,
  reading: NAMES.english.reading.en,
  writing: NAMES.english.writing.en,
  grammar: NAMES.english.grammar.en,
  cinema: 'Stories',
  story: 'Stories',
  tutor: NAMES.english.tutor.en,
  journey: NAMES.english.course.en,
  voa: 'VOA',
}
export const moduleLabelIn = (m: string, lang: Lang) => (lang === 'en' ? (MODULE_EN[m] ?? m) : moduleLabel(m))

// Ô icon theo module
export function ModuleIcon({ module, className }: { module: string; className?: string }) {
  const Icon = MODULE_ICON[module] ?? GraduationCap
  return (
    <span
      className={cx(
        'flex size-10 shrink-0 items-center justify-center rounded-control bg-accent/12 text-accent',
        className,
      )}
    >
      <Icon className="size-5" />
    </span>
  )
}

// Mô tả từng cấp CEFR (như CEFR_INFO của desktop)
export const CEFR_INFO: Record<Cefr, { name: string; can: string; ielts: string }> = {
  A1: {
    name: 'Mới bắt đầu',
    can: 'Hiểu và dùng được các cụm từ quen thuộc hằng ngày và câu rất cơ bản.',
    ielts: '< 3.0',
  },
  A2: { name: 'Sơ cấp', can: 'Giao tiếp được trong các tình huống đơn giản, quen thuộc.', ielts: '3.0–3.5' },
  B1: {
    name: 'Trung cấp',
    can: 'Xử lý được hầu hết tình huống khi đi du lịch, kể lại trải nghiệm và nêu ý kiến.',
    ielts: '4.0–5.0',
  },
  B2: {
    name: 'Trung cao cấp',
    can: 'Hiểu văn bản phức tạp, nói trôi chảy và tự nhiên với người bản ngữ.',
    ielts: '5.5–6.5',
  },
  C1: {
    name: 'Cao cấp',
    can: 'Dùng tiếng Anh linh hoạt cho mục đích xã hội, học thuật và công việc.',
    ielts: '7.0–8.0',
  },
  C2: { name: 'Thành thạo', can: 'Hiểu gần như mọi thứ và diễn đạt ý tưởng chính xác, tinh tế.', ielts: '8.5+' },
}

// Chủ đề yêu thích (khóa như desktop)
export const THEMES: { key: string; label: string; emoji: string }[] = [
  { key: 'travel', label: 'Du lịch', emoji: '✈️' },
  { key: 'technology', label: 'Công nghệ', emoji: '💻' },
  { key: 'business', label: 'Kinh doanh', emoji: '💼' },
  { key: 'movies', label: 'Phim ảnh', emoji: '🎬' },
  { key: 'music', label: 'Âm nhạc', emoji: '🎵' },
  { key: 'food', label: 'Ẩm thực', emoji: '🍜' },
  { key: 'science', label: 'Khoa học', emoji: '🔬' },
  { key: 'sports', label: 'Thể thao', emoji: '⚽' },
  { key: 'psychology', label: 'Tâm lý học', emoji: '🧠' },
  { key: 'culture', label: 'Văn hóa', emoji: '🏛️' },
  { key: 'ielts', label: 'Chủ đề IELTS', emoji: '🎯' },
  { key: 'daily', label: 'Đời sống', emoji: '☕' },
]

export const themeLabel = (key: string) => THEMES.find((t) => t.key === key)?.label ?? key

// Nhãn CEFR nhỏ
export function CefrChip({ level, tone = 'accent' }: { level: Cefr; tone?: 'accent' | 'neutral' | 'success' }) {
  return (
    <Chip tone={tone} className="font-mono">
      {level}
    </Chip>
  )
}

// Nút "?" mở bảng giải thích thuật ngữ
export function HelpButton({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        aria-label={`Giải thích: ${title}`}
        onClick={() => setOpen(true)}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-muted active:bg-surface-2"
      >
        <CircleHelp className="size-5" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <div className="space-y-3 px-4 pb-4 text-body leading-relaxed text-muted">{children}</div>
      </Sheet>
    </>
  )
}

// Lưới trình độ 6 kỹ năng (SkillGrid của desktop)
// Trang của từng kỹ năng (lưới kỹ năng ở Hành trình bấm được, PLAN UX 4.4 / p-en-a-07)
export const SKILL_ROUTE: Record<Skill, string> = {
  vocabulary: '/vocab',
  grammar: '/grammar',
  reading: '/reading',
  listening: '/listening',
  writing: '/writing',
  speaking: '/speaking',
}

export function SkillGrid({ skills, linked = false }: { skills: SkillLevel[]; linked?: boolean }) {
  const navigate = useNavigate()
  return (
    <div className="grid grid-cols-2 gap-2" data-testid="skill-grid">
      {skills.map((s) => {
        const Icon = SKILL_ICON[s.skill]
        const body = (
          <>
            <div className="flex items-center gap-2">
              <Icon className="size-4 text-accent" />
              <span className="min-w-0 flex-1 truncate text-body font-medium">{SKILL_VI[s.skill]}</span>
              <CefrChip level={s.cefr} tone={s.estimated ? 'neutral' : 'accent'} />
            </div>
            <ProgressBar className="mt-2" value={s.score / 100} />
            <div className="mt-1 text-caption text-faint">
              {s.estimated ? 'ước lượng' : s.source === 'assessment' ? 'theo bài kiểm tra' : 'theo tiến độ'} ·{' '}
              {Math.round(s.score)}%
            </div>
          </>
        )
        return linked ? (
          <button
            key={s.skill}
            type="button"
            onClick={() => navigate(SKILL_ROUTE[s.skill])}
            aria-label={`${SKILL_VI[s.skill]} ${s.cefr}, mở trang ${SKILL_VI[s.skill]}`}
            className="rounded-card border border-line bg-surface p-3 text-left active:bg-surface-2"
          >
            {body}
          </button>
        ) : (
          <div key={s.skill} className="rounded-card border border-line bg-surface p-3">
            {body}
          </div>
        )
      })}
    </div>
  )
}

// Danh sách mục kế hoạch: chạm để mở bài, nút xong / bỏ qua / khôi phục (PlanList của desktop)
export function PlanList({
  lessons,
  pending,
  onStatus,
  lang = 'vi',
  current,
  nextLabel = 'Tiếp theo',
}: {
  lessons: PlanItem[]
  pending: string | null
  onStatus: (key: string, status: PlanStatus) => void
  lang?: Lang
  /** Khóa của mục đang nằm ở thẻ Việc tiếp theo: hàng đó ghi thêm "Tiếp theo". */
  current?: string | null
  nextLabel?: string
}) {
  const navigate = useNavigate()
  return (
    <ListCard>
      {lessons.map((l) => {
        const busy = pending === l.key
        return (
          <div key={l.key} className="flex items-center gap-2 py-1.5 pl-2 pr-1">
            <button
              type="button"
              disabled={busy}
              aria-label={l.status === 'done' ? 'Đánh dấu chưa xong' : 'Đánh dấu đã xong'}
              onClick={() => onStatus(l.key, l.status === 'done' ? 'todo' : 'done')}
              className="inline-flex size-11 shrink-0 in-data-font-large:size-[44px] items-center justify-center rounded-control active:bg-surface-2"
            >
              {l.status === 'done' ? (
                <CheckCircle2 className="size-6 text-success" />
              ) : l.status === 'skipped' ? (
                <MinusCircle className="size-6 text-faint" />
              ) : (
                <Circle className="size-6 text-faint" />
              )}
            </button>
            <button
              type="button"
              onClick={() => navigate(l.route)}
              className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-control py-1 text-left active:bg-surface-2"
            >
              <ModuleIcon module={l.module} className="size-9" />
              <span className="min-w-0 flex-1">
                <span
                  className={cx(
                    // Tên mục xuống tối đa hai dòng thay vì cắt còn "Ôn 2…" ở 320 cỡ chữ lớn (PLAN UX 6.5);
                    // ở cỡ chữ lớn nút đánh dấu/bỏ qua giữ 44px thay vì phóng theo rem
                    'line-clamp-2 text-body',
                    l.status !== 'todo' && 'text-muted line-through decoration-faint',
                  )}
                >
                  {displayPlanTitle(l.title, lang)}
                </span>
                <span className="block text-caption text-muted">
                  {current === l.key && <span className="font-semibold text-accent">{nextLabel} · </span>}
                  {moduleLabelIn(l.module, lang)} · {l.estimatedMinutes} {lang === 'en' ? 'min' : 'phút'}
                  {l.autoDone ? (lang === 'en' ? ' · auto-logged' : ' · tự ghi nhận') : ''}
                </span>
              </span>
            </button>
            {l.status === 'todo' ? (
              <button
                type="button"
                disabled={busy}
                aria-label="Bỏ qua mục này"
                onClick={() => onStatus(l.key, 'skipped')}
                className="inline-flex size-11 shrink-0 in-data-font-large:size-[44px] items-center justify-center rounded-control text-faint active:bg-surface-2"
              >
                <SkipForward className="size-4" />
              </button>
            ) : l.status === 'skipped' ? (
              <button
                type="button"
                disabled={busy}
                aria-label="Khôi phục mục này"
                onClick={() => onStatus(l.key, 'todo')}
                className="inline-flex size-11 shrink-0 in-data-font-large:size-[44px] items-center justify-center rounded-control text-faint active:bg-surface-2"
              >
                <RotateCcw className="size-4" />
              </button>
            ) : (
              <span className="size-11 shrink-0 in-data-font-large:size-[44px]" />
            )}
          </div>
        )
      })}
    </ListCard>
  )
}

// Thẻ chọn lớn (onboarding, chọn đáp án): vùng chạm ≥ 44px
export function ChoiceCard({
  selected,
  onClick,
  children,
  className,
  disabled,
}: {
  selected: boolean
  onClick: () => void
  children: ReactNode
  className?: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'min-h-12 w-full rounded-card border px-3 py-2.5 text-left transition-colors disabled:opacity-60',
        selected ? 'border-accent bg-accent/10 ring-1 ring-accent' : 'border-line bg-surface active:bg-surface-2',
        className,
      )}
    >
      {children}
    </button>
  )
}

// Thanh hành động của màn (ActionBar của thư viện)
export function StickyBar({ children }: { children: ReactNode }) {
  return <ActionBar>{children}</ActionBar>
}

// Ngày dạng "4 thg 12"
export function shortDate(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso)
  return Number.isNaN(d.getTime()) ? iso : `${d.getDate()} thg ${d.getMonth() + 1}`
}
