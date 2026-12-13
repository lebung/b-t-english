// Khối "Việc tiếp theo" dùng chung (PLAN 2.2): một câu nói việc gì, vì sao, mất bao lâu; một nút chính;
// tối đa hai gợi ý phụ dạng liên kết. Có bài dở thì chính thẻ này là "Làm tiếp" (kind 'resume').
// Đặt đầu trang chủ mỗi chế độ, trong màn đầu ở 1024×680. ISTQB dùng ở GĐ2; Tiếng Anh, Lập trình ở GĐ4–5.
// Luật chọn việc: pickNextStep trong ./nextStep. StatStrip (dòng số liệu) đi ngay sau thẻ này khi cần.
import { ArrowRight, PlayCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { useL } from '../../i18n'
import { Button, Card } from '../ui'
import { NEXT_STEP_TEXT, type NextStepKind } from './nextStep'

// Nhãn đầu thẻ khi giao diện tiếng Anh (bản Việt ở NEXT_STEP_TEXT, dùng chung hai nền tảng)
const EYEBROW_EN: Record<NextStepKind, string> = { resume: 'In progress', plan: 'Next up', setup: 'Set up' }

/** Nút chính của thẻ (luôn là nút primary duy nhất của màn đầu). */
export interface NextStepAction {
  label: string
  onClick: () => void
  loading?: boolean
  disabled?: boolean
  /** Lý do khi nút bị khóa (hiện dưới câu chính) */
  disabledReason?: string
  testId?: string
}

/** Gợi ý phụ dạng liên kết. */
export interface NextStepLink {
  label: string
  onClick: () => void
  disabled?: boolean
  title?: string
  testId?: string
}

export interface NextStepCardProps {
  kind: NextStepKind
  /** Một câu: việc gì */
  title: string
  /** Vì sao nên làm việc này */
  why?: ReactNode
  /** Mất bao lâu, ví dụ "60 phút" */
  duration?: string
  /** Dòng phụ, ví dụ nhịp học theo ngày thi */
  note?: ReactNode
  action: NextStepAction
  /** Tối đa hai gợi ý phụ; phần dư bị bỏ */
  links?: NextStepLink[]
  /** Icon đầu thẻ; mặc định theo loại việc */
  icon?: ReactNode
  /** Nhãn nhỏ trên đầu; mặc định theo loại việc */
  eyebrow?: string
  testId?: string
}

export function NextStepCard({
  kind,
  title,
  why,
  duration,
  note,
  action,
  links = [],
  icon,
  eyebrow,
  testId = 'next-step',
}: NextStepCardProps) {
  const shown = links.slice(0, NEXT_STEP_TEXT.maxLinks)
  const L = useL()
  return (
    <Card tone="accent" padding="sm" data-testid={testId} data-kind={kind}>
      <section aria-labelledby={`${testId}-title`} className="flex items-start gap-4">
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-control bg-accent text-accent-ink [&>svg]:size-5"
          aria-hidden
        >
          {icon ?? (kind === 'resume' ? <PlayCircle /> : <ArrowRight />)}
        </span>
        {/* Khối chữ giữ ít nhất 16rem: thiếu chỗ thì hàng nút xuống dưới, thẳng mép trái với chữ */}
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-3">
          <div className="min-w-64 flex-1">
            <p className="text-caption font-semibold text-accent">
              {eyebrow ?? L(EYEBROW_EN[kind], NEXT_STEP_TEXT.eyebrow[kind])}
            </p>
            <h2 id={`${testId}-title`} className="mt-0.5 text-body-lg font-semibold" data-testid={`${testId}-text`}>
              {title}
            </h2>
            {(why || duration) && (
              <p className="mt-0.5 text-body text-muted">
                {why}
                {why && duration && ' · '}
                {/* Thời lượng không bị ngắt giữa chừng ("khoảng / 15 phút") */}
                {duration && <span className="whitespace-nowrap">{duration}</span>}
              </p>
            )}
            {action.disabled && action.disabledReason && (
              <p className="mt-1 text-body text-warning">{action.disabledReason}</p>
            )}
            {note && (
              <p className="mt-1 text-caption text-muted" data-testid={`${testId}-note`}>
                {note}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {shown.map((l) => (
              <Button
                key={l.label}
                size="sm"
                variant="ghost"
                onClick={l.onClick}
                disabled={l.disabled}
                title={l.title}
                data-testid={l.testId}
              >
                {l.label}
              </Button>
            ))}
            <Button
              variant="primary"
              onClick={action.onClick}
              loading={action.loading}
              disabled={action.disabled}
              data-testid={action.testId ?? `${testId}-action`}
            >
              {action.label}
            </Button>
          </div>
        </div>
      </section>
    </Card>
  )
}
