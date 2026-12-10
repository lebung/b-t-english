// Thành phần giao diện dùng chung của các màn phân tích ISTQB trên điện thoại (port từ desktop renderer kit.tsx)
// Chỉ dùng token màu, vùng chạm ≥ 44px, biểu đồ co theo bề ngang màn hình
import { ArrowDownRight, ArrowUpRight, CircleHelp, Minus, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Sheet, cx } from '../../components/ui'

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
export const softTone = (t: Tone) => SOFT[t]
export const toneBg = (t: Tone) => BG[t]

export const pct = (n: number | null | undefined) => (n === null || n === undefined ? '–' : `${n}%`)
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
export const dateVi = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '–'
export const dayVi = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }) : '–'

// Ô bảng tô màu theo tỉ lệ đúng
export const heat = (v: number | null | undefined) =>
  v === null || v === undefined
    ? 'text-faint'
    : v >= PASS_PCT
      ? 'bg-success/15 text-success'
      : v >= 50
        ? 'bg-warning/15 text-warning'
        : 'bg-danger/15 text-danger'

// Nhãn tiếng Việt dùng chung
export const PATTERN_VI: Record<string, string> = {
  definition_confusion: 'Nhầm định nghĩa',
  concept_confusion: 'Nhầm hai khái niệm gần nhau',
  wording_misread: 'Đọc sai câu chữ',
  negative_keyword_missed: 'Bỏ sót từ phủ định (NOT)',
  scenario_misread: 'Hiểu sai tình huống',
  technique_misapplied: 'Áp dụng sai kỹ thuật',
  calculation_error: 'Tính toán sai',
  logic_error: 'Suy luận sai',
  guessing: 'Đoán nhanh (sai dưới 20 giây)',
  time_management: 'Phân bổ thời gian',
}
export const STRENGTH_VI: Record<string, string> = {
  confirmed: 'đã xác nhận',
  probable: 'có khả năng',
  hypothesis: 'giả thuyết (mới gặp 1 lần)',
}
export const MODE_SHORT: Record<string, string> = {
  standard: 'Đề chuẩn',
  adaptive: 'Luyện',
  diagnostic: 'Chẩn đoán',
  sample: 'Đề mẫu',
}
export const CHAPTER_VI: Record<number, string> = {
  1: 'Cơ bản về kiểm thử',
  2: 'Kiểm thử trong vòng đời phát triển phần mềm',
  3: 'Kiểm thử tĩnh',
  4: 'Phân tích và thiết kế kiểm thử',
  5: 'Quản lý các hoạt động kiểm thử',
  6: 'Công cụ kiểm thử',
}

// Thẻ có tiêu đề, biểu tượng, nút "?" giải thích và hành động
export function Panel({
  title,
  icon: Icon,
  tone = 'accent',
  subtitle,
  help,
  action,
  children,
  className,
  testId,
}: {
  title: ReactNode
  icon?: LucideIcon
  tone?: Tone
  subtitle?: ReactNode
  help?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
  testId?: string
}) {
  return (
    <section
      className={cx('rounded-card border border-line bg-surface p-4 shadow-card', className)}
      data-testid={testId}
    >
      <header className="mb-3 flex items-start gap-2.5">
        {Icon && (
          <span className={cx('flex size-8 shrink-0 items-center justify-center rounded-control', SOFT[tone])}>
            <Icon className="size-4" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold leading-tight">{title}</h2>
          {subtitle && <p className="mt-0.5 text-caption text-muted">{subtitle}</p>}
        </div>
        {help && <Help title={typeof title === 'string' ? title : 'Giải thích'}>{help}</Help>}
      </header>
      {children}
      {action && <div className="mt-3">{action}</div>}
    </section>
  )
}

// Nút "?" mở bảng giải thích thuật ngữ
export function Help({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Giải thích: ${title}`}
        className="-m-1.5 inline-flex size-11 shrink-0 items-center justify-center rounded-control text-muted active:bg-surface-2"
      >
        <CircleHelp className="size-5" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <div className="space-y-2.5 text-sm leading-relaxed">{children}</div>
      </Sheet>
    </>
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
        'inline-flex shrink-0 items-center gap-0.5 rounded-control px-1.5 py-0.5 text-caption font-semibold tabular-nums',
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

// Thanh mức đúng có vạch ngưỡng đạt; nhãn trên, thanh dưới để vừa màn hẹp
export function Meter({
  label,
  value,
  detail,
  hint,
  onClick,
}: {
  label: ReactNode
  value: number | null
  detail?: ReactNode
  hint?: ReactNode
  onClick?: () => void
}) {
  const tone = toneOf(value)
  const body = (
    <>
      <span className="flex items-baseline gap-2 text-sm">
        <span className="min-w-0 flex-1 truncate text-left">{label}</span>
        <span className={cx('shrink-0 font-semibold tabular-nums', value === null ? 'text-faint' : TEXT[tone])}>
          {value === null ? '–' : `${value}%`}
        </span>
        {detail && <span className="shrink-0 text-caption text-faint tabular-nums">{detail}</span>}
      </span>
      <span className="relative mt-1 block h-2 rounded-full bg-surface-3" aria-hidden>
        {value !== null && (
          <span
            className={cx('absolute inset-y-0 left-0 rounded-full', BG[tone])}
            style={{ width: `${Math.max(2, Math.min(100, value))}%` }}
          />
        )}
        <span className="absolute -inset-y-1 w-0.5 bg-text/50" style={{ left: `${PASS_PCT}%` }} />
      </span>
      {hint && <span className="mt-0.5 block text-left text-caption text-muted">{hint}</span>}
    </>
  )
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className="block min-h-11 w-full rounded-control px-1 py-1.5 active:bg-surface-2"
    >
      {body}
    </button>
  ) : (
    <div className="px-1 py-1.5">{body}</div>
  )
}

// Vòng điểm có vạch ngưỡng đạt; số lớn ở giữa
export function ScoreRing({
  value,
  size = 112,
  stroke = 10,
  children,
  threshold = PASS_PCT,
}: {
  value: number | null
  size?: number
  stroke?: number
  children?: ReactNode
  threshold?: number | null
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(100, value ?? 0)) / 100
  const tone = threshold === null ? 'accent' : toneOf(value)
  const a = ((threshold ?? 0) / 100) * 2 * Math.PI - Math.PI / 2
  const inner = r - stroke / 2 - 2
  const outer = r + stroke / 2 + 2
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none" stroke="var(--surface-3)" />
        {value !== null && (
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

export interface TrendPoint {
  id: string
  pct: number
  standard: boolean
  passed: boolean
  title: string
}

// Biểu đồ điểm qua các bài: đường nối đề chuẩn, vạch ngưỡng đạt, chạm chấm để mở bài
export function TrendChart({
  points,
  onOpen,
  height = 180,
}: {
  points: TrendPoint[]
  onOpen?: (id: string) => void
  height?: number
}) {
  const n = points.length
  const x = (i: number) => (n <= 1 ? 50 : 5 + (i * 90) / (n - 1))
  const y = (p: number) => 100 - p
  const std = points.map((p, i) => ({ ...p, i })).filter((p) => p.standard)
  const line = std.map((p) => `${x(p.i)},${y(p.pct)}`).join(' ')
  const area = std.length > 1 ? `${x(std[0]!.i)},100 ${line} ${x(std[std.length - 1]!.i)},100` : ''
  // Nhiều chấm thì bỏ số trên chấm cho đỡ rối
  const showLabels = n <= 12
  return (
    <div className="relative ml-8 mr-1 mt-3" style={{ height }} data-testid="istqb-trend-chart">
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
              'absolute -left-8 -top-2 w-7 text-right text-caption tabular-nums',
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
          aria-label={p.title}
          title={p.title}
          className="absolute flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
          style={{ left: `${x(i)}%`, top: `${y(p.pct)}%` }}
        >
          <span
            className={cx(
              'block size-3 rounded-full border-2',
              p.standard
                ? p.passed
                  ? 'border-success bg-success'
                  : 'border-danger bg-danger'
                : 'border-faint bg-surface',
            )}
          />
          {showLabels && (
            <span className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 text-caption font-semibold tabular-nums text-muted">
              {p.pct}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}

// Chú thích màu của biểu đồ xu hướng
export function TrendLegend() {
  return (
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-caption text-muted">
      <Swatch tone="success" label="Đề chuẩn đạt" />
      <Swatch tone="danger" label="Đề chuẩn chưa đạt" />
      <Swatch tone="neutral" hollow label="Bài luyện/chẩn đoán" />
    </div>
  )
}

export function Swatch({ tone, label, hollow }: { tone: Tone; label: string; hollow?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cx('size-2.5 rounded-full', hollow ? 'border-2 border-faint' : BG[tone])} /> {label}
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

// Hai thanh trước → sau và chip chênh lệch (so sánh bài)
export function ChangeBar({
  label,
  before,
  after,
}: {
  label: string
  before: number | null | undefined
  after: number | null | undefined
}) {
  const bar = (v: number | null | undefined, faded: boolean) => (
    <span className="relative block h-1.5 rounded-full bg-surface-3">
      {v !== null && v !== undefined && (
        <span
          className={cx('absolute inset-y-0 left-0 rounded-full', faded ? 'bg-faint/60' : BG[toneOf(v)])}
          style={{ width: `${Math.max(2, v)}%` }}
        />
      )}
      <span className="absolute -inset-y-0.5 w-px bg-text/40" style={{ left: `${PASS_PCT}%` }} />
    </span>
  )
  const d = before !== null && before !== undefined && after !== null && after !== undefined ? after - before : null
  return (
    <div className="py-1.5">
      <div className="mb-1 flex items-center gap-2 text-sm">
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span className="text-caption tabular-nums text-faint">{pct(before)}</span>
        <span className="text-caption text-faint">→</span>
        <span className="text-caption font-semibold tabular-nums">{pct(after)}</span>
        <Delta value={d} />
      </div>
      <span className="block space-y-1">
        {bar(before, true)}
        {bar(after, false)}
      </span>
    </div>
  )
}

// Hộp nhắc có sắc thái
export function Callout({
  tone = 'info',
  icon: Icon,
  title,
  children,
  className,
}: {
  tone?: Tone
  icon?: LucideIcon
  title?: ReactNode
  children?: ReactNode
  className?: string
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
    <div className={cx('flex gap-3 rounded-card border bg-surface-2 p-3 text-sm', border[tone], className)}>
      {Icon && <Icon className={cx('mt-0.5 size-4 shrink-0', TEXT[tone])} />}
      <div className="min-w-0 flex-1 space-y-1">
        {title && <div className="font-semibold">{title}</div>}
        {children}
      </div>
    </div>
  )
}

// Ô chọn nhanh dạng chip (bộ lọc), vùng chạm 44px
export function ChoiceChips<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  label?: string
}) {
  return (
    <div>
      {label && <div className="mb-1.5 text-footnote text-muted">{label}</div>}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
            className={cx(
              'min-h-11 rounded-full border px-3.5 text-sm',
              o.value === value ? 'border-accent bg-accent/15 font-semibold text-accent' : 'border-line text-muted',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

// Ô chọn ngày (16px để iOS không phóng to)
export function DateField({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  min?: string
  max?: string
}) {
  return (
    <label className="block min-w-0 flex-1">
      <span className="mb-1.5 block text-footnote text-muted">{label}</span>
      <input
        type="date"
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full min-w-0 rounded-control border border-line bg-surface-2 px-2 text-base text-text outline-none focus:border-b-2 focus:border-b-accent"
      />
    </label>
  )
}
