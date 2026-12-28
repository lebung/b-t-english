// Thẻ sân khấu (bản điện thoại): tranh cảnh SVG ở dải đầu thẻ (không phủ tối), chữ và nút nằm dưới trên nền
// `stage` đặc, dải chặng xếp dọc ở đáy (mỗi hàng ≥ 44px). Tranh được tải chậm riêng để không kéo nội dung truyện vào gói đầu.
// Cùng props và thứ tự nội dung với src/renderer/src/components/learning/StageCard.tsx để ISTQB và Lập trình dùng lại sau.
import { ArrowRight, Check } from 'lucide-react'
import { lazy, Suspense, type ReactNode } from 'react'
import type { Scene } from '@shared/content'
import type { Backdrop } from '../screens/en/stories/Backdrop'
import { cx } from './ui'

// Tải chậm riêng Backdrop cho thẻ sân khấu (không kéo màn Truyện vào gói đầu). Tranh chỉ để trang trí: tải lỗi thì
// để trống dải màu, không làm hỏng trang Hôm nay.
const LazyBackdrop = lazy(() =>
  import('../screens/en/stories/Backdrop').then(
    (m) => ({ default: m.Backdrop }),
    () => ({ default: (() => null) as unknown as typeof Backdrop }),
  ),
)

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
  /** Phần đếm riêng nếu cần gắn testid (vd. "Đã xong 0/2") */
  eyebrowCount?: string
  eyebrowCountTestId?: string
  /** Phần sau dấu · của dòng nhỏ (vd. "khoảng 15 phút") */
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
      {/* Dải tranh rõ cảnh ở đầu thẻ (128px; màn thấp ≤ 639px thu xuống 96px để nút chính luôn nằm trọn màn đầu) */}
      <div
        className="relative h-32 w-full overflow-hidden bg-stage-2 [@media(max-height:639px)]:h-24"
        aria-hidden="true"
      >
        <Suspense fallback={null}>
          <LazyBackdrop backdrop={backdrop} still />
        </Suspense>
      </div>

      {/* Chữ và nút luôn nằm trên nền stage đặc */}
      <div className="bg-stage px-4 pb-4 pt-3.5 [@media(max-height:639px)]:pb-3 [@media(max-height:639px)]:pt-3">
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

        {topSlot && <div className="mt-2.5 mb-3">{topSlot}</div>}

        <h2
          id={headingId}
          data-testid={titleTestId ?? `${testId}-title`}
          className="mt-1 font-display text-subtitle leading-tight font-semibold text-stage-ink [overflow-wrap:anywhere]"
        >
          {title}
        </h2>

        {(why || duration) && (
          <p
            data-testid={detailTestId ?? `${testId}-detail`}
            className="mt-1 text-body leading-snug text-stage-muted [overflow-wrap:anywhere]"
          >
            {why}
            {why && duration && ' · '}
            {duration && <span className="whitespace-nowrap">{duration}</span>}
          </p>
        )}

        <button
          type="button"
          data-variant="primary"
          data-testid={action.testId ?? `${testId}-action`}
          disabled={action.disabled || action.loading}
          onClick={action.onClick}
          className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-control bg-stage-warm px-5 text-body-lg font-semibold text-stage-warm-ink transition-opacity duration-150 active:opacity-80 disabled:opacity-50"
        >
          {action.icon}
          <span>{action.label}</span>
          {!action.icon && <ArrowRight className="size-4 shrink-0" aria-hidden />}
        </button>

        {shownLinks.length > 0 && (
          <div className="mt-1 flex flex-wrap justify-center gap-x-2" data-testid="stage-links">
            {shownLinks.map((link) => (
              <button
                key={link.label}
                type="button"
                disabled={link.disabled}
                onClick={link.onClick}
                data-testid={link.testId}
                className="inline-flex min-h-11 items-center rounded-control px-2.5 text-body font-medium text-stage-ink underline decoration-stage-ink/40 underline-offset-4 active:bg-stage-ink/15 disabled:opacity-50"
              >
                {link.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Dải chặng xếp dọc, mỗi hàng tối thiểu 44px; không có kế hoạch thì không render */}
      {legs.length > 0 && (
        <div
          role="list"
          aria-label={legsLabel}
          data-testid="stage-legs"
          className="divide-y divide-stage-ink/12 border-t border-stage-ink/15 bg-stage-2"
        >
          {legs.map((leg, idx) => {
            const done = leg.status === 'done'
            const current = !!leg.current && !done
            const dataStatus = current ? 'current' : leg.status
            return (
              <div key={leg.id} role="listitem">
                <button
                  type="button"
                  data-testid="stage-leg"
                  data-status={dataStatus}
                  aria-current={current ? 'step' : undefined}
                  onClick={leg.onClick}
                  className={cx(
                    'flex min-h-11 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-stage-ink',
                    current
                      ? 'bg-stage text-stage-ink ring-1 ring-inset ring-stage-warm'
                      : done
                        ? 'text-stage-muted active:bg-stage-ink/10'
                        : 'text-stage-ink active:bg-stage-ink/12',
                  )}
                >
                  {done ? (
                    <span
                      className="stage-leg-done inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-stage-ink/20 text-stage-ink"
                      aria-hidden
                    >
                      <Check className="size-3.5" strokeWidth={2.5} />
                    </span>
                  ) : current ? (
                    <span className="inline-flex size-5 shrink-0 items-center justify-center" aria-hidden>
                      <span className="size-2.5 rounded-full bg-stage-warm" />
                    </span>
                  ) : (
                    <span
                      className="inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-stage-muted/50 text-caption leading-none font-semibold text-stage-muted tabular-nums"
                      aria-hidden
                    >
                      {idx + 1}
                    </span>
                  )}

                  {/* Chữ rất lớn hoặc màn 320: nhãn và số phút xuống dòng dưới, tên chặng không bị ép */}
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="min-w-0 flex-1 basis-32">
                      <span
                        className={cx(
                          'block text-body leading-snug font-semibold [overflow-wrap:anywhere]',
                          done && 'text-stage-muted line-through decoration-stage-muted/60',
                        )}
                      >
                        {leg.label}
                      </span>
                      <span className="sr-only">
                        {leg.stepLabel} ({leg.statusLabel})
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      {current && leg.currentLabel && (
                        <span className="rounded-full bg-stage-warm px-2 py-0.5 text-caption leading-tight font-semibold text-stage-warm-ink">
                          {leg.currentLabel}
                        </span>
                      )}
                      <span className="text-caption font-medium text-stage-muted tabular-nums">{leg.minutesLabel}</span>
                    </span>
                  </span>
                </button>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
