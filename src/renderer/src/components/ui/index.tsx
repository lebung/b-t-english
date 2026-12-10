// Thành phần thiết kế nền tảng: module ghép từ đây để app nhất quán và đổi theme/accent áp dụng khắp nơi
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, CalendarDays, Loader2, Settings2, X } from 'lucide-react'
import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { useNavigate } from 'react-router-dom'
import type { Cefr } from '@shared/content'
import { useL } from '../../i18n'
import type { ApiError } from '../../lib/api'
import { dmyToIso, isoToDmy, parseHm } from '../../lib/dateText'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success'
// Disabled look per variant (PLAN 4.5): only filled buttons keep a neutral fill; ghost and secondary go flat so a
// locked secondary never reads as a primary.
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink font-semibold hover:opacity-90 active:opacity-80 disabled:bg-surface-3',
  secondary:
    'bg-surface-2 text-text border border-line hover:border-line-strong hover:bg-surface-3 disabled:bg-transparent disabled:border-line',
  ghost: 'text-muted hover:text-text hover:bg-surface-2 disabled:bg-transparent',
  danger:
    'bg-danger/15 text-danger border border-danger/30 hover:bg-danger/25 disabled:bg-surface-3 disabled:border-transparent',
  success:
    'bg-success/15 text-success border border-success/30 hover:bg-success/25 disabled:bg-surface-3 disabled:border-transparent',
}
const SIZES = { sm: 'h-8 px-3 text-body gap-1.5', md: 'h-10 px-4 text-body gap-2', lg: 'h-12 px-6 text-body-lg gap-2' }

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: keyof typeof SIZES
  loading?: boolean
  icon?: ReactNode
}

// Nút bấm có biến thể và trạng thái đang tải
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, icon, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cx(
        // shrink-0 + nowrap: a button in a flex row keeps its label on one line ("Tra từ", "Hỏi AI")
        'inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-control transition-colors duration-100 select-none disabled:pointer-events-none disabled:text-disabled',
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
})

// Nút chỉ có icon
export function IconButton({
  label,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-control text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

// Thẻ nền cơ bản
export function Card({
  className,
  children,
  interactive,
  onClick,
  ...rest
}: { className?: string; children: ReactNode; interactive?: boolean; onClick?: () => void } & Record<
  `data-${string}`,
  string
>) {
  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onClick()) : undefined}
      className={cx(
        'rounded-card border border-line bg-surface p-5 shadow-card',
        (interactive || onClick) && 'cursor-pointer transition hover:-translate-y-0.5 hover:border-line-strong',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  )
}

// Tiêu đề trang kèm hành động
export function PageHeader({
  title,
  subtitle,
  icon,
  actions,
}: {
  title: ReactNode
  subtitle?: ReactNode
  icon?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-center gap-4">
        {icon && (
          <div className="flex size-12 items-center justify-center rounded-card bg-accent/15 text-accent [&>svg]:size-6">
            {icon}
          </div>
        )}
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 text-body text-muted">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

// Khối có tiêu đề trong trang
export function Section({
  title,
  actions,
  children,
  className,
}: {
  title: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cx('mb-8', className)}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-body font-semibold text-muted">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  )
}

const BADGE_TONES = {
  neutral: 'bg-surface-3 text-muted',
  accent: 'bg-accent/15 text-accent',
  success: 'bg-success/15 text-success',
  warning: 'bg-warning/15 text-warning',
  danger: 'bg-danger/15 text-danger',
  info: 'bg-info/15 text-info',
}
// Huy hiệu nhỏ có sắc thái
export function Badge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: keyof typeof BADGE_TONES
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-control px-2 py-0.5 text-caption font-medium',
        BADGE_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

// Huy hiệu cấp CEFR
export function CefrBadge({ level, className }: { level: Cefr; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-control px-1.5 py-px text-caption font-semibold tabular-nums',
        `cefr-${level}`,
        className,
      )}
    >
      {level}
    </span>
  )
}

// Thanh tiến độ
export function ProgressBar({
  value,
  max = 1,
  className,
  tone = 'accent',
}: {
  value: number
  max?: number
  className?: string
  tone?: 'accent' | 'success' | 'warning'
}) {
  const pct = Math.max(0, Math.min(100, (value / (max || 1)) * 100))
  return (
    <div
      className={cx('h-2 overflow-hidden rounded-full bg-surface-3', className)}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <motion.div
        className={cx(
          'h-full rounded-full',
          tone === 'accent' ? 'bg-accent' : tone === 'success' ? 'bg-success' : 'bg-warning',
        )}
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
      />
    </div>
  )
}

// Vòng tiến độ
export function ProgressRing({
  value,
  size = 64,
  stroke = 6,
  children,
}: {
  value: number
  size?: number
  stroke?: number
  children?: ReactNode
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = Math.max(0, Math.min(1, value))
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} className="fill-none stroke-surface-3" />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          strokeLinecap="round"
          className="fill-none"
          style={{ stroke: 'var(--accent)' }}
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - pct) }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-body font-bold">{children}</div>
    </div>
  )
}

// Ô thống kê
export function StatTile({
  label,
  value,
  sub,
  icon,
}: {
  label: ReactNode
  value: ReactNode
  sub?: ReactNode
  icon?: ReactNode
}) {
  return (
    <div className="rounded-card border border-line bg-surface p-4" data-testid="stat-tile">
      <div className="flex items-center gap-2 text-caption font-semibold text-muted [&>svg]:size-4 [&>svg]:shrink-0">
        {icon}
        <span className="min-w-0">{label}</span>
      </div>
      <div className="mt-2 font-display text-2xl font-semibold">{value}</div>
      {sub && <div className="mt-0.5 text-caption text-faint">{sub}</div>}
    </div>
  )
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx('size-5 animate-spin text-accent', className)} />
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-pulse rounded-card bg-surface-2', className)} />
}

// Khối đang tải
export function LoadingBlock({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-16" />
      ))}
    </div>
  )
}

// Trạng thái rỗng
export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: ReactNode
  title: ReactNode
  body?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-card border border-dashed border-line px-6 py-12 text-center">
      {icon && <div className="mb-3 text-faint [&>svg]:size-10">{icon}</div>}
      <div className="font-display text-lg font-semibold">{title}</div>
      {body && <p className="mt-1 max-w-md text-body text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

// Hiện lỗi API; lỗi cấu hình AI có lối tắt tới AI Settings
export function ErrorState({
  error,
  onRetry,
  compact,
}: {
  error: ApiError | Error | string
  onRetry?: () => void
  compact?: boolean
}) {
  const L = useL()
  const navigate = useNavigate()
  const message = typeof error === 'string' ? error : error.message
  if (typeof error === 'object' && 'code' in error && (error as ApiError).code === 'db_closed')
    return (
      <div role="status" className="flex items-center gap-3 rounded-card border border-line bg-surface-2 p-4 text-body">
        <Spinner />
        {L('Restarting B&T English…', 'Đang khởi động lại B&T English…')}
      </div>
    )
  const needsAi = typeof error === 'object' && 'needsAiSettings' in error && (error as ApiError).needsAiSettings
  const needsAccount = typeof error === 'object' && 'hint' in error && (error as ApiError).hint === 'account-settings'
  return (
    <div
      role="alert"
      className={cx(
        'flex items-start gap-3 rounded-card border border-danger/30 bg-danger/10 text-body',
        compact ? 'p-3' : 'p-4',
      )}
    >
      <AlertTriangle className="mt-0.5 size-5 shrink-0 text-danger" />
      <div className="flex-1">
        <p className="text-text">{message}</p>
        {(needsAi || needsAccount || onRetry) && (
          <div className="mt-2 flex gap-2">
            {needsAi && (
              <Button
                size="sm"
                variant="secondary"
                icon={<Settings2 className="size-4" />}
                onClick={() => navigate('/settings/ai')}
              >
                {L('Open AI Settings', 'Mở Cài đặt AI')}
              </Button>
            )}
            {needsAccount && (
              <Button
                size="sm"
                variant="secondary"
                icon={<Settings2 className="size-4" />}
                onClick={() => navigate('/settings/account')}
              >
                {L('Open account settings', 'Mở Cài đặt tài khoản')}
              </Button>
            )}
            {onRetry && (
              <Button size="sm" variant="ghost" onClick={onRetry}>
                {L('Try again', 'Thử lại')}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

const FIELD =
  'rounded-control border border-line border-b-line-control bg-surface-2 px-3 text-body text-text placeholder:text-faint focus:border-b-2 focus:border-b-accent focus:outline-none'
// Field rộng toàn dòng trừ khi caller tự đặt độ rộng (w-28, w-auto…)
const fieldWidth = (className?: string) => (className && /(^|\s)w-/.test(className) ? '' : 'w-full')

// Ô nhập một dòng
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...rest },
  ref,
) {
  return <input ref={ref} className={cx(FIELD, fieldWidth(className), 'h-10', className)} {...rest} />
})

// Ô giờ 24h (ô time gốc theo ngôn ngữ Windows, máy tiếng Anh hiện SA/CH). Giá trị vào/ra là HH:mm.
export function TimeInput({
  value,
  onChange,
  className,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: string
  onChange: (hhmm: string) => void
}) {
  const L = useL()
  const [text, setText] = useState(value)
  const [bad, setBad] = useState(false)
  useEffect(() => {
    setText(value)
    setBad(false)
  }, [value])
  // Gõ đủ giờ và hai số phút thì áp dụng ngay; còn lại đợi rời ô
  const type = (t: string) => {
    setText(t)
    const hm = parseHm(t)
    if (hm && /\d{2}$/.test(t.trim()) && /\D|^\d{3,4}$/.test(t.trim())) {
      setBad(false)
      if (hm !== value) onChange(hm)
    }
  }
  const commit = () => {
    const hm = parseHm(text)
    if (!hm) return setBad(true)
    setBad(false)
    setText(hm)
    if (hm !== value) onChange(hm)
  }
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="HH:mm"
      aria-invalid={bad || undefined}
      title={bad ? L('Enter a 24-hour time, e.g. 21:00', 'Nhập giờ dạng 24 giờ, ví dụ 21:00') : undefined}
      {...rest}
      value={text}
      onChange={(e) => type(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit()
      }}
      className={cx(FIELD, fieldWidth(className), 'h-10 tabular-nums', bad && 'border-danger', className)}
    />
  )
}

// Ô ngày luôn hiện ngày/tháng/năm (ô date gốc theo ngôn ngữ Windows, máy tiếng Anh hiện mm/dd/yyyy).
// Giá trị vào/ra vẫn là yyyy-mm-dd; nút lịch mở bộ chọn ngày gốc.
export function DateInput({
  value,
  onChange,
  className,
  min,
  max,
  disabled,
  id,
  'aria-label': ariaLabel,
}: {
  value: string
  onChange: (iso: string) => void
  className?: string
  min?: string
  max?: string
  disabled?: boolean
  id?: string
  'aria-label'?: string
}) {
  const L = useL()
  const [text, setText] = useState(() => isoToDmy(value))
  const [bad, setBad] = useState(false)
  const native = useRef<HTMLInputElement>(null)
  // Giá trị đổi từ ngoài (bỏ lọc, bộ chọn lịch) thì hiện lại
  useEffect(() => {
    setText(isoToDmy(value))
    setBad(false)
  }, [value])
  const inRange = (iso: string) => !iso || ((!min || iso >= min) && (!max || iso <= max))
  // Gõ xong ngày đủ 4 số năm thì áp dụng ngay; còn lại đợi rời ô
  const type = (t: string) => {
    setText(t)
    const iso = dmyToIso(t)
    if (iso !== null && (iso === '' || /\d{4}\s*$/.test(t)) && inRange(iso)) {
      setBad(false)
      if (iso !== value) onChange(iso)
    }
  }
  const commit = () => {
    const iso = dmyToIso(text)
    if (iso === null || !inRange(iso)) return setBad(true)
    setBad(false)
    setText(isoToDmy(iso))
    if (iso !== value) onChange(iso)
  }
  const pick = () => {
    try {
      native.current?.showPicker()
    } catch {
      native.current?.focus()
    }
  }
  return (
    <span className={cx('relative inline-block', fieldWidth(className), className)}>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={L('dd/mm/yyyy', 'ngày/tháng/năm')}
        aria-label={ariaLabel}
        aria-invalid={bad || undefined}
        title={bad ? L('Enter a date as dd/mm/yyyy', 'Nhập ngày dạng ngày/tháng/năm, ví dụ 04/12/2026') : undefined}
        disabled={disabled}
        value={text}
        onChange={(e) => type(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
        }}
        className={cx(FIELD, 'h-10 w-full pr-10 tabular-nums', bad && 'border-danger')}
      />
      <IconButton
        type="button"
        label={L('Pick a date', 'Chọn ngày trên lịch')}
        disabled={disabled}
        onClick={pick}
        className="absolute top-0.5 right-0.5"
      >
        <CalendarDays className="size-4" />
      </IconButton>
      <input
        ref={native}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="pointer-events-none absolute bottom-0 left-0 h-px w-full opacity-0"
      />
    </span>
  )
}

// Ô nhập nhiều dòng
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, ...rest },
  ref,
) {
  return (
    <textarea
      ref={ref}
      className={cx(FIELD, fieldWidth(className), 'min-h-28 py-2.5 leading-relaxed', className)}
      {...rest}
    />
  )
})

// Ô chọn
export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx(FIELD, fieldWidth(className), 'lq-select h-10', className)} {...rest}>
      {children}
    </select>
  )
}

// Nhãn kèm gợi ý cho một ô nhập
export function Field({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-body font-medium">{label}</span>
      {children}
      {hint && <span className="block text-caption text-faint">{hint}</span>}
    </label>
  )
}

// Công tắc bật/tắt
export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
}) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx(
        'relative h-6 w-11 shrink-0 rounded-full transition',
        // Viền bằng ring inset để rãnh vẫn đủ 44px (viền thật làm clientWidth còn 42px)
        checked ? 'bg-accent' : 'bg-transparent ring-1 ring-line-control ring-inset hover:bg-surface-2',
      )}
    >
      {/* Fluent: tắt là rãnh rỗng viền đậm, nút tròn màu chữ phụ; bật là nền nhấn, nút tròn màu chữ trên nền nhấn */}
      <span
        className={cx(
          'absolute top-1 size-4 rounded-full transition-all',
          checked ? 'left-6 bg-accent-ink' : 'left-1 bg-muted',
        )}
      />
    </button>
  )
}

// Thanh tab
export function Tabs<T extends string>({
  value,
  onChange,
  items,
  className,
}: {
  value: T
  onChange: (v: T) => void
  items: { value: T; label: ReactNode; count?: number }[]
  className?: string
}) {
  return (
    <div
      role="tablist"
      className={cx('inline-flex flex-wrap gap-1 rounded-control border border-line bg-surface p-1', className)}
      onKeyDown={(e) => {
        // Mũi tên, Home, End chuyển và chọn tab như thanh tab gốc
        const i = items.findIndex((it) => it.value === value)
        const to =
          e.key === 'ArrowRight' || e.key === 'ArrowDown'
            ? (i + 1) % items.length
            : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
              ? (i - 1 + items.length) % items.length
              : e.key === 'Home'
                ? 0
                : e.key === 'End'
                  ? items.length - 1
                  : -1
        const next = items[to]
        if (to < 0 || !next || to === i) return
        e.preventDefault()
        onChange(next.value)
        const tabs = e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')
        tabs[to]?.focus()
      }}
    >
      {items.map((it) => (
        <button
          key={it.value}
          role="tab"
          aria-selected={value === it.value}
          tabIndex={value === it.value ? 0 : -1}
          onClick={() => onChange(it.value)}
          className={cx(
            'relative rounded-control px-3 py-1.5 text-body font-medium transition-colors',
            value === it.value ? 'text-text' : 'text-muted hover:text-text',
          )}
        >
          {value === it.value && (
            <motion.span
              layoutId={`tab-${items.map((i) => i.value).join('')}`}
              className="absolute inset-0 rounded-control bg-surface-3"
            />
          )}
          <span className="relative flex items-center gap-1.5">
            {it.label}
            {it.count !== undefined && (
              <span className="rounded-full bg-surface-2 px-1.5 text-caption text-muted">{it.count}</span>
            )}
          </span>
        </button>
      ))}
    </div>
  )
}

// Hiển thị phím tắt
export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded-control border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-caption text-muted">
      {children}
    </kbd>
  )
}

// Overlay đang mở (dialog, bảng lệnh, thẻ thưởng) tạo thành stack: Esc chỉ đóng cái trên cùng
const overlayStack: number[] = []
let overlaySeq = 0

// Đăng ký overlay đang mở; Esc chỉ gọi onClose khi nó ở trên cùng
export function useEscapeLayer(open: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })
  // Đăng ký phím Esc cho modal khi mở
  useEffect(() => {
    if (!open) return
    const id = ++overlaySeq
    overlayStack.push(id)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || overlayStack[overlayStack.length - 1] !== id) return
      e.preventDefault()
      onCloseRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      const i = overlayStack.indexOf(id)
      if (i >= 0) overlayStack.splice(i, 1)
    }
  }, [open])
}

// Hiện n/max dưới ô giới hạn khi gần chạm giới hạn
export function CharCount({
  value,
  max,
  className,
  ...rest
}: { value: string; max: number; className?: string } & Record<`data-${string}`, string>) {
  if (value.length < max * 0.8) return null
  return (
    <span
      className={cx(
        'block text-right text-caption tabular-nums',
        value.length >= max ? 'text-warning' : 'text-faint',
        className,
      )}
      aria-live="polite"
      {...rest}
    >
      {value.length}/{max}
    </span>
  )
}

// Hộp thoại modal
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  const L = useL()
  useEscapeLayer(open, onClose)
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            className={cx(
              'max-h-[85vh] w-full overflow-y-auto rounded-card border border-line bg-surface p-6 shadow-card',
              wide ? 'max-w-3xl' : 'max-w-lg',
            )}
            initial={{ y: 16, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 16, scale: 0.98 }}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <h2 className="font-display text-subtitle font-semibold">{title}</h2>
              <IconButton label={L('Close', 'Đóng')} onClick={onClose}>
                <X className="size-5" />
              </IconButton>
            </div>
            {children}
            {footer && <div className="mt-6 flex justify-end gap-2">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Hộp xác nhận cho thao tác phá hủy hoặc không hoàn tác
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  danger,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: ReactNode
  body: ReactNode
  confirmLabel: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const L = useL()
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel}>
            {L('Cancel', 'Hủy')}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-body text-muted">{body}</div>
    </Modal>
  )
}

// Biểu đồ SVG: trục, nhãn, màu dữ liệu (ChartAxis)
export { ChartText, ChartXLabels, ChartYAxis, chartColor, useElementWidth, type ChartTone } from './chart'
