// Thành phần thiết kế nền tảng: module ghép từ đây để app nhất quán và đổi theme/accent áp dụng khắp nơi
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, ArrowLeft, CalendarDays, Loader2, SearchX, Settings2, X } from 'lucide-react'
import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type RefObject,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { useNavigate } from 'react-router-dom'
import type { Cefr } from '@shared/content'
import { useL } from '../../i18n'
import type { ApiError } from '../../lib/api'
import { dmyToIso, isoToDmy, parseHm } from '../../lib/dateText'

import { SegmentedControl } from './blocks'
import { cm, cx } from './classMerge'

export { cm, cx }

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

/**
 * Nút mở của một thẻ hay hàng bấm được (PLAN UX 6.2): lớp ::after phủ cả khung cha gần nhất có `relative`, nên bấm
 * chỗ nào trên thẻ cũng mở, Tab chỉ dừng một lần, trình đọc màn hình đọc đúng tên. Nút phụ trong thẻ (xóa, yêu thích,
 * đổi tên) đặt `relative z-10` để nằm trên lớp phủ, cạnh nút mở chứ không lồng trong nó như thẻ `role="button"`.
 */
export function StretchedButton({ className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cm(
        'min-w-0 text-left outline-none after:absolute after:inset-0 after:z-1 after:rounded-card focus-visible:after:outline-2 focus-visible:after:outline-offset-1 focus-visible:after:outline-text',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

const CARD_PADDING = { none: 'p-0', sm: 'p-4', md: 'p-5', lg: 'p-6' }
const CARD_TONES = {
  accent: 'border-accent/30 bg-accent/5',
  success: 'border-success/30 bg-success/5',
  warning: 'border-warning/30 bg-warning/5',
  danger: 'border-danger/30 bg-danger/5',
  info: 'border-info/30 bg-info/5',
}
export type CardPadding = keyof typeof CARD_PADDING
export type CardTone = keyof typeof CARD_TONES

// Thẻ nền cơ bản. Đệm và sắc thái chỉ qua prop (padding, tone); className gộp bằng cm nên class đứng sau thắng.
// Thẻ bấm được chỉ đổi nền và viền khi rê chuột, không nhô lên (PLAN 4.4).
export function Card({
  className,
  children,
  interactive,
  onClick,
  padding = 'md',
  tone,
  as: Tag = 'div',
  ...rest
}: {
  className?: string
  children: ReactNode
  interactive?: boolean
  onClick?: () => void
  padding?: CardPadding
  tone?: CardTone
  /** Thẻ là một vùng có tên (vd. "Câu 3" của màn làm bài): `as="section"` kèm `aria-label`. */
  as?: 'div' | 'section'
  'aria-label'?: string
} & Record<`data-${string}`, string>) {
  const hover = interactive || onClick
  return (
    <Tag
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onClick()) : undefined}
      className={cm(
        'rounded-card border border-line bg-surface shadow-card',
        CARD_PADDING[padding],
        tone && CARD_TONES[tone],
        hover && 'cursor-pointer transition-colors hover:border-line-strong',
        hover && !tone && 'hover:bg-surface-2',
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  )
}

// Liên kết quay lại trang cha: mũi tên thẳng mép tiêu đề, nhãn là tên trang cha (PLAN 4.5)
export function BackLink({
  to,
  label,
  className,
  onClick,
}: {
  to?: string | number
  label: ReactNode
  className?: string
  onClick?: () => void
}) {
  const navigate = useNavigate()
  return (
    <button
      type="button"
      onClick={() => (onClick ? onClick() : typeof to === 'string' ? navigate(to) : navigate(to ?? -1))}
      className={cx(
        '-ml-1.5 inline-flex h-8 max-w-full items-center gap-1.5 rounded-control px-1.5 text-body text-muted transition-colors hover:bg-surface-2 hover:text-text',
        className,
      )}
      data-testid="back-link"
    >
      <ArrowLeft className="size-4 shrink-0" />
      <span className="truncate">{label}</span>
    </button>
  )
}

// Đầu trang chung (PLAN 4.3): quay lại → dòng meta → tiêu đề, một dòng mô tả → hành động bên phải.
// size "page" (title) cho trang chính, "detail" (subtitle) cho trang chi tiết và trang làm bài. Khối nút không co,
// căn trên, chỉ xếp xuống dưới tiêu đề khi vùng nội dung hẹp hơn 720px.
export function PageHeader({
  title,
  subtitle,
  icon,
  actions,
  back,
  meta,
  size = 'page',
  className,
  titleTestId,
  titleAttr,
}: {
  title: ReactNode
  subtitle?: ReactNode
  icon?: ReactNode
  actions?: ReactNode
  back?: { to?: string | number; label: ReactNode; onClick?: () => void }
  meta?: ReactNode
  size?: 'page' | 'detail'
  className?: string
  titleTestId?: string
  titleAttr?: string
}) {
  return (
    <header className={cm('@container mb-6', className)}>
      {back && <BackLink to={back.to} label={back.label} onClick={back.onClick} className="mb-2" />}
      {/* Tiêu đề giữ ít nhất 23rem (đủ "Chứng chỉ Java (OCP)" kèm biểu tượng một dòng): khối nút vừa chỗ còn lại thì nằm
          cùng hàng bên phải (Từ vựng 1024), dài hơn thì xuống hàng dưới tiêu đề, không bóp tiêu đề */}
      <div className="flex flex-col gap-3 @min-[720px]:flex-row @min-[720px]:flex-wrap @min-[720px]:items-start @min-[720px]:justify-between @min-[720px]:gap-4">
        <div className="flex min-w-0 flex-1 items-start gap-4 @min-[720px]:basis-[23rem]">
          {icon && (
            <div className="flex size-12 shrink-0 items-center justify-center rounded-card bg-accent/15 text-accent [&>svg]:size-6">
              {icon}
            </div>
          )}
          <div className="min-w-0 flex-1">
            {meta && <div className="mb-1 flex flex-wrap items-center gap-2 text-caption text-muted">{meta}</div>}
            <h1
              className={cx('font-display text-balance', size === 'page' ? 'text-title' : 'text-subtitle')}
              data-testid={titleTestId}
              title={titleAttr}
            >
              {title}
            </h1>
            {subtitle && <p className="mt-1 text-body text-muted">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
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
        <h2 className="text-body-lg font-semibold">{title}</h2>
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
        // Chỉ chạy hiệu ứng khi giá trị đổi, không chạy lại từ 0 mỗi lần mở trang (d-cross-19)
        initial={false}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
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
          initial={false}
          animate={{ strokeDashoffset: c * (1 - pct) }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-body font-bold">{children}</div>
    </div>
  )
}

// Ô thống kê: các ô cùng hàng cao bằng nhau (h-full), nhãn một dòng nên số luôn cùng đường cơ sở
export function StatTile({
  label,
  value,
  sub,
  icon,
  className,
  ...rest
}: {
  label: ReactNode
  value: ReactNode
  sub?: ReactNode
  icon?: ReactNode
  className?: string
} & Record<`data-${string}`, string>) {
  return (
    <div
      className={cx('flex h-full min-w-0 flex-col rounded-card border border-line bg-surface p-4', className)}
      data-testid="stat-tile"
      {...rest}
    >
      <div
        className="flex min-w-0 items-center gap-2 text-caption font-semibold text-muted [&>svg]:size-4 [&>svg]:shrink-0"
        title={typeof label === 'string' ? label : undefined}
      >
        {icon}
        <span className="min-w-0 truncate">{label}</span>
      </div>
      <div className="mt-2 font-display text-subtitle font-semibold tabular-nums">{value}</div>
      {sub && <div className="mt-0.5 text-caption text-muted">{sub}</div>}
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
      <div className="font-display text-body-lg font-semibold">{title}</div>
      {body && <p className="mt-1 max-w-md text-body text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

/** Lỗi API là "không tìm thấy" (bài đã xóa, liên kết cũ): không hiện "Thử lại" vì thử lại không giúp gì. */
export const isNotFound = (err: unknown): boolean =>
  !!err && typeof err === 'object' && 'code' in err && (err as { code?: unknown }).code === 'not_found'

// Bài không tồn tại (PLAN UX 3.7, d-en-home-22): "Không tìm thấy bài" và nút "Về danh sách", không có "Thử lại"
export function NotFoundState({
  to,
  title,
  body,
  backLabel,
}: {
  /** Trang danh sách để quay về */
  to: string
  title?: ReactNode
  body?: ReactNode
  backLabel?: ReactNode
}) {
  const L = useL()
  const navigate = useNavigate()
  return (
    <div data-testid="not-found-state">
      <EmptyState
        icon={<SearchX />}
        title={title ?? L('Not found', 'Không tìm thấy bài')}
        body={
          body ?? L('It may have been removed or the link is out of date.', 'Có thể bài đã bị xóa hoặc liên kết đã cũ.')
        }
        action={
          <Button variant="primary" icon={<ArrowLeft className="size-4" />} onClick={() => navigate(to)}>
            {backLabel ?? L('Back to the list', 'Về danh sách')}
          </Button>
        }
      />
    </div>
  )
}

// Hiện lỗi API; lỗi cấu hình AI có lối tắt tới AI Settings
export function ErrorState({
  error,
  onRetry,
  compact,
  backTo,
}: {
  error: ApiError | Error | string
  onRetry?: () => void
  compact?: boolean
  /** Trang danh sách: lỗi "không tìm thấy" thì hiện NotFoundState với nút Về danh sách thay cho Thử lại */
  backTo?: string
}) {
  const L = useL()
  const navigate = useNavigate()
  // Trang chi tiết mở theo mã trong đường dẫn: mã sai dạng (invalid_input, vd. "Invalid UUID") cũng là bài không tồn tại –
  // không lộ tên khóa nội bộ, không "Thử lại" (duyệt GĐ3, istqb/result/notfound)
  const badId = !!backTo && typeof error === 'object' && 'code' in error && (error as ApiError).code === 'invalid_input'
  if (backTo && (isNotFound(error) || badId)) return <NotFoundState to={backTo} />
  // Thử lại không giúp gì với bài không tồn tại
  const retry = isNotFound(error) ? undefined : onRetry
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
        {(needsAi || needsAccount || retry) && (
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
            {retry && (
              <Button size="sm" variant="ghost" onClick={retry}>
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
// Ô giữa câu: cao 32px (cỡ nhỏ nhất của control máy tính), rộng theo chữ đã gõ trong khoảng 10–24 ký tự
const FIELD_INLINE = 'h-8 w-auto min-w-[10ch] max-w-[24ch] align-baseline [field-sizing:content]'
// Field rộng toàn dòng trừ khi caller tự đặt độ rộng (w-28, w-auto…)
const fieldWidth = (className?: string) => (className && /(^|\s)w-/.test(className) ? '' : 'w-full')

// Ô nhập một dòng. `inline`: ô nằm giữa câu (điền chỗ trống IELTS, PLAN 5.6): cao 32px, rộng theo nội dung
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { inline?: boolean }>(
  function Input({ className, inline, ...rest }, ref) {
    return (
      <input
        ref={ref}
        className={cx(FIELD, inline ? FIELD_INLINE : cx(fieldWidth(className), 'h-10'), className)}
        {...rest}
      />
    )
  },
)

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
export function Select({
  className,
  children,
  inline,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { inline?: boolean }) {
  return (
    <select
      className={cx(
        FIELD,
        inline ? 'lq-select h-8 w-auto pr-8 align-baseline' : cx(fieldWidth(className), 'lq-select h-10 pr-8'),
        className,
      )}
      {...rest}
    >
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

// Thanh tab cũ: nay là SegmentedControl (2–4 lựa chọn loại trừ). Trang con dùng TabList, bộ lọc dùng FilterChips.
export const Tabs = SegmentedControl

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

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]'

// Giữ focus trong hộp thoại: Tab/Shift+Tab xoay vòng, phần app phía sau `inert`, đóng thì trả focus về chỗ cũ
function useFocusTrap(open: boolean, box: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    // Phần app phía sau: mọi anh em của lớp phủ và của từng tổ tiên tới <body> thành inert
    const blocked: HTMLElement[] = []
    let node = box.current?.closest<HTMLElement>('[data-modal-layer]') ?? null
    while (node && node !== document.body && node.parentElement) {
      for (const el of Array.from(node.parentElement.children) as HTMLElement[])
        if (el !== node && !el.inert && el.tagName !== 'SCRIPT') {
          el.inert = true
          blocked.push(el)
        }
      node = node.parentElement
    }
    const t = window.setTimeout(() => {
      const el = box.current
      if (!el || el.contains(document.activeElement)) return
      const auto = el.querySelector<HTMLElement>('[autofocus], [data-autofocus]')
      const first = el.querySelector<HTMLElement>(
        '[data-modal-body] ' + FOCUSABLE.split(', ').join(', [data-modal-body] '),
      )
      ;(auto ?? first ?? el).focus()
    }, 0)
    const onKey = (e: KeyboardEvent) => {
      const el = box.current
      if (e.key !== 'Tab' || !el) return
      const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => n.offsetParent !== null)
      if (!items.length) {
        e.preventDefault()
        el.focus()
        return
      }
      const first = items[0]!
      const last = items[items.length - 1]!
      const active = document.activeElement
      if (e.shiftKey && (active === first || !el.contains(active))) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (active === last || !el.contains(active))) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      window.clearTimeout(t)
      document.removeEventListener('keydown', onKey, true)
      for (const el of blocked) el.inert = false
      if (opener && document.contains(opener)) opener.focus()
    }
  }, [open, box])
}

// Hộp thoại modal: đầu (tiêu đề, nút Đóng) và hàng nút dính, thân cuộn riêng; giữ focus bên trong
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
  const box = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useFocusTrap(open, box)
  return (
    <AnimatePresence>
      {open && (
        // m-0: Modal hay nằm trong khối space-y-* (margin của space-y làm lớp phủ fixed hụt 24px ở đáy)
        <motion.div
          className="fixed inset-0 z-50 m-0 flex items-center justify-center bg-black/60 p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
          data-modal-layer=""
        >
          <motion.div
            ref={box}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className={cx(
              'flex max-h-[85vh] w-full flex-col overflow-hidden rounded-card border border-line bg-surface shadow-flyout outline-none',
              wide ? 'max-w-3xl' : 'max-w-lg',
            )}
            initial={{ y: 16, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 16, scale: 0.98 }}
          >
            <div className="flex shrink-0 items-start justify-between gap-4 px-6 pt-6 pb-4">
              <h2 id={titleId} className="font-display text-subtitle font-semibold">
                {title}
              </h2>
              <IconButton label={L('Close', 'Đóng')} onClick={onClose}>
                <X className="size-5" />
              </IconButton>
            </div>
            {/* Có chân hộp thoại thì đệm đáy nhỏ hơn: chân đã có viền và đệm riêng, thân đỡ phải cuộn */}
            <div className={cx('min-h-0 flex-1 overflow-y-auto px-6', footer ? 'pb-4' : 'pb-6')} data-modal-body="">
              {children}
            </div>
            {footer && (
              <div className="flex shrink-0 justify-end gap-2 border-t border-line bg-layer px-6 py-4">{footer}</div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Hộp xác nhận cho thao tác phá hủy hoặc không hoàn tác. Nút hủy mặc định "Quay lại" (không trùng chữ với
// thao tác "Hủy bài"); focus đầu vào nút an toàn.
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel,
  danger,
  loading,
  confirmTestId,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: ReactNode
  body: ReactNode
  confirmLabel: string
  cancelLabel?: string
  danger?: boolean
  /** Nút xác nhận đang chạy */
  loading?: boolean
  confirmTestId?: string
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
          <Button variant="ghost" onClick={onCancel} data-autofocus="">
            {cancelLabel ?? L('Go back', 'Quay lại')}
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            loading={loading}
            onClick={onConfirm}
            data-testid={confirmTestId}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-body text-muted">{body}</div>
    </Modal>
  )
}

// Khối dùng chung: ba kiểu chọn, hàng lọc, Panel, Meter, ScoreRing, Callout, ChoiceCard
export {
  Callout,
  ChoiceCard,
  FilterBar,
  FilterChips,
  Meter,
  Panel,
  ScoreRing,
  SegmentedControl,
  TabList,
  softTone,
  toneBg,
  toneForPct,
  toneStroke,
  toneText,
  type ChoiceItem,
  type Tone,
} from './blocks'
// Biểu đồ SVG: trục, nhãn, màu dữ liệu (ChartAxis)
export { ChartText, ChartXLabels, ChartYAxis, chartColor, useElementWidth, type ChartTone } from './chart'
export { NetLabel, OfflineNote, useNet } from './net'
// Mẫu trang Cài đặt: thẻ nhóm và hàng cài đặt
export { SettingRow, SettingsCard } from './settings'
