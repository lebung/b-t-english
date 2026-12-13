// Thành phần thẻ và số liệu dùng chung của điện thoại (đưa lên từ kit ISTQB, PLAN 1.6):
// Panel, Help, Meter, ScoreRing, Callout, FilterChips, DateField và bảng sắc thái Tone
import { CircleHelp, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { cn, cx, Sheet } from './ui'

export const PASS_PCT = 65

export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'accent' | 'neutral'
export const BG: Record<Tone, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
  accent: 'bg-accent',
  neutral: 'bg-faint',
}
export const TEXT: Record<Tone, string> = {
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  info: 'text-info',
  accent: 'text-accent',
  neutral: 'text-muted',
}
export const SOFT: Record<Tone, string> = {
  success: 'bg-success/15 text-success',
  warning: 'bg-warning/15 text-warning',
  danger: 'bg-danger/15 text-danger',
  info: 'bg-info/15 text-info',
  accent: 'bg-accent/15 text-accent',
  neutral: 'bg-surface-3 text-muted',
}
export const STROKE: Record<Tone, string> = {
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
  id,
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
  /** Đích của mục lục nhảy phần (JumpNav); chừa chỗ cho phần dính ở đầu trang */
  id?: string
}) {
  return (
    <section
      id={id}
      className={cn('rounded-card border border-line bg-surface p-4 shadow-card', id && 'scroll-mt-28', className)}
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
        <div className="space-y-2.5 text-body leading-relaxed">{children}</div>
      </Sheet>
    </>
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
      <span className="flex items-baseline gap-2 text-body">
        <span className="min-w-0 flex-1 text-pretty text-left">{label}</span>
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
    <div className={cn('flex gap-3 rounded-card border bg-surface-2 p-3 text-body', border[tone], className)}>
      {Icon && <Icon className={cx('mt-0.5 size-4 shrink-0', TEXT[tone])} />}
      <div className="min-w-0 flex-1 space-y-1">
        {title && <div className="font-semibold">{title}</div>}
        {children}
      </div>
    </div>
  )
}

// Chip lọc (trước là FilterChips trong kit ISTQB), vùng chạm 44px
export function FilterChips<T extends string | number>({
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
              'min-h-11 rounded-full border px-3.5 text-body',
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
        className="h-11 w-full min-w-0 rounded-control border border-line bg-surface-2 px-2 text-body-lg text-text outline-none focus:border-b-2 focus:border-b-accent"
      />
    </label>
  )
}
