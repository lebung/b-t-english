// Thành phần dùng chung của Xưởng viết trên điện thoại
import {
  AlignLeft,
  Briefcase,
  Check,
  Feather,
  GraduationCap,
  HelpCircle,
  Mail,
  NotebookPen,
  PenLine,
  Pilcrow,
  SpellCheck,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { TextMetrics, WritingFeedback } from '@shared/types'
import { ChartText, useElementWidth } from '../../../components/chart'
import { Chip, cx, Sheet } from '../../../components/ui'
import type { CheckItem, DiffOp, TaskType } from '../../../lib/en-produce/writing'

export const TASK_META: Record<TaskType, { icon: LucideIcon; vi: string; timerMinutes?: number }> = {
  sentence: { icon: AlignLeft, vi: 'Viết câu' },
  grammar: { icon: SpellCheck, vi: 'Luyện ngữ pháp' },
  paragraph: { icon: Pilcrow, vi: 'Đoạn văn' },
  journal: { icon: NotebookPen, vi: 'Nhật ký' },
  email: { icon: Mail, vi: 'Email', timerMinutes: 20 },
  business: { icon: Briefcase, vi: 'Công việc', timerMinutes: 20 },
  essay: { icon: GraduationCap, vi: 'Bài luận (IELTS Task 2)', timerMinutes: 40 },
  creative: { icon: Feather, vi: 'Sáng tác' },
  free: { icon: PenLine, vi: 'Viết tự do' },
}
export const TASK_TYPES = Object.keys(TASK_META) as TaskType[]
export const taskMeta = (t: string) => TASK_META[(t in TASK_META ? t : 'free') as TaskType]

export const SCORE_LABELS: Record<keyof WritingFeedback['scores'], string> = {
  grammar: 'Ngữ pháp',
  spelling: 'Chính tả',
  vocabulary: 'Từ vựng',
  sentenceStructure: 'Cấu trúc câu',
  clarity: 'Rõ ràng',
  coherence: 'Mạch lạc',
  naturalness: 'Tự nhiên',
  toneRegister: 'Giọng văn',
}

export const CATEGORY_LABELS: Record<
  WritingFeedback['errors'][number]['category'],
  { vi: string; tone: 'danger' | 'warning' | 'accent' | 'neutral' }
> = {
  grammar: { vi: 'Ngữ pháp', tone: 'danger' },
  spelling: { vi: 'Chính tả', tone: 'warning' },
  vocabulary: { vi: 'Từ vựng', tone: 'accent' },
  punctuation: { vi: 'Dấu câu', tone: 'warning' },
  structure: { vi: 'Cấu trúc', tone: 'neutral' },
  register: { vi: 'Văn phong', tone: 'neutral' },
  coherence: { vi: 'Mạch lạc', tone: 'accent' },
}

// Nhãn CEFR nhỏ
export const CefrChip = ({ level }: { level: string }) => <Chip tone="accent">{level}</Chip>

// Diff mức từ: phần xoá gạch ngang, phần chèn tô sáng
export function DiffView({ ops, className }: { ops: DiffOp[]; className?: string }) {
  return (
    <div className={cx('whitespace-pre-wrap break-words leading-loose', className)}>
      {ops.map((op, i) =>
        op.type === 'equal' ? (
          <span key={i}>{op.text}</span>
        ) : op.type === 'delete' ? (
          <del key={i} className="rounded-control bg-danger/15 px-0.5 text-danger decoration-danger/70">
            {op.text}
          </del>
        ) : (
          <ins key={i} className="rounded-control bg-success/15 px-0.5 text-success no-underline">
            {op.text}
          </ins>
        ),
      )}
    </div>
  )
}

// Bảng số đo văn bản
export function MetricsPanel({ metrics }: { metrics: TextMetrics }) {
  const rows: [string, string | number][] = [
    ['Số từ', metrics.words],
    ['Số câu', metrics.sentences],
    ['Độ dài câu TB', metrics.avgSentenceLength],
    ['Độ đa dạng từ', `${Math.round(metrics.lexicalDiversity * 100)}%`],
    ['Từ dài (7+ chữ)', `${Math.round(metrics.longWordRatio * 100)}%`],
    ['Từ nối', metrics.linkingWords],
  ]
  return (
    <div className="space-y-2 text-sm">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-2">
            <dt className="text-muted">{k}</dt>
            <dd className="font-medium tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
        <span className="text-muted">Cấp độ ước lượng</span>
        <span className="flex items-center gap-1.5">
          <CefrChip level={metrics.heuristicCefr} />
          <Chip>ước lượng thô</Chip>
        </span>
      </div>
    </div>
  )
}

const STATUS_STYLE: Record<CheckItem['status'], { mark: ReactNode; cls: string }> = {
  pass: { mark: <Check className="size-3" strokeWidth={3} />, cls: 'bg-success/15 text-success' },
  warn: { mark: '!', cls: 'bg-warning/15 text-warning' },
  fail: { mark: <X className="size-3" strokeWidth={3} />, cls: 'bg-danger/15 text-danger' },
  manual: { mark: '?', cls: 'bg-surface-3 text-muted' },
}

// Danh sách tự kiểm tra offline
export function Checklist({ items }: { items: CheckItem[] }) {
  return (
    <ul className="space-y-2 text-sm">
      {items.map((c) => (
        <li key={c.id} className="flex items-start gap-2">
          <span
            className={cx(
              'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-caption font-bold',
              STATUS_STYLE[c.status].cls,
            )}
          >
            {STATUS_STYLE[c.status].mark}
          </span>
          <span className={c.status === 'manual' ? 'text-muted' : undefined}>
            {c.vi}
            {c.status === 'manual' && <span className="ml-1 text-caption text-faint">(tự kiểm tra)</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}

// Nút "?" mở bảng giải thích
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
        <HelpCircle className="size-5" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <div className="space-y-2 text-sm leading-relaxed text-muted">{children}</div>
      </Sheet>
    </>
  )
}

// Giải thích vì sao điện thoại dùng checklist thay LanguageTool
export function OfflineCheckHelp() {
  return (
    <HelpButton title="Kiểm tra offline trên điện thoại">
      <p>
        Trên máy tính, Xưởng viết kiểm tra ngữ pháp và chính tả offline bằng LanguageTool – một chương trình Java chạy
        ngay trên máy. Điện thoại không chạy được Java, nên ở đây bạn dùng <b>danh sách tự kiểm tra</b>: độ dài, chữ hoa
        đầu câu, dấu câu cuối, đại từ “I”, độ dài câu, từ nối, chia đoạn, lời chào/kết thư và lặp từ.
      </p>
      <p>
        Danh sách này chỉ là ước lượng thô, không bắt được mọi lỗi ngữ pháp. Muốn sửa chi tiết từng lỗi, hãy nộp để AI
        nhận xét (cần mạng, tính vào lượt AI trong ngày).
      </p>
    </HelpButton>
  )
}

// Biểu đồ đường điểm AI (0–10) theo các bài nộp. Vẽ 1:1 theo bề rộng thật (chữ là caption thật);
// mới có một bài thì không vẽ khung xu hướng mà ghi điểm bài đó và cần thêm một bài.
export function ScoreTrend({ points }: { points: { score: number; label: string }[] }) {
  const { ref, width: w } = useElementWidth<HTMLDivElement>(340)
  const h = 150
  const pad = { l: 26, r: 8, t: 12, b: 26 }
  if (points.length === 0) return null
  const only = points.length === 1 ? points[0] : undefined
  if (only)
    return (
      <p className="text-body text-muted">
        Bài đầu tiên được {only.score}/10 ({only.label}). Viết thêm 1 bài để thấy xu hướng.
      </p>
    )
  const x = (i: number) => pad.l + (i * (w - pad.l - pad.r)) / (points.length - 1)
  const y = (s: number) => pad.t + (1 - s / 10) * (h - pad.t - pad.b)
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.score).toFixed(1)}`).join(' ')
  const area = `${path} L${x(points.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`
  return (
    <div ref={ref}>
      <svg
        width={w}
        height={h}
        viewBox={`0 0 ${w} ${h}`}
        className="block"
        role="img"
        aria-label="Điểm AI theo từng bài"
      >
        {[0, 5, 10].map((g) => (
          <g key={g}>
            <line x1={pad.l} x2={w - pad.r} y1={y(g)} y2={y(g)} stroke="var(--line)" />
            <ChartText x={pad.l - 6} y={y(g)} dy="0.32em" textAnchor="end">
              {g}
            </ChartText>
          </g>
        ))}
        <path d={area} className="fill-accent" opacity={0.12} />
        <path d={path} fill="none" className="stroke-accent" strokeWidth="2.5" strokeLinejoin="round" />
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(p.score)} r="3.5" className="fill-surface stroke-accent" strokeWidth="2">
              <title>{`${p.label}: ${p.score}/10`}</title>
            </circle>
            {(i === 0 || i === points.length - 1) && (
              <ChartText x={x(i)} y={h - 7} textAnchor={i === 0 ? 'start' : 'end'}>
                {p.label}
              </ChartText>
            )}
          </g>
        ))}
      </svg>
    </div>
  )
}

// Định dạng giây thành m:ss
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

// Ngày giờ ngắn kiểu Việt
export const fmtDate = (iso: string, time = false) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('vi-VN', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    ...(time ? { hour: '2-digit', minute: '2-digit' } : {}),
  })
}

// Ô văn bản nhiều dòng cỡ 16px (iOS không phóng to)
export const TEXTAREA_CLS =
  'w-full resize-y rounded-card border border-line bg-surface-2 px-3 py-3 text-base leading-7 text-text outline-none placeholder:text-faint focus:border-accent'
