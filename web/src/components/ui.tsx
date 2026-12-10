// Thành phần UI nhỏ kiểu Fluent cho PWA
import { ChevronRight, Loader2, X } from 'lucide-react'
import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

// Ghép class, bỏ giá trị falsy
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success'
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink font-semibold active:opacity-80',
  secondary: 'bg-surface-2 text-text border border-line active:bg-surface-3',
  ghost: 'text-muted active:bg-surface-2',
  danger: 'bg-danger/15 text-danger border border-danger/30 active:bg-danger/25',
  success: 'bg-success/15 text-success border border-success/30 active:bg-success/25',
}
// sm chỉ gọn chiều ngang và chữ; vẫn cao 44px để đủ vùng chạm (PLAN 4.5). Nút chính không dùng sm.
const SIZES = {
  sm: 'min-h-11 px-3 text-sm gap-1.5',
  md: 'h-11 px-4 text-body gap-2',
  lg: 'h-12 px-5 text-base gap-2',
}

// Nút theo biến thể và cỡ, có trạng thái loading
export function Button({
  variant = 'secondary',
  size = 'md',
  loading,
  icon,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: keyof typeof SIZES
  loading?: boolean
  icon?: ReactNode
}) {
  return (
    <button
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center whitespace-nowrap rounded-control transition-colors duration-100 select-none disabled:border-transparent disabled:bg-surface-3 disabled:text-disabled',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      data-variant={variant}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  )
}

// Thẻ nội dung
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('rounded-card border border-line bg-surface p-4 shadow-card', className)}>{children}</div>
}

// Tiêu đề phần, có thể kèm nút hành động
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-5 flex items-center justify-between px-1">
      <h2 className="text-footnote font-semibold text-muted">{children}</h2>
      {action}
    </div>
  )
}

// Ô nhập có nhãn
export function Input({ label, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  return (
    <label className="block">
      {label && <span className="mb-1.5 block text-footnote text-muted">{label}</span>}
      <input
        className={cx(
          'h-11 w-full rounded-control border border-line border-b-line-control bg-surface-2 px-3 text-body-lg text-text outline-none placeholder:text-faint focus:border-b-accent focus:border-b-2',
          className,
        )}
        {...rest}
      />
    </label>
  )
}

// Thanh tiến độ, value từ 0 đến 1
export function ProgressBar({
  value,
  className,
  tone = 'accent',
  mark,
}: {
  value: number
  className?: string
  tone?: 'accent' | 'success' | 'warning' | 'danger'
  /** Vạch mốc (0..1), ví dụ ngưỡng đạt. */
  mark?: number
}) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100)
  const fill = { accent: 'bg-accent', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger' }[tone]
  return (
    <div
      className={cx('relative h-1.5 w-full overflow-hidden rounded-full bg-surface-3', className)}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={cx('h-full rounded-full transition-[width] duration-300', fill)} style={{ width: `${pct}%` }} />
      {mark !== undefined && (
        <div className="absolute inset-y-0 w-0.5 bg-text/70" style={{ left: `${Math.round(mark * 100)}%` }} />
      )}
    </div>
  )
}

// Bộ chọn phân đoạn
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="flex rounded-control border border-line bg-surface-2 p-0.5" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            'min-h-11 min-w-0 flex-1 truncate rounded-control px-1 text-sm transition-colors',
            // Ô đang chọn: nền surface đặc, chữ nhấn (PLAN 4.1), viền control đạt 3:1
            o.value === value
              ? 'bg-surface font-semibold text-accent shadow-card ring-1 ring-line-control'
              : 'text-muted',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

// Trạng thái trống
export function Empty({ icon, children, action }: { icon?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <Card className="flex flex-col items-center gap-3 py-10 text-center">
      {icon && <div className="text-faint">{icon}</div>}
      <p className="max-w-xs text-sm text-muted">{children}</p>
      {action}
    </Card>
  )
}

// Hộp thông báo theo mức độ
export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warning' | 'danger'; children: ReactNode }) {
  const tones = {
    info: 'border-info/30 bg-info/10 text-text',
    warning: 'border-warning/40 bg-warning/10 text-text',
    danger: 'border-danger/40 bg-danger/10 text-text',
  }
  return <div className={cx('rounded-card border px-3 py-2.5 text-sm', tones[tone])}>{children}</div>
}

// Vòng quay chờ
export function Spinner() {
  return <Loader2 className="size-5 animate-spin text-muted" />
}

// Biểu đồ cột SVG; nhãn là HTML bên dưới để chữ không bị kéo giãn
export function BarChart({
  data,
  height = 120,
  format = (v: number) => String(v),
  showEvery = 1,
}: {
  data: { label: string; value: number; highlight?: boolean }[]
  height?: number
  format?: (v: number) => string
  /** Chỉ hiện nhãn trục mỗi n cột (biểu đồ ngày dày). */
  showEvery?: number
}) {
  const max = Math.max(1, ...data.map((d) => d.value))
  const n = Math.max(1, data.length)
  const colW = 10
  return (
    <div>
      <div className="mb-1 flex justify-end text-caption text-muted">
        <span className="font-mono">cao nhất {format(max)}</span>
      </div>
      <svg
        viewBox={`0 0 ${n * colW} 100`}
        preserveAspectRatio="none"
        className="block w-full"
        style={{ height }}
        role="img"
        aria-label={data.map((d) => `${d.label}: ${format(d.value)}`).join(', ')}
      >
        <line
          x1="0"
          x2={n * colW}
          y1="100"
          y2="100"
          stroke="var(--line-strong)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
        {data.map((d, i) => {
          const h = d.value > 0 ? Math.max(2, (d.value / max) * 96) : 0
          return (
            <rect
              key={`${d.label}-${i}`}
              x={i * colW + colW * 0.2}
              y={100 - h}
              width={colW * 0.6}
              height={h}
              fill={d.highlight ? 'var(--accent)' : 'color-mix(in srgb, var(--accent) 50%, transparent)'}
            >
              <title>{`${d.label}: ${format(d.value)}`}</title>
            </rect>
          )
        })}
      </svg>
      <div
        className="mt-1 grid text-center text-caption text-muted"
        style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
      >
        {data.map((d, i) => {
          // Nhãn thưa (showEvery > 1) tràn ra hai bên tâm cột thay vì bị cắt; bỏ nhãn đều đặn sát nhãn cuối để không dính nhau
          const last = i === n - 1
          const show = last || (i % showEvery === 0 && (showEvery === 1 || n - 1 - i >= showEvery))
          return (
            <span
              key={`${d.label}-${i}`}
              className={cx(
                showEvery === 1
                  ? 'truncate'
                  : cx('flex whitespace-nowrap', i === 0 ? 'justify-start' : last ? 'justify-end' : 'justify-center'),
                d.highlight && 'font-semibold text-text',
              )}
            >
              {show ? d.label : ''}
            </span>
          )
        })}
      </div>
    </div>
  )
}

// Nhãn nhỏ theo sắc thái
export function Chip({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger'
  children: ReactNode
  className?: string
}) {
  const tones = {
    neutral: 'bg-surface-3 text-muted',
    accent: 'bg-accent/15 text-accent',
    success: 'bg-success/15 text-success',
    warning: 'bg-warning/15 text-warning',
    danger: 'bg-danger/15 text-danger',
  }
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center gap-1 rounded-control px-1.5 py-0.5 text-caption font-semibold leading-4',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

// Ô số liệu: giá trị lớn, nhãn nhỏ
export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-card border border-line bg-surface-2 px-3 py-2.5">
      <div className="line-clamp-2 text-caption break-words text-muted">{label}</div>
      <div className="mt-0.5 truncate font-display text-subtitle font-semibold">{value}</div>
      {hint && <div className="line-clamp-2 text-caption break-words text-faint">{hint}</div>}
    </div>
  )
}

// Công tắc bật/tắt có nhãn, vùng chạm cao 44px
export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
  hint?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-11 w-full items-center gap-3 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm">{label}</span>
        {hint && <span className="block text-caption text-faint">{hint}</span>}
      </span>
      <span
        className={cx(
          'relative h-6 w-10 shrink-0 rounded-full border transition-colors',
          checked ? 'border-accent bg-accent' : 'border-line-control bg-transparent',
        )}
      >
        <span
          className={cx(
            'absolute top-0.5 size-4 rounded-full transition-[left]',
            checked ? 'left-[1.125rem] bg-accent-ink' : 'left-0.5 bg-muted',
          )}
        />
      </span>
    </button>
  )
}

// Dòng danh sách bấm được (link), có mũi tên phải
export function RowLink({
  to,
  children,
  right,
  className,
}: {
  to: string
  children: ReactNode
  right?: ReactNode
  className?: string
}) {
  return (
    <Link to={to} className={cx('flex min-h-12 items-center gap-3 px-4 py-2.5 active:bg-surface-2', className)}>
      <div className="min-w-0 flex-1">{children}</div>
      {right}
      <ChevronRight className="size-4 shrink-0 text-faint" />
    </Link>
  )
}

// Bảng trượt từ dưới lên (chọn chế độ, xác nhận nộp bài, lưới câu hỏi)
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Đóng" className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="pb-safe relative mx-auto max-h-[85%] w-full max-w-xl overflow-y-auto rounded-t-card border-t border-line bg-layer shadow-card">
        <div className="sticky top-0 z-10 flex items-center gap-2 bg-layer px-4 pb-2 pt-3">
          <h2 className="flex-1 text-base font-semibold">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Đóng"
            className="inline-flex size-11 items-center justify-center rounded-control text-muted active:bg-surface-2"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="px-4 pb-4">{children}</div>
      </div>
    </div>
  )
}
