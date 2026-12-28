// Thẻ sân khấu (bản máy tính): mảng màu đặc `stage`, chữ trên nền đặc bên trái, tranh cảnh SVG ở bên phải,
// dải chặng nằm ngang ở đáy (quá 4 chặng thì xuống hàng, không cuộn ngang, không cắt chữ).
// Cùng props và thứ tự nội dung với web/src/components/StageCard.tsx để ISTQB và Lập trình dùng lại sau.
import { motion } from 'framer-motion'
import { ArrowRight, Check } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Scene } from '@shared/content'
import { Backdrop } from '../scene/Backdrop'
import { usePrefersReducedMotion } from '../../lib/motion'
import { cx } from '../ui'

export interface StageAction {
  label: string
  onClick: () => void
  icon?: ReactNode
  disabled?: boolean
  loading?: boolean
  testId?: string
}

export interface StageLink {
  label: string
  onClick: () => void
  disabled?: boolean
  testId?: string
}

export interface StageLeg {
  id: string
  label: string
  minutes: number
  status: 'todo' | 'done'
  current?: boolean
  onClick: () => void
  /** Nhãn trạng thái cho trình đọc màn hình (không chỉ phân biệt bằng màu) */
  statusLabel: string
  /** Tên thứ tự, ví dụ "Chặng 1" hoặc "Step 1" */
  stepLabel: string
  /** Nhãn phút ngắn, ví dụ "7 phút" hoặc "7 min" */
  minutesLabel: string
  /** Nhãn ngắn đánh dấu chặng hiện tại */
  currentLabel?: string
}

export interface StageCardProps {
  /** Dòng nhỏ trên cùng khi không có kế hoạch */
  eyebrow: ReactNode
  /** Phần đếm riêng nếu cần gắn testid (vd. "Đã xong 1/3") */
  eyebrowCount?: string
  eyebrowCountTestId?: string
  /** Phần sau dấu · của dòng nhỏ (vd. "khoảng 25 phút") */
  eyebrowMeta?: string
  /** Khối phụ nằm ngay dưới dòng đầu thẻ (ví dụ bộ chọn 10/20/40 phút) */
  topSlot?: ReactNode
  /** Tiêu đề lớn (h2) */
  title: string
  /** Một câu vì sao (hoặc chuỗi mô tả đầy đủ) */
  why?: ReactNode
  /** Thời lượng tách riêng (nếu chưa nằm trong why) */
  duration?: string
  /** Một nút chính nền warm, chữ warm-ink */
  action: StageAction
  /** Tối đa hai liên kết phụ chữ stage-ink */
  links?: StageLink[]
  /** Tranh cảnh SVG chế độ still (trang trí, aria-hidden) */
  backdrop: Scene['backdrop']
  /** Dải chặng ở đáy; không có kế hoạch thì không hiện dải */
  legs?: StageLeg[]
  /** Nhãn aria cho dải chặng */
  legsLabel?: string
  /** Thuộc tính data-kind cho test máy tính */
  kind?: string
  /** Thuộc tính data-next cho test điện thoại */
  nextKind?: string
  testId?: string
  titleTestId?: string
  detailTestId?: string
  className?: string
}

// Quá 4 chặng thì xuống hàng 3 cột đều, không cuộn ngang
const legGridCols = (count: number) => {
  if (count <= 1) return 'lg:grid-cols-1'
  if (count === 2) return 'lg:grid-cols-2'
  if (count === 3) return 'lg:grid-cols-3'
  if (count === 4) return 'lg:grid-cols-4'
  return 'lg:grid-cols-3'
}

export function StageCard({
  eyebrow,
  eyebrowCount,
  eyebrowCountTestId,
  eyebrowMeta,
  topSlot,
  title,
  why,
  duration,
  action,
  links = [],
  backdrop,
  legs = [],
  legsLabel,
  kind,
  nextKind,
  testId = 'stage-card',
  titleTestId,
  detailTestId,
  className,
}: StageCardProps) {
  const reduceMotion = usePrefersReducedMotion()
  const shownLinks = links.slice(0, 2)
  const headingId = `${testId}-title`

  return (
    <section
      aria-labelledby={headingId}
      data-testid={testId}
      data-kind={kind}
      data-next={nextKind}
      className={cx('overflow-hidden rounded-stage bg-stage text-stage-ink', className)}
    >
      {/* Màn hẹp: tranh ở đầu thẻ; ≥ 1024: chữ trái trên nền stage đặc, tranh phải tách riêng */}
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(280px,40%)]">
        <div
          className="relative order-1 h-32 overflow-hidden bg-stage-2 lg:order-2 lg:h-auto lg:min-h-full"
          aria-hidden="true"
        >
          <Backdrop backdrop={backdrop} still />
        </div>

        <div className="order-2 flex min-w-0 flex-col justify-center bg-stage p-5 lg:order-1 lg:p-7">
          <p className="text-footnote font-semibold text-stage-muted">
            {eyebrowCount ? (
              <>
                <span data-testid={eyebrowCountTestId}>{eyebrowCount}</span>
                {eyebrowMeta ? ` · ${eyebrowMeta}` : null}
              </>
            ) : (
              eyebrow
            )}
          </p>

          {topSlot && <div className="mt-3 mb-4">{topSlot}</div>}

          <h2
            id={headingId}
            data-testid={titleTestId ?? `${testId}-title`}
            className="mt-2 font-display text-title leading-tight font-semibold text-stage-ink [overflow-wrap:anywhere]"
          >
            {title}
          </h2>

          {(why || duration) && (
            <p
              data-testid={detailTestId ?? `${testId}-detail`}
              className="mt-2 max-w-xl text-body-lg leading-relaxed text-stage-muted"
            >
              {why}
              {why && duration && ' · '}
              {duration && <span className="whitespace-nowrap">{duration}</span>}
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
            <button
              type="button"
              data-variant="primary"
              data-testid={action.testId ?? `${testId}-action`}
              disabled={action.disabled || action.loading}
              onClick={action.onClick}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-control bg-stage-warm px-6 text-body-lg font-semibold text-stage-warm-ink transition-opacity duration-150 hover:opacity-90 active:opacity-80 disabled:pointer-events-none disabled:opacity-50"
            >
              {action.icon}
              <span>{action.label}</span>
              {!action.icon && <ArrowRight className="size-4 shrink-0" aria-hidden />}
            </button>

            {shownLinks.length > 0 && (
              <div className="-mx-3 flex flex-wrap items-center gap-1" data-testid="stage-links">
                {shownLinks.map((link) => (
                  <button
                    key={link.label}
                    type="button"
                    disabled={link.disabled}
                    onClick={link.onClick}
                    data-testid={link.testId}
                    className="inline-flex min-h-10 items-center rounded-control px-3 text-body font-medium text-stage-ink underline decoration-stage-ink/40 underline-offset-4 transition-colors duration-150 hover:bg-stage-ink/10 active:bg-stage-ink/15 disabled:opacity-50"
                  >
                    {link.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {legs.length > 0 && (
        <div
          role="list"
          aria-label={legsLabel}
          data-testid="stage-legs"
          className="border-t border-stage-ink/15 bg-stage-2 p-2.5"
        >
          <div className={cx('grid grid-cols-1 gap-2 sm:grid-cols-2', legGridCols(legs.length))}>
            {legs.map((leg, idx) => {
              const done = leg.status === 'done'
              const current = !!leg.current && !done
              const dataStatus = current ? 'current' : leg.status
              return (
                <div key={leg.id} role="listitem" className="min-w-0">
                  <button
                    type="button"
                    data-testid="stage-leg"
                    data-status={dataStatus}
                    aria-current={current ? 'step' : undefined}
                    onClick={leg.onClick}
                    className={cx(
                      'flex h-full min-h-12 w-full flex-col items-start gap-1 rounded-control px-3 py-2.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-stage-ink',
                      current
                        ? 'bg-stage text-stage-ink ring-1 ring-stage-warm'
                        : done
                          ? 'bg-stage-ink/5 text-stage-muted hover:bg-stage-ink/10'
                          : 'bg-stage-ink/8 text-stage-ink hover:bg-stage-ink/14',
                    )}
                  >
                    <span className="flex w-full items-center justify-between gap-2 text-caption">
                      <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold">
                        {done ? (
                          <motion.span
                            key="done"
                            initial={reduceMotion ? false : { scale: 0.75, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                            className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-stage-ink/20 text-stage-ink"
                            aria-hidden
                          >
                            <Check className="size-3" strokeWidth={3} />
                          </motion.span>
                        ) : current ? (
                          <span className="inline-flex size-2 shrink-0 rounded-full bg-stage-warm" aria-hidden />
                        ) : (
                          <span
                            className="inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-stage-muted/50 text-caption leading-none font-semibold text-stage-muted tabular-nums"
                            aria-hidden
                          >
                            {idx + 1}
                          </span>
                        )}
                        <span className={current ? 'text-stage-ink' : 'text-stage-muted'}>{leg.stepLabel}</span>
                        {current && leg.currentLabel && (
                          <span className="rounded-full bg-stage-warm px-1.5 py-px text-caption leading-tight font-semibold text-stage-warm-ink">
                            {leg.currentLabel}
                          </span>
                        )}
                        <span className="sr-only">({leg.statusLabel})</span>
                      </span>
                      <span className="shrink-0 font-medium text-stage-muted tabular-nums">{leg.minutesLabel}</span>
                    </span>
                    <span
                      className={cx(
                        'w-full text-body leading-snug font-semibold [overflow-wrap:anywhere]',
                        done ? 'text-stage-muted line-through decoration-stage-muted/60' : 'text-stage-ink',
                      )}
                    >
                      {leg.label}
                    </span>
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}
