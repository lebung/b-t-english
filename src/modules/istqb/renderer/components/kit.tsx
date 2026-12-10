// Bộ thành phần giao diện dùng chung của mọi trang ISTQB: thẻ có tiêu đề, thanh mức đúng có vạch ngưỡng,
// vòng điểm, biểu đồ xu hướng, chip chênh lệch, trạng thái lộ trình học, hộp nhắc
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  CircleDot,
  Minus,
  RotateCcw,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { cx } from '@/components/ui'
import type { MasteryBand } from '../../shared/analysis'

// Ngưỡng đạt của đề thi CTFL (26/40)
export const PASS_PCT = 65

export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'accent' | 'neutral'
const BG: Record<Tone, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
  accent: 'bg-accent',
  neutral: 'bg-faint',
}
const TEXT: Record<Tone, string> = {
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  info: 'text-info',
  accent: 'text-accent',
  neutral: 'text-muted',
}
const SOFT: Record<Tone, string> = {
  success: 'bg-success/15 text-success',
  warning: 'bg-warning/15 text-warning',
  danger: 'bg-danger/15 text-danger',
  info: 'bg-info/15 text-info',
  accent: 'bg-accent/15 text-accent',
  neutral: 'bg-surface-3 text-muted',
}
const STROKE: Record<Tone, string> = {
  success: 'var(--success)',
  warning: 'var(--warning)',
  danger: 'var(--danger)',
  info: 'var(--info)',
  accent: 'var(--accent)',
  neutral: 'var(--faint)',
}

// Sắc thái theo tỉ lệ đúng: đạt ngưỡng xanh, sát ngưỡng vàng, thấp đỏ
export const toneOf = (pct: number | null | undefined): Tone =>
  pct === null || pct === undefined ? 'neutral' : pct >= PASS_PCT ? 'success' : pct >= 50 ? 'warning' : 'danger'
export const toneText = (t: Tone) => TEXT[t]

// Liên kết quay lại trang cha, cùng một kiểu ở mọi trang chi tiết
export function BackLink({ to, label }: { to: string; label: string }) {
  const navigate = useNavigate()
  return (
    <button
      type="button"
      onClick={() => navigate(to)}
      className="mb-3 inline-flex items-center gap-1.5 rounded-control px-1.5 py-1 text-body text-muted transition-colors hover:bg-surface-2 hover:text-text"
    >
      <ArrowLeft className="size-4" /> {label}
    </button>
  )
}

// Thẻ có tiêu đề, biểu tượng và hành động: khung chung của mọi khối nội dung
export function Panel({
  title,
  icon: Icon,
  tone = 'accent',
  actions,
  subtitle,
  children,
  className,
  testId,
}: {
  title?: ReactNode
  icon?: LucideIcon
  tone?: Tone
  actions?: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  className?: string
  testId?: string
}) {
  return (
    <section
      className={cx('rounded-card border border-line bg-surface p-5 shadow-card', className)}
      data-testid={testId}
    >
      {(title || actions) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {Icon && (
              <span className={cx('flex size-9 shrink-0 items-center justify-center rounded-control', SOFT[tone])}>
                <Icon className="size-[18px]" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              {title && <h2 className="font-display text-body-lg leading-tight font-semibold">{title}</h2>}
              {subtitle && <p className="mt-0.5 text-caption text-muted">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  )
}

// Thanh mức đúng của một nhóm (chương, cấp K, LO) có vạch ngưỡng đạt
export function Meter({
  label,
  value,
  detail,
  hint,
  threshold = PASS_PCT,
  onClick,
  title,
  wide,
}: {
  label: ReactNode
  value: number | null
  detail?: ReactNode
  hint?: ReactNode
  threshold?: number | null
  onClick?: () => void
  title?: string
  // Nhãn dài (tên chương): cột nhãn rộng hơn
  wide?: boolean
}) {
  const tone = toneOf(value)
  const body = (
    <>
      <span className="min-w-0 truncate text-left text-body">{label}</span>
      <span className="relative h-2 rounded-full bg-surface-3" aria-hidden>
        {value !== null && (
          <span
            className={cx('absolute inset-y-0 left-0 rounded-full transition-[width] duration-500', BG[tone])}
            style={{ width: `${Math.max(2, Math.min(100, value))}%` }}
          />
        )}
        {threshold !== null && (
          <span className="absolute -inset-y-1 w-px bg-text/50" style={{ left: `${threshold}%` }} />
        )}
      </span>
      <span className="flex min-w-[4.5rem] items-baseline justify-end gap-1.5 text-right tabular-nums">
        <span className={cx('text-body font-semibold', value === null ? 'text-faint' : TEXT[tone])}>
          {value === null ? '–' : `${value}%`}
        </span>
        {detail && <span className="text-caption text-faint">{detail}</span>}
      </span>
      {hint && <span className="col-span-3 -mt-1 text-caption text-muted">{hint}</span>}
    </>
  )
  const cls = cx(
    'grid w-full items-center gap-x-3 gap-y-1 rounded-control px-2 py-1.5',
    wide ? 'grid-cols-[minmax(0,17rem)_minmax(3rem,1fr)_auto]' : 'grid-cols-[minmax(0,10rem)_minmax(3rem,1fr)_auto]',
  )
  return onClick ? (
    <button type="button" onClick={onClick} title={title} className={cx(cls, 'transition-colors hover:bg-surface-2')}>
      {body}
    </button>
  ) : (
    <div className={cls} title={title}>
      {body}
    </div>
  )
}

// Vòng điểm có vạch ngưỡng đạt; số lớn ở giữa
export function ScoreRing({
  pct,
  size = 132,
  stroke = 11,
  children,
  threshold = PASS_PCT,
}: {
  pct: number | null
  size?: number
  stroke?: number
  children?: ReactNode
  threshold?: number | null
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(100, pct ?? 0)) / 100
  const tone = toneOf(pct)
  // Vạch ngưỡng: góc tính từ đỉnh, theo chiều kim đồng hồ
  const a = ((threshold ?? 0) / 100) * 2 * Math.PI - Math.PI / 2
  const inner = r - stroke / 2 - 2
  const outer = r + stroke / 2 + 2
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} className="fill-none stroke-surface-3" />
        {pct !== null && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            strokeWidth={stroke}
            strokeLinecap="round"
            fill="none"
            stroke={STROKE[tone]}
            strokeDasharray={c}
            strokeDashoffset={c * (1 - v)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            style={{ transition: 'stroke-dashoffset 600ms ease-out' }}
          />
        )}
        {threshold !== null && (
          <line
            x1={size / 2 + inner * Math.cos(a)}
            y1={size / 2 + inner * Math.sin(a)}
            x2={size / 2 + outer * Math.cos(a)}
            y2={size / 2 + outer * Math.sin(a)}
            stroke="var(--text)"
            strokeOpacity={0.6}
            strokeWidth={2}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  )
}

// Chip chênh lệch: mũi tên lên/xuống, màu theo tốt/xấu
export function Delta({
  value,
  unit = '',
  lowerIsBetter = false,
  className,
}: {
  value: number | null | undefined
  unit?: string
  lowerIsBetter?: boolean
  className?: string
}) {
  if (value === null || value === undefined) return <span className={cx('text-faint', className)}>–</span>
  const good = lowerIsBetter ? value < 0 : value > 0
  const tone: Tone = value === 0 ? 'neutral' : good ? 'success' : 'danger'
  const Icon = value === 0 ? Minus : value > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span
      className={cx(
        'inline-flex items-center gap-0.5 rounded-control px-1.5 py-0.5 text-caption font-semibold tabular-nums',
        SOFT[tone],
        className,
      )}
    >
      <Icon className="size-3.5" />
      {value > 0 ? '+' : ''}
      {value}
      {unit}
    </span>
  )
}

export interface TrendPoint {
  id: string
  pct: number
  // Đề chuẩn mới nối thành đường; bài luyện là chấm rỗng
  standard: boolean
  passed: boolean
  title: string
}

// Biểu đồ điểm qua các bài: đường nối đề chuẩn, vạch ngưỡng đạt, bấm chấm để mở bài
export function TrendChart({
  points,
  onOpen,
  height = 200,
}: {
  points: TrendPoint[]
  onOpen?: (id: string) => void
  height?: number
}) {
  const n = points.length
  // Lề hai bên để chấm đầu/cuối không dính mép
  const x = (i: number) => (n <= 1 ? 50 : 4 + (i * 92) / (n - 1))
  const y = (p: number) => 100 - p
  const std = points.map((p, i) => ({ ...p, i })).filter((p) => p.standard)
  const line = std.map((p) => `${x(p.i)},${y(p.pct)}`).join(' ')
  const area = std.length > 1 ? `${x(std[0]!.i)},100 ${line} ${x(std[std.length - 1]!.i)},100` : ''
  return (
    <div className="relative ml-9" style={{ height }}>
      {[0, 50, PASS_PCT, 100].map((g) => (
        <div
          key={g}
          className={cx(
            'absolute inset-x-0 border-t',
            g === PASS_PCT ? 'border-dashed border-warning/80' : 'border-line',
          )}
          style={{ top: `${y(g)}%` }}
        >
          <span
            className={cx(
              'absolute -top-2 -left-9 w-8 text-right text-caption tabular-nums',
              g === PASS_PCT ? 'font-semibold text-warning' : 'text-faint',
            )}
          >
            {g}%
          </span>
        </div>
      ))}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
        {area && <polygon points={area} fill="var(--accent)" fillOpacity={0.1} />}
        {std.length > 1 && (
          <polyline
            points={line}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
        )}
      </svg>
      {points.map((p, i) => (
        <button
          key={p.id}
          type="button"
          onClick={() => onOpen?.(p.id)}
          title={p.title}
          aria-label={p.title}
          className="group absolute -translate-x-1/2 -translate-y-1/2 p-1.5"
          style={{ left: `${x(i)}%`, top: `${y(p.pct)}%` }}
        >
          <span
            className={cx(
              'block size-3 rounded-full border-2 transition-transform group-hover:scale-125',
              p.standard
                ? p.passed
                  ? 'border-success bg-success'
                  : 'border-danger bg-danger'
                : 'border-faint bg-surface',
            )}
          />
          <span className="pointer-events-none absolute -top-3.5 left-1/2 -translate-x-1/2 text-caption font-semibold text-muted tabular-nums group-hover:text-text">
            {p.pct}
          </span>
        </button>
      ))}
    </div>
  )
}

// Trạng thái học của một LO, suy từ mức nắm vững đang hiển thị
export type LearnStatus = 'review' | 'learning' | 'mastered' | 'new'
export const learnStatusOf = (band: MasteryBand | string | null | undefined): LearnStatus =>
  !band
    ? 'new'
    : band === 'critical' || band === 'weak'
      ? 'review'
      : band === 'strong' || band === 'potential'
        ? 'mastered'
        : 'learning'
export const LEARN_STATUS: Record<LearnStatus, { vi: string; tone: Tone; icon: LucideIcon; hint: string }> = {
  review: { vi: 'Cần ôn lại', tone: 'danger', icon: RotateCcw, hint: 'Sai nhiều – nên học lại bài và làm câu mới' },
  learning: { vi: 'Đang học', tone: 'info', icon: CircleDot, hint: 'Đã làm, đúng một phần – cần thêm bằng chứng' },
  mastered: { vi: 'Đã nắm', tone: 'success', icon: CheckCircle2, hint: 'Vững qua nhiều phiên và câu mới' },
  new: { vi: 'Chưa bắt đầu', tone: 'neutral', icon: Circle, hint: 'Chưa làm câu nào thuộc LO này' },
}
export const LEARN_ORDER: LearnStatus[] = ['mastered', 'learning', 'review', 'new']

// Nhãn trạng thái học có biểu tượng
export function StatusPill({ status, className }: { status: LearnStatus; className?: string }) {
  const s = LEARN_STATUS[status]
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-control px-1.5 py-0.5 text-caption font-medium',
        SOFT[s.tone],
        className,
      )}
    >
      <s.icon className="size-3.5" /> {s.vi}
    </span>
  )
}

// Thanh xếp chồng: tỉ lệ từng trạng thái trong một nhóm
export function StackBar({
  parts,
  className,
}: {
  parts: { value: number; tone: Tone; label: string }[]
  className?: string
}) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1
  return (
    <div
      className={cx('flex h-2 gap-0.5 overflow-hidden rounded-full bg-surface-3', className)}
      role="img"
      aria-label={parts.map((p) => `${p.label}: ${p.value}`).join(', ')}
    >
      {parts
        .filter((p) => p.value > 0)
        .map((p) => (
          <span key={p.label} className={BG[p.tone]} style={{ width: `${(p.value / total) * 100}%` }} />
        ))}
    </div>
  )
}

// Hộp nhắc có sắc thái: lưu ý, cảnh báo, gợi ý
export function Callout({
  tone = 'info',
  icon: Icon,
  title,
  children,
  className,
  testId,
}: {
  tone?: Tone
  icon?: LucideIcon
  title?: ReactNode
  children?: ReactNode
  className?: string
  testId?: string
}) {
  const border: Record<Tone, string> = {
    success: 'border-success/40',
    warning: 'border-warning/40',
    danger: 'border-danger/40',
    info: 'border-info/40',
    accent: 'border-accent/40',
    neutral: 'border-line',
  }
  return (
    <div
      className={cx('flex gap-3 rounded-card border bg-surface-2 p-3 text-body', border[tone], className)}
      data-testid={testId}
    >
      {Icon && <Icon className={cx('mt-0.5 size-4 shrink-0', TEXT[tone])} />}
      <div className="min-w-0 flex-1 space-y-1">
        {title && <div className="font-semibold">{title}</div>}
        {children}
      </div>
    </div>
  )
}

// Ô số liệu gọn có biểu tượng và chênh lệch
export function Kpi({
  icon: Icon,
  label,
  value,
  sub,
  tone = 'accent',
  delta,
}: {
  icon: LucideIcon
  label: ReactNode
  value: ReactNode
  sub?: ReactNode
  tone?: Tone
  delta?: ReactNode
}) {
  return (
    <div className="min-w-0 rounded-card border border-line bg-surface p-4">
      <div className="flex items-center gap-2 text-caption font-semibold text-muted">
        <span className={cx('flex size-7 shrink-0 items-center justify-center rounded-control', SOFT[tone])}>
          <Icon className="size-4" />
        </span>
        <span className="min-w-0">{label}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-2">
        <span className="font-display text-2xl font-semibold tabular-nums">{value}</span>
        {delta}
      </div>
      {sub && <div className="mt-0.5 text-caption text-faint">{sub}</div>}
    </div>
  )
}

// Chip thông tin ngắn có biểu tượng (số câu, thời gian, ngưỡng đạt)
export function Fact({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-control border border-line bg-surface-2 px-2.5 py-1 text-caption text-muted">
      <Icon className="size-3.5 shrink-0" /> {children}
    </span>
  )
}

// Ô vuông màu nhỏ dùng trong chú thích biểu đồ
export function Swatch({ tone, label, hollow }: { tone: Tone; label: string; hollow?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-caption text-muted">
      <span className={cx('size-2.5 rounded-full', hollow ? 'border-2 border-faint' : BG[tone])} /> {label}
    </span>
  )
}

export const softTone = (t: Tone) => SOFT[t]
