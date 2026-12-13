// Thành phần khối dùng chung (PLAN 1.5): ba kiểu chọn (TabList, SegmentedControl, FilterChips), FilterBar,
// và các khối đưa lên từ kit ISTQB (Panel, Meter, ScoreRing, Callout) và Onboarding (ChoiceCard).
import { Check, ChevronLeft, ChevronRight, SlidersHorizontal, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useL } from '../../i18n'
import { cx } from './classMerge'
import { scrollBehavior } from '../../lib/motion'

// Hàng cuộn ngang có dấu hiệu: khi còn mục bị khuất, mép đó mờ dần và có nút mũi tên để cuộn tới
// (chuột không cuộn ngang được). Mục đang chọn luôn được đưa vào tầm nhìn.
const FADE = 40
function useOverflowEdges(value: string) {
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
    if (left < el.scrollLeft + FADE) el.scrollLeft = Math.max(0, left - FADE)
    else if (left + on.offsetWidth > el.scrollLeft + el.clientWidth - FADE)
      el.scrollLeft = left + on.offsetWidth - el.clientWidth + FADE
  }, [value])
  const step = (dir: 1 | -1) => {
    const el = ref.current
    if (el) el.scrollBy({ left: dir * Math.max(120, el.clientWidth * 0.6), behavior: scrollBehavior() })
  }
  const mask =
    edge.l || edge.r
      ? `linear-gradient(to right, ${edge.l ? `transparent, black ${FADE}px` : 'black'}, ${edge.r ? `black calc(100% - ${FADE}px), transparent` : 'black'})`
      : undefined
  return { ref, edge, step, style: mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined }
}

function EdgeButtons({ edge, step }: { edge: { l: boolean; r: boolean }; step: (dir: 1 | -1) => void }) {
  const L = useL()
  const btn =
    'focus-ring absolute top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-control text-muted hover:bg-surface-2 hover:text-text'
  return (
    <>
      {edge.l && (
        <button
          type="button"
          tabIndex={-1}
          aria-label={L('Scroll left', 'Xem mục bên trái')}
          className={cx(btn, 'left-0')}
          onClick={() => step(-1)}
          data-ui="overflow-prev"
        >
          <ChevronLeft className="size-4" />
        </button>
      )}
      {edge.r && (
        <button
          type="button"
          tabIndex={-1}
          aria-label={L('Scroll right', 'Xem thêm mục bên phải')}
          className={cx(btn, 'right-0')}
          onClick={() => step(1)}
          data-ui="overflow-next"
        >
          <ChevronRight className="size-4" />
        </button>
      )}
    </>
  )
}

// ---------- Sắc thái ----------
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
export const toneBg = (t: Tone) => BG[t]
export const toneText = (t: Tone) => TEXT[t]
export const softTone = (t: Tone) => SOFT[t]
export const toneStroke = (t: Tone) => STROKE[t]
// Sắc thái theo phần trăm so với ngưỡng đạt: đạt xanh, sát ngưỡng (trong 15 điểm) vàng, thấp đỏ
export const toneForPct = (pct: number | null | undefined, threshold: number): Tone =>
  pct === null || pct === undefined
    ? 'neutral'
    : pct >= threshold
      ? 'success'
      : pct >= threshold - 15
        ? 'warning'
        : 'danger'

// ---------- Ba kiểu chọn ----------
export interface ChoiceItem<T extends string> {
  value: T
  label: ReactNode
  count?: number
  testId?: string
}
interface ChoiceProps<T extends string> {
  value: T
  onChange: (v: T) => void
  items: ChoiceItem<T>[]
  className?: string
  label?: string
}

// Mũi tên, Home, End chuyển và chọn mục như thanh tab gốc
function useTabKeys<T extends string>(value: T, items: ChoiceItem<T>[], onChange: (v: T) => void) {
  return (e: KeyboardEvent<HTMLDivElement>) => {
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
    tabs[to]?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
}

function Count({ n, on }: { n?: number; on: boolean }) {
  if (n === undefined) return null
  return (
    <span
      className={cx(
        'rounded-full px-1.5 text-caption tabular-nums',
        on ? 'bg-accent/15 text-accent' : 'bg-surface-2 text-muted',
      )}
    >
      {n}
    </span>
  )
}

// Trang con của một trang (gạch chân kiểu Fluent). Không bao giờ xuống hai hàng: chật thì cuộn ngang.
export function TabList<T extends string>({ value, onChange, items, className, label }: ChoiceProps<T>) {
  const onKey = useTabKeys(value, items, onChange)
  const ov = useOverflowEdges(value)
  return (
    <div className={cx('relative max-w-full border-b border-line', className)}>
      <div
        ref={ov.ref}
        role="tablist"
        aria-label={label}
        className="no-scrollbar flex max-w-full gap-1 overflow-x-auto"
        style={ov.style}
        onKeyDown={onKey}
        data-ui="tablist"
      >
        {items.map((it) => {
          const on = value === it.value
          return (
            <button
              key={it.value}
              type="button"
              role="tab"
              aria-selected={on}
              tabIndex={on ? 0 : -1}
              onClick={() => onChange(it.value)}
              data-testid={it.testId}
              className={cx(
                'focus-ring-inset relative flex h-10 shrink-0 items-center gap-1.5 rounded-t-control px-3 text-body whitespace-nowrap transition-colors',
                on
                  ? 'font-semibold text-text after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-full after:bg-accent'
                  : 'text-muted hover:bg-surface-2 hover:text-text',
              )}
            >
              {it.label}
              <Count n={it.count} on={on} />
            </button>
          )
        })}
      </div>
      <EdgeButtons edge={ov.edge} step={ov.step} />
    </div>
  )
}

// 2–4 lựa chọn loại trừ nhau (ngôn ngữ, ngày/tuần/tháng, lưới/danh sách)
export function SegmentedControl<T extends string>({ value, onChange, items, className, label }: ChoiceProps<T>) {
  const onKey = useTabKeys(value, items, onChange)
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cx(
        'no-scrollbar inline-flex max-w-full shrink-0 gap-1 overflow-x-auto rounded-control border border-line bg-surface p-1',
        className,
      )}
      onKeyDown={onKey}
      data-ui="segmented"
    >
      {items.map((it) => {
        const on = value === it.value
        return (
          <button
            key={it.value}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(it.value)}
            data-testid={it.testId}
            className={cx(
              'focus-ring-inset flex shrink-0 items-center gap-1.5 rounded-control px-3 py-1.5 text-body font-medium whitespace-nowrap transition-colors',
              on ? 'bg-surface-3 text-text' : 'text-muted hover:text-text',
            )}
          >
            {it.label}
            <Count n={it.count} on={false} />
          </button>
        )
      })}
    </div>
  )
}

// Chip lọc một lựa chọn (Tất cả, Chưa làm, Đã xong…); một hàng, chật thì cuộn ngang
export function FilterChips<T extends string>({ value, onChange, items, className, label }: ChoiceProps<T>) {
  const onKey = useTabKeys(value, items, onChange)
  const ov = useOverflowEdges(value)
  return (
    <div className={cx('relative max-w-full', className)}>
      <div
        ref={ov.ref}
        role="tablist"
        aria-label={label}
        className="no-scrollbar flex max-w-full gap-2 overflow-x-auto py-0.5"
        style={ov.style}
        onKeyDown={onKey}
        data-ui="filterchips"
      >
        {items.map((it) => {
          const on = value === it.value
          return (
            <button
              key={it.value}
              type="button"
              role="tab"
              aria-selected={on}
              tabIndex={on ? 0 : -1}
              onClick={() => onChange(it.value)}
              data-testid={it.testId}
              className={cx(
                'focus-ring-inset flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-body whitespace-nowrap transition-colors',
                on
                  ? 'border-accent/40 bg-accent/15 font-semibold text-accent'
                  : 'border-line bg-surface text-muted hover:bg-surface-2 hover:text-text',
              )}
            >
              {it.label}
              <Count n={it.count} on={on} />
            </button>
          )
        })}
      </div>
      <EdgeButtons edge={ov.edge} step={ov.step} />
    </div>
  )
}

// Hàng lọc của thư viện, thứ tự cố định: tìm → chip → tối đa 3 ô chọn → kiểu xem → số kết quả.
// Ô chọn thứ 4 trở đi gom vào nút "Bộ lọc".
export function FilterBar({
  search,
  chips,
  selects = [],
  view,
  count,
  className,
  testId,
  moreActive = 0,
}: {
  search?: ReactNode
  chips?: ReactNode
  selects?: ReactNode[]
  view?: ReactNode
  count?: ReactNode
  className?: string
  testId?: string
  /** Số điều kiện đang bật trong nút "Bộ lọc" (hiện cạnh nhãn để biết bộ lọc ẩn đang có hiệu lực) */
  moreActive?: number
}) {
  const L = useL()
  const shown = selects.filter(Boolean)
  const inline = shown.slice(0, shown.length > 3 ? 2 : 3)
  const more = shown.slice(inline.length)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('mousedown', onDown)
    return () => window.removeEventListener('mousedown', onDown)
  }, [open])
  return (
    <div className={cx('mb-5 space-y-3', className)} data-ui="filterbar" data-testid={testId}>
      <div className="flex flex-wrap items-center gap-2">
        {search && <div className="min-w-56 flex-1">{search}</div>}
        {inline.map((s, i) => (
          <div key={i} className="shrink-0">
            {s}
          </div>
        ))}
        {more.length > 0 && (
          <div className="relative shrink-0" ref={box}>
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              className="inline-flex h-10 items-center gap-2 rounded-control border border-line bg-surface-2 px-3 text-body hover:border-line-strong"
            >
              <SlidersHorizontal className="size-4" />
              {L('Filters', 'Bộ lọc')}
              {moreActive > 0 && <Count n={moreActive} on />}
            </button>
            {open && (
              <div className="absolute right-0 z-30 mt-1 w-64 space-y-2 rounded-card border border-line bg-surface p-3 shadow-flyout">
                {more}
              </div>
            )}
          </div>
        )}
        {view && <div className="shrink-0">{view}</div>}
        {count && <div className="shrink-0 text-body text-muted">{count}</div>}
      </div>
      {chips}
    </div>
  )
}

// ---------- Khối đưa lên từ kit ISTQB ----------
// Thẻ có tiêu đề, biểu tượng và hành động: khung chung của mọi khối nội dung. Tiêu đề khối 16px semibold;
// nút trong đầu khối không co, không gãy chữ.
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
          {actions && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  )
}

// Thanh phần trăm có vạch ngưỡng (chương, cấp K, kỹ năng)
export function Meter({
  label,
  value,
  detail,
  hint,
  threshold = 65,
  tone,
  onClick,
  title,
  wide,
}: {
  label: ReactNode
  value: number | null
  detail?: ReactNode
  hint?: ReactNode
  threshold?: number | null
  tone?: Tone
  onClick?: () => void
  title?: string
  // Nhãn dài (tên chương): cột nhãn rộng hơn
  wide?: boolean
}) {
  const t = tone ?? toneForPct(value, threshold ?? 65)
  const body = (
    <>
      <span className="min-w-0 truncate text-left text-body">{label}</span>
      <span className="relative h-2 rounded-full bg-surface-3" aria-hidden>
        {value !== null && (
          <span
            className={cx('absolute inset-y-0 left-0 rounded-full transition-[width] duration-200', BG[t])}
            style={{ width: `${Math.max(2, Math.min(100, value))}%` }}
          />
        )}
        {threshold !== null && (
          <span className="absolute -inset-y-1 w-px bg-text/50" style={{ left: `${threshold}%` }} />
        )}
      </span>
      <span className="flex min-w-[4.5rem] items-baseline justify-end gap-1.5 text-right tabular-nums">
        <span className={cx('text-body font-semibold', value === null ? 'text-muted' : TEXT[t])}>
          {value === null ? '–' : `${value}%`}
        </span>
        {detail && <span className="text-caption text-muted">{detail}</span>}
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
  threshold = 65,
  tone,
}: {
  pct: number | null
  size?: number
  stroke?: number
  children?: ReactNode
  threshold?: number | null
  tone?: Tone
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(100, pct ?? 0)) / 100
  const t = tone ?? toneForPct(pct, threshold ?? 65)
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
            stroke={STROKE[t]}
            strokeDasharray={c}
            strokeDashoffset={c * (1 - v)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            style={{ transition: 'stroke-dashoffset 250ms ease-out' }}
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

// Thẻ lựa chọn có chấm chọn; nội dung căn trên để tiêu đề các thẻ cùng hàng thẳng nhau
export function ChoiceCard({
  selected,
  onClick,
  children,
  testId,
  className,
}: {
  selected: boolean
  onClick: () => void
  children: ReactNode
  testId?: string
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      data-testid={testId}
      className={cx(
        'flex h-full w-full items-start gap-4 rounded-card border p-4 text-left transition-colors',
        selected
          ? 'border-accent bg-accent/10 shadow-[0_0_0_1px_var(--accent)]'
          : 'border-line bg-surface hover:border-line-strong hover:bg-surface-2',
        className,
      )}
    >
      <span className="flex min-w-0 flex-1 items-start gap-4">{children}</span>
      <span
        className={cx(
          'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
          selected ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong',
        )}
      >
        {selected && <Check className="size-3.5" strokeWidth={3} />}
      </span>
    </button>
  )
}
