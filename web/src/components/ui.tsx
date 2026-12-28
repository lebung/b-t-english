// Thành phần UI nhỏ kiểu Fluent cho PWA
import { AlertTriangle, ChevronRight, CloudOff, Loader2, RefreshCw, SearchX, X } from 'lucide-react'
import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type TouchEvent,
} from 'react'
import { useOnline } from '@shared/useOnline'
import { createPortal } from 'react-dom'
import { Link, NavLink, useLocation, type LinkProps } from 'react-router-dom'
import { cn } from './cn'
import { useActionSlot } from './Page'
import { motionDelay, scrollBehavior } from '../lib/motion'

export { cn }

// Ghép class, bỏ giá trị falsy (không gộp; component thư viện dùng cn để class ghi đè có tác dụng)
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
  sm: 'min-h-11 px-3 text-body gap-1.5',
  // Cỡ chữ lớn: nhãn có thể xuống dòng nên nút cao theo chữ
  md: 'h-11 px-4 text-body gap-2 in-data-font-large:min-h-11 in-data-font-large:h-auto in-data-font-large:py-1.5',
  lg: 'h-12 px-5 text-body-lg gap-2 in-data-font-large:min-h-12 in-data-font-large:h-auto in-data-font-large:py-1.5',
}

// Nút theo biến thể và cỡ, có trạng thái loading
/** Class của Button cho liên kết trông như nút (Link dẫn tới trang khác trong trạng thái rỗng, không tìm thấy). */
export function buttonClass(variant: Variant = 'secondary', size: keyof typeof SIZES = 'md'): string {
  return cn(
    'inline-flex items-center justify-center whitespace-nowrap rounded-control [&>svg]:shrink-0 transition-colors duration-100 select-none',
    VARIANTS[variant],
    SIZES[size],
  )
}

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
      className={cn(
        'inline-flex items-center justify-center whitespace-nowrap rounded-control [&>svg]:shrink-0 transition-colors duration-100 select-none disabled:border-transparent disabled:bg-surface-3 disabled:text-disabled',
        VARIANTS[variant],
        // Nút ghost bị khóa không có nền đặc, để không nổi hơn nút đang dùng được (PLAN 4.1, duyệt GĐ4)
        variant === 'ghost' && 'disabled:bg-transparent',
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

// Liên kết trông như Button (PLAN 6.2): một điểm dừng duy nhất cho trình đọc màn hình, thay cho <Link><Button/></Link>
export function LinkButton({
  to,
  variant = 'secondary',
  size = 'md',
  icon,
  className,
  children,
  ...rest
}: Omit<LinkProps, 'className'> & {
  variant?: Variant
  size?: keyof typeof SIZES
  icon?: ReactNode
  className?: string
}) {
  return (
    <Link to={to} className={cn(buttonClass(variant, size), className)} data-variant={variant} {...rest}>
      {icon}
      {children}
    </Link>
  )
}

// Đệm trong thẻ (PLAN 4.3: 16px; thẻ gọn 12px). rows: danh sách hàng tự có đệm dọc; lg: thẻ trống, thẻ giữa màn
const CARD_PADDING = {
  none: 'p-0',
  sm: 'p-3',
  md: 'p-4',
  rows: 'px-4 py-1',
  lg: 'px-4 py-8',
} as const
// Sắc thái thẻ: viền màu và nền nhạt; subtle là thẻ phụ nền surface-2, không bóng
const CARD_TONE = {
  accent: 'border-accent/40 bg-accent/5',
  // Chỉ viền nhấn, nền thường: thẻ nổi bật trong danh sách mà không giống thông báo
  outline: 'border-accent/70',
  success: 'border-success/40 bg-success/5',
  warning: 'border-warning/40 bg-warning/5',
  danger: 'border-danger/40 bg-danger/5',
  subtle: 'bg-surface-2 shadow-none',
} as const
export type CardPadding = keyof typeof CARD_PADDING
export type CardTone = keyof typeof CARD_TONE

// Thẻ nội dung. Đệm và màu qua prop (padding, tone), không qua className
export function Card({
  padding = 'md',
  tone,
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { padding?: CardPadding; tone?: CardTone | null; children: ReactNode }) {
  return (
    <div
      className={cn(
        'rounded-card border border-line bg-surface shadow-card',
        CARD_PADDING[padding],
        tone && CARD_TONE[tone],
        className,
      )}
      data-card={tone ?? ''}
      {...rest}
    >
      {children}
    </div>
  )
}

// Thẻ danh sách: hàng chạm mép, đường kẻ giữa các hàng (hàng tự có đệm, ví dụ RowLink)
export function ListCard({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { tone?: CardTone | null; children: ReactNode }) {
  return (
    <Card padding="none" className={cn('divide-y divide-line overflow-hidden', className)} {...rest}>
      {children}
    </Card>
  )
}

// Tiêu đề phần, có thể kèm nút hành động; thẳng mép thẻ, cách khối trên 24px (PLAN 4.3)
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-6 flex min-h-6 items-center justify-between gap-2 first:mt-0">
      <h2 className="text-footnote font-semibold text-muted">{children}</h2>
      {action}
    </div>
  )
}

// Nút chỉ có biểu tượng: vùng chạm 44px, bắt buộc có aria-label
export function IconButton({
  label,
  icon,
  tone = 'muted',
  className,
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> & {
  label: string
  icon: ReactNode
  tone?: 'muted' | 'accent' | 'danger'
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-control transition-colors active:bg-surface-2 disabled:text-disabled',
        tone === 'accent' ? 'text-accent' : tone === 'danger' ? 'text-danger' : 'text-muted',
        className,
      )}
      {...rest}
    >
      {icon}
    </button>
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
  label,
}: {
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (v: T) => void
  /** Có tên thì là nhóm chọn một (radiogroup, aria-checked) như SegmentedControl máy tính; không có thì giữ dạng tab cũ */
  label?: string
}) {
  const radio = label !== undefined
  return (
    <div
      className="flex rounded-control border border-line bg-surface-2 p-0.5"
      role={radio ? 'radiogroup' : 'tablist'}
      aria-label={label}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role={radio ? 'radio' : 'tab'}
          {...(radio ? { 'aria-checked': o.value === value } : { 'aria-selected': o.value === value })}
          onClick={() => onChange(o.value)}
          className={cx(
            // Nhãn dài ở 320 xuống dòng thay vì bị cắt ('Học thuật (Acade…')
            // basis-0: các ô chia đều bề rộng dù một nhãn xuống hai dòng (trang Thi thử IELTS 320)
            'min-h-11 min-w-0 flex-1 basis-0 rounded-control px-1 py-1 text-body leading-tight break-words transition-colors',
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

// Trạng thái trống: giải thích và một hành động chính nếu làm được (PLAN 4.6 mục 7).
// Dạng cũ { icon, children, action } vẫn dùng được; dạng mới { icon, title, description, primary, secondary }
export function Empty({
  icon,
  title,
  description,
  children,
  primary,
  secondary,
  action,
}: {
  icon?: ReactNode
  title?: ReactNode
  description?: ReactNode
  children?: ReactNode
  primary?: ReactNode
  secondary?: ReactNode
  /** Tên cũ của primary. */
  action?: ReactNode
}) {
  const main = primary ?? action
  return (
    <Card padding="lg" className="flex flex-col items-center gap-3 text-center">
      {icon && <div className="text-muted">{icon}</div>}
      {title && <h2 className="text-body-lg font-semibold">{title}</h2>}
      {(description ?? children) && <p className="max-w-xs text-body text-muted">{description ?? children}</p>}
      {(main || secondary) && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {main}
          {secondary}
        </div>
      )}
    </Card>
  )
}

// Trạng thái lỗi: nói chuyện gì xảy ra và có nút Thử lại; mất mạng thì nói riêng
export function ErrorState({
  title,
  message,
  onRetry,
  offline,
  retryLabel = 'Thử lại',
}: {
  title?: ReactNode
  message?: ReactNode
  onRetry?: () => void
  /** Mặc định theo useOnline(). */
  offline?: boolean
  retryLabel?: string
}) {
  const online = useOnline()
  const off = offline ?? !online
  return (
    <Card padding="lg" className="flex flex-col items-center gap-3 text-center" role="alert">
      <div className={off ? 'text-muted' : 'text-warning'}>
        {off ? <CloudOff className="size-8" /> : <AlertTriangle className="size-8" />}
      </div>
      <h2 className="text-body-lg font-semibold">
        {title ?? (off ? 'Bạn đang ngoại tuyến' : 'Không tải được dữ liệu')}
      </h2>
      <p className="max-w-xs text-body text-muted">
        {message ??
          (off
            ? 'Kết nối mạng rồi bấm Thử lại. Phần đã học vẫn được lưu trên máy.'
            : 'Có lỗi khi tải. Bấm Thử lại; nếu vẫn lỗi, thử lại sau ít phút.')}
      </p>
      {onRetry && (
        <Button icon={<RefreshCw className="size-4" />} onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </Card>
  )
}

// Không tìm thấy (bài, kết quả, đề, từ…): nói rõ và đưa về danh sách, không có nút Thử lại vì thử lại
// cũng không ra (PLAN 3.7). Cùng một hình cho mọi màn: biểu tượng, tiêu đề ngắn, một câu lý do, nút quay về.
export function NotFoundState({
  title = 'Không tìm thấy bài',
  message,
  backTo,
  backLabel = 'Về danh sách',
  secondary,
}: {
  title?: ReactNode
  message?: ReactNode
  /** Trang danh sách để quay về. */
  backTo: string
  backLabel?: string
  secondary?: ReactNode
}) {
  return (
    <Card padding="lg" className="flex flex-col items-center gap-3 text-center" data-state="not-found">
      <div className="text-muted">
        <SearchX className="size-8" />
      </div>
      <h2 className="text-body-lg font-semibold">{title}</h2>
      {message && <p className="max-w-xs text-body text-muted">{message}</p>}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Link to={backTo} className={buttonClass()}>
          {backLabel}
        </Link>
        {secondary}
      </div>
    </Card>
  )
}

// Trạng thái đang tải: khung xương theo hình nội dung (thẻ có tiêu đề và vài dòng)
export function LoadingState({
  cards = 2,
  lines = 3,
  label = 'Đang tải',
}: {
  cards?: number
  lines?: number
  label?: string
}) {
  return (
    <div className="space-y-3" role="status" aria-live="polite" aria-label={label}>
      {Array.from({ length: cards }, (_, i) => (
        <Card key={i} className="space-y-3" aria-hidden>
          <div className="h-4 w-1/2 animate-pulse rounded-control bg-surface-3" />
          {Array.from({ length: lines }, (_, j) => (
            <div
              key={j}
              className="h-3 animate-pulse rounded-control bg-surface-3"
              style={{ width: `${90 - ((i + j) % 3) * 15}%` }}
            />
          ))}
        </Card>
      ))}
    </div>
  )
}

// Hộp thông báo theo mức độ
export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warning' | 'danger'; children: ReactNode }) {
  const tones = {
    info: 'border-info/30 bg-info/10 text-text',
    warning: 'border-warning/40 bg-warning/10 text-text',
    danger: 'border-danger/40 bg-danger/10 text-text',
  }
  return <div className={cn('rounded-card border px-3 py-2.5 text-body', tones[tone])}>{children}</div>
}

// Việc cần AI báo trước khi ngoại tuyến (PLAN 3.7): một dải trung tính đầu màn, chỉ hiện khi mất mạng.
// children nói việc gì cần mạng và phần nào vẫn được giữ; nút AI dùng needsNetwork() để khóa và ghi "Cần mạng".
export function NeedsNetworkNotice({ children }: { children: ReactNode }) {
  const online = useOnline()
  if (online) return null
  return (
    <div
      className="flex items-start gap-2 rounded-card border border-line bg-surface-2 px-3 py-2.5 text-body"
      role="status"
      data-testid="needs-network"
    >
      <CloudOff className="mt-0.5 size-4 shrink-0 text-muted" />
      <span>{children}</span>
    </div>
  )
}

/**
 * Dải báo đầu trang của khung app (nhắc học, bản mới; PLAN 3.8): biểu tượng, chữ, một nút chính và "Để sau".
 * Nút cao 44px; khổ hẹp thì hai nút xuống hàng dưới chữ, không bóp chữ.
 */
export function Banner({
  tone = 'accent',
  icon,
  children,
  primary,
  dismissLabel = 'Để sau',
  onDismiss,
  testId,
}: {
  tone?: 'accent' | 'warning'
  icon?: ReactNode
  children: ReactNode
  primary?: ReactNode
  dismissLabel?: string
  onDismiss?: () => void
  testId?: string
}) {
  const tones = { accent: 'border-accent/40 bg-accent/10', warning: 'border-warning/40 bg-warning/10' }
  return (
    <div
      className={cn('mb-3 rounded-card border px-3 py-2.5 text-body', tones[tone])}
      role="status"
      data-testid={testId}
    >
      <div className="flex items-start gap-2">
        {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      {(primary || onDismiss) && (
        <div className="mt-2 flex flex-wrap justify-end gap-2">
          {onDismiss && (
            <Button variant="ghost" size="sm" onClick={onDismiss}>
              {dismissLabel}
            </Button>
          )}
          {primary}
        </div>
      )}
    </div>
  )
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
      className={cn(
        // max-w-full: chip dài (lời khuyên của Huấn luyện ở cỡ chữ lớn) xuống dòng trong khung thay vì tràn ra ngoài
        'inline-flex max-w-full shrink-0 items-center gap-1 rounded-control px-1.5 py-0.5 text-caption font-semibold leading-4',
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
        <span className="block text-body">{label}</span>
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
  replace,
  ...rest
}: {
  to: string
  children: ReactNode
  right?: ReactNode
  className?: string
  /** Thay mục lịch sử hiện tại (chuyển bài trước/sau, không chồng lịch sử). */
  replace?: boolean
  'data-testid'?: string
}) {
  return (
    <Link
      to={to}
      replace={replace}
      className={cn('flex min-h-12 items-center gap-3 px-4 py-2.5 active:bg-surface-2', className)}
      {...rest}
    >
      <div className="min-w-0 flex-1">{children}</div>
      {right}
      <ChevronRight className="size-4 shrink-0 text-faint" />
    </Link>
  )
}

// Bảng trượt từ dưới lên (chọn chế độ, xác nhận nộp bài, lưới câu hỏi).
// Tay nắm, vuốt xuống để đóng, nút đóng 44px, mở và đóng trượt ngắn (tắt khi giảm chuyển động)
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  /** Hàng nút dính đáy sheet (nội dung dài hơn sheet vẫn thấy nút chính, chỉ phần trên cuộn). */
  footer?: ReactNode
}) {
  const [shown, setShown] = useState(open)
  const [leaving, setLeaving] = useState(false)
  const [drag, setDrag] = useState(0)
  const start = useRef<number | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (open) {
      setShown(true)
      setLeaving(false)
      setDrag(0)
    } else if (shown) {
      // Đóng từ bên ngoài: trượt xuống rồi mới gỡ
      setLeaving(true)
      const t = window.setTimeout(() => {
        setShown(false)
        setLeaving(false)
        setDrag(0)
      }, motionDelay(140))
      return () => window.clearTimeout(t)
    }
    return undefined
  }, [open, shown])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!shown) return null
  // Vuốt bắt đầu ở tay nắm hoặc đầu bảng; nội dung đang cuộn giữa chừng thì không kéo bảng
  const onTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if ((panel.current?.scrollTop ?? 0) > 0) return
    start.current = e.touches[0]!.clientY
  }
  const onTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (start.current === null) return
    setDrag(Math.max(0, e.touches[0]!.clientY - start.current))
  }
  const onTouchEnd = () => {
    if (start.current === null) return
    start.current = null
    if (drag > 80) onClose()
    else setDrag(0)
  }
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button
        aria-label="Đóng"
        className={cx('absolute inset-0 bg-black/50', leaving ? 'sheet-fade-out' : 'sheet-fade-in')}
        onClick={onClose}
      />
      <div
        ref={panel}
        className={cx(
          'pb-safe relative mx-auto max-h-[85%] w-full max-w-xl overflow-y-auto rounded-t-card border-t border-line bg-layer shadow-card',
          leaving ? 'sheet-out' : 'sheet-in',
        )}
        style={drag ? { transform: `translateY(${drag}px)` } : undefined}
        data-testid="sheet"
      >
        <div
          className="sticky top-0 z-10 bg-layer"
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onTouchCancel={onTouchEnd}
        >
          <div className="flex justify-center pt-2" aria-hidden>
            <span className="h-1 w-10 rounded-full bg-line-strong" />
          </div>
          <div className="flex items-center gap-2 pb-1 pl-4 pr-1">
            <h2 className="flex-1 text-body-lg font-semibold">{title}</h2>
            <IconButton label="Đóng" icon={<X className="size-5" />} onClick={onClose} />
          </div>
        </div>
        <div className={footer ? 'px-4' : 'px-4 pb-4'}>{children}</div>
        {footer && (
          <div className="sticky bottom-0 z-10 mt-3 space-y-2 border-t border-line bg-layer px-4 pt-3 pb-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Hộp xác nhận (cùng tên và API với ConfirmDialog máy tính): Sheet có lời giải thích, nút "quay lại" bên trái
 * (focus mặc định, nút an toàn) và nút xác nhận bên phải; danger cho thao tác xóa (PLAN 2.5).
 */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel = 'Quay lại',
  danger,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  body: ReactNode
  confirmLabel: string
  cancelLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Sheet open={open} onClose={onCancel} title={title}>
      <div className="space-y-4" data-testid="confirm-dialog">
        <div className="text-body text-muted">{body}</div>
        {/* Nhãn dài (cỡ chữ lớn, khổ 320) thì hai nút xuống hai hàng, không bóp chữ */}
        <div className="flex flex-wrap gap-2 [&>*]:min-w-[8rem] [&>*]:flex-1">
          <Button autoFocus onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} data-testid="confirm-dialog-ok">
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Sheet>
  )
}

// Hàng cuộn ngang chạm mép màn (chip, thẻ nhỏ): không xuống hai hàng, lề 16px như trang
export function HScroll({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <div
      className={cn('no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1', className)}
      role={label ? 'group' : undefined}
      aria-label={label}
    >
      {children}
    </div>
  )
}

// Mục lục nhảy phần (PLAN 2.7): hàng chip cuộn ngang, chạm một chip thì cuộn <main> tới khối có id đó.
// Khối đích nên có scroll-margin đủ cho phần dính ở đầu trang (Panel có id tự thêm).
export function JumpNav({
  items,
  label = 'Nhảy tới phần',
}: {
  items: readonly { id: string; label: string }[]
  label?: string
}) {
  const fade = useEdgeFade(null)
  return (
    <nav
      ref={fade.ref}
      style={fade.style}
      aria-label={label}
      className="no-scrollbar -mx-4 overflow-x-auto px-4"
      data-testid="jump-nav"
    >
      <div className="flex min-w-max gap-1.5 py-1">
        {items.map((it) => (
          <button
            key={it.id}
            type="button"
            onClick={() =>
              document.getElementById(it.id)?.scrollIntoView({ block: 'start', behavior: scrollBehavior() })
            }
            className="min-h-11 shrink-0 whitespace-nowrap rounded-full border border-line px-3.5 text-body text-muted active:bg-surface-2 active:text-text"
          >
            {it.label}
          </button>
        ))}
      </div>
    </nav>
  )
}

// Hàng cuộn ngang còn mục khuất thì mép mờ dần (như TabList máy tính); mục đang chọn luôn vào tầm nhìn
const EDGE_FADE = 24
function useEdgeFade(value: unknown, endOnly = false) {
  const ref = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ l: false, r: false })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const upd = () => {
      const l = el.scrollLeft > 1
      const r = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
      setEdge((p) => (p.l === l && p.r === r ? p : { l, r }))
    }
    upd()
    el.addEventListener('scroll', upd, { passive: true })
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(upd)
    ro?.observe(el)
    for (const c of Array.from(el.children)) ro?.observe(c)
    return () => {
      el.removeEventListener('scroll', upd)
      ro?.disconnect()
    }
  }, [])
  useEffect(() => {
    const el = ref.current
    const on = el?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!el || !on || el.scrollWidth <= el.clientWidth) return
    const left = on.offsetLeft - el.offsetLeft
    if (left < el.scrollLeft + EDGE_FADE) el.scrollLeft = Math.max(0, left - EDGE_FADE)
    else if (left + on.offsetWidth > el.scrollLeft + el.clientWidth - EDGE_FADE)
      el.scrollLeft = left + on.offsetWidth - el.clientWidth + EDGE_FADE
  }, [value])
  const l = edge.l && !endOnly
  const mask =
    l || edge.r
      ? `linear-gradient(to right, ${l ? `transparent, black ${EDGE_FADE}px` : 'black'}, ${edge.r ? `black calc(100% - ${EDGE_FADE}px), transparent` : 'black'})`
      : undefined
  return { ref, style: mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined }
}

/**
 * Vùng cuộn ngang của nội dung (khối code, bảng): còn phần khuất thì mép mờ dần báo còn nội dung
 * (iOS ẩn thanh cuộn, PLAN UX 5.4). Tự đo lại khi đổi cỡ.
 */
export function EdgeScroll({
  children,
  className,
  endOnly,
}: {
  children: ReactNode
  className?: string
  /** Chỉ mờ mép phải (khối code có cột số dòng dính bên trái). */
  endOnly?: boolean
}) {
  const fade = useEdgeFade(null, endOnly)
  return (
    <div ref={fade.ref} style={fade.style} className={cn('overflow-x-auto', className)} data-testid="edge-scroll">
      {children}
    </div>
  )
}

// Tab trang con: gạch chân kiểu Fluent, một hàng, chật thì cuộn ngang (mép mờ báo còn tab khuất); vùng chạm 44px
export function SubTabs<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { value: T; label: string; count?: number }[]
  onChange: (v: T) => void
  label?: string
}) {
  const fade = useEdgeFade(value)
  return (
    <div
      ref={fade.ref}
      style={fade.style}
      className="no-scrollbar -mx-4 overflow-x-auto border-b border-line px-4"
      role="tablist"
      aria-label={label}
    >
      <div className="flex min-w-max gap-1">
        {options.map((o) => {
          const active = o.value === value
          return (
            <button
              key={o.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(o.value)}
              className={cx(
                // Dưới 360px đệm hẹp hơn để bốn tab (bài tập Khóa Java) vừa một hàng với chữ thân 15px
                'relative inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap px-2 text-body transition-colors min-[360px]:px-3',
                active ? 'font-semibold text-text' : 'text-muted active:text-text',
              )}
            >
              {o.label}
              {o.count !== undefined && <span className="tabular-nums font-normal text-muted">{o.count}</span>}
              {active && (
                <span
                  className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-accent min-[360px]:inset-x-3"
                  aria-hidden
                />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// Trang con có đường dẫn riêng, cùng dáng gạch chân với SubTabs (PLAN UX 4.3: tab trang con không trông như chip lọc).
// Đổi trang con thay mục lịch sử để nút quay lại ra khỏi nhóm trang.
export function SubTabLinks({
  label,
  items,
  testId,
}: {
  label: string
  items: { to: string; label: string; end?: boolean }[]
  testId?: string
}) {
  // Còn tab khuất bên phải (Huấn luyện AI 320: "Lịch nhắc") thì mép mờ dần như SubTabs
  const { pathname } = useLocation()
  const fade = useEdgeFade(pathname)
  return (
    <nav aria-label={label} data-testid={testId} className="-mx-4 mb-3 border-b border-line">
      <div ref={fade.ref} style={fade.style} className="no-scrollbar flex overflow-x-auto px-4">
        <div className="flex min-w-max gap-1">
          {items.map((it) => (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.end}
              replace
              className={({ isActive }) =>
                cx(
                  'relative inline-flex min-h-11 shrink-0 items-center whitespace-nowrap px-1.5 text-body transition-colors min-[360px]:px-3',
                  isActive ? 'font-semibold text-text' : 'text-muted active:text-text',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {it.label}
                  {isActive && (
                    <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-accent" aria-hidden />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </div>
    </nav>
  )
}

// Trang con cùng một tab (PLAN UX 3.6, ví dụ Tiến độ ISTQB: Lịch sử · Phân tích · Báo cáo): hàng liên kết dạng
// phân đoạn, mỗi trang con có đường dẫn riêng; đổi trang con thay mục lịch sử để nút quay lại ra khỏi tab.
export function LinkTabs({
  label,
  items,
  testId,
}: {
  label: string
  items: { to: string; label: string; end?: boolean }[]
  testId?: string
}) {
  return (
    <nav
      aria-label={label}
      data-testid={testId}
      className="mb-3 flex rounded-control border border-line bg-surface-2 p-0.5"
    >
      {items.map((it) => (
        <NavLink
          key={it.to}
          to={it.to}
          end={it.end}
          replace
          className={({ isActive }) =>
            cx(
              'flex min-h-11 min-w-0 flex-1 items-center justify-center truncate rounded-control px-1 text-body transition-colors',
              isActive ? 'bg-surface font-semibold text-accent shadow-card ring-1 ring-line-control' : 'text-muted',
            )
          }
        >
          {it.label}
        </NavLink>
      ))}
    </nav>
  )
}

// Thanh hành động điện thoại (PLAN 1.7): nền phẳng, viền trên, gắn vào khung app ngay trên thanh tab
// (ở chế độ tập trung thì sát đáy). Nút chính đặt bên phải, cỡ lg (48px). Không tự dựng thanh đáy trong màn.
export function ActionBar({ children, className }: { children: ReactNode; className?: string }) {
  const slot = useActionSlot((s) => s.el)
  useEffect(() => {
    useActionSlot.setState((s) => ({ count: s.count + 1 }))
    return () => useActionSlot.setState((s) => ({ count: Math.max(0, s.count - 1) }))
  }, [])
  const bar = (
    <div
      className={cn(
        // Nút chính trong thanh cao ít nhất 48px (PLAN 4.6)
        'flex items-center gap-2 border-t border-line bg-layer px-4 py-2 [&_button[data-variant=primary]]:min-h-12',
        className,
      )}
      data-testid="action-bar"
    >
      {children}
    </div>
  )
  // Ngoài khung app (chưa có chỗ gắn) thì nằm cuối nội dung
  return slot ? createPortal(bar, slot) : <div className="-mx-4 mt-4">{bar}</div>
}
