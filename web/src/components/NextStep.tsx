// Khối "Việc tiếp theo" và dải số liệu một hàng (PLAN UX 2.2), cùng tên và cùng API với bản máy tính:
// NextStepCard nhận NextStepPlan (src/shared/nextStep.ts) đã chọn sẵn; màn gọi chỉ ánh xạ việc sang đường dẫn.
// Luật: mỗi màn một nút chính; khi có bài dở thì chính thẻ này hiện "Làm tiếp" (không có thẻ "Làm tiếp" riêng).
import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { NEXT_STEP_MAX_LINKS, nextStepTitle, type NextStepPlan } from '@shared/nextStep'
import { useApp } from '../store'
import { Button, Card, cn } from './ui'

/**
 * Thẻ việc tiếp theo: tiêu đề khối, một câu (việc gì · vì sao · mất bao lâu), một nút chính,
 * tối đa hai liên kết phụ, và một dòng ghi chú (ví dụ nhịp học theo ngày thi).
 */
export function NextStepCard<K extends string>({
  plan,
  onAction,
  icon,
  note,
  heading,
  children,
  testId = 'next-step',
}: {
  plan: NextStepPlan<K>
  /** Bấm nút chính (kind = plan.kind) hoặc một liên kết phụ (kind của liên kết). */
  onAction: (kind: K) => void
  /** Biểu tượng của nút chính. */
  icon?: ReactNode
  /** Dòng phụ dưới nút, ví dụ "Còn 30 ngày · …". */
  note?: ReactNode
  /** Tiêu đề khối thay cho "Việc tiếp theo" (ví dụ "Bắt đầu" của người mới). */
  heading?: string
  /** Khối phụ giữa câu mô tả và nút chính (ví dụ danh sách bước có dấu tích). */
  children?: ReactNode
  testId?: string
}) {
  const lang = useApp((s) => s.lang)
  const links = plan.links.slice(0, NEXT_STEP_MAX_LINKS)
  return (
    <Card tone="accent" data-testid={testId} data-next={plan.kind}>
      <div className="text-footnote font-semibold text-accent">{heading ?? nextStepTitle(lang)}</div>
      <h2 className="mt-1 text-body font-semibold [overflow-wrap:anywhere]" data-testid={`${testId}-title`}>
        {plan.title}
      </h2>
      <p className="mt-0.5 text-body text-muted" data-testid={`${testId}-detail`}>
        {plan.detail}
      </p>
      {children}
      <Button
        variant="primary"
        size="lg"
        className="mt-3 w-full"
        icon={icon}
        onClick={() => onAction(plan.kind)}
        data-testid={`${testId}-action`}
      >
        {plan.action}
      </Button>
      {links.length > 0 && (
        <div className="mt-1 flex flex-wrap justify-center gap-x-2">
          {links.map((l) => (
            <button
              key={l.kind + l.label}
              type="button"
              onClick={() => onAction(l.kind)}
              className="inline-flex min-h-11 items-center gap-0.5 rounded-control px-2 text-body font-medium text-accent active:bg-surface-2"
            >
              {l.label}
              <ChevronRight className="size-4" />
            </button>
          ))}
        </div>
      )}
      {note && <p className="mt-1 text-caption text-muted">{note}</p>}
    </Card>
  )
}

export interface StatStripItem {
  label: string
  value: ReactNode
  tone?: 'success' | 'warning' | 'danger' | 'accent'
}

const STAT_TONE = { success: 'text-success', warning: 'text-warning', danger: 'text-danger', accent: 'text-accent' }

/** Một hàng 3–4 con số (thay lưới ô số ở trang làm việc). Nhiều hơn 4 thì chỉ lấy 4 số đầu. */
export function StatStrip({
  items,
  className,
  testId,
}: {
  items: StatStripItem[]
  className?: string
  testId?: string
}) {
  const shown = items.slice(0, 4)
  return (
    <dl
      className={cn(
        'grid divide-x divide-line rounded-card border border-line bg-surface-2',
        shown.length === 4 ? 'grid-cols-4' : shown.length === 3 ? 'grid-cols-3' : 'grid-cols-2',
        className,
      )}
      data-testid={testId}
    >
      {shown.map((s) => (
        <div key={s.label} className="flex min-w-0 flex-col-reverse items-center justify-end px-1 py-2 text-center">
          <dt className="w-full text-caption leading-tight text-muted [overflow-wrap:anywhere]">{s.label}</dt>
          <dd
            className={cn(
              'font-display text-subtitle font-semibold tabular-nums in-data-font-large:text-body-lg',
              s.tone && STAT_TONE[s.tone],
            )}
          >
            {s.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}
