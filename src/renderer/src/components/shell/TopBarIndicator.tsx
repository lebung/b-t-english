// Một khuôn chung cho chỉ báo nhỏ của chế độ trên thanh trên (PLAN UX 3.4, d-shell-ds-09): biểu tượng + hai dòng
// (nhãn nhỏ, giá trị). Tiếng Anh: chuỗi ngày; ISTQB: mức sẵn sàng; Lập trình: tiến độ khóa Java. Dưới 700px chỉ còn
// biểu tượng, nghĩa đọc qua aria-label và tooltip.
import type { ReactNode } from 'react'
import { cx } from '../ui'

export function TopBarIndicator({
  icon,
  label,
  value,
  title,
  onClick,
  iconClass,
  valueClass,
  testId,
}: {
  icon: ReactNode
  /** Dòng trên: đây là gì ("Chuỗi ngày", "Sẵn sàng thi", "Khóa Java"). */
  label: string
  /** Dòng dưới: giá trị ("3 ngày", "Sát ngưỡng", "5/24 bài"). */
  value: string
  /** Tooltip giải thích thêm; mặc định "nhãn: giá trị". */
  title?: string
  onClick?: () => void
  iconClass?: string
  valueClass?: string
  testId?: string
}) {
  const full = `${label}: ${value}`
  const body = (
    <>
      <span
        className={cx(
          'flex size-8 shrink-0 items-center justify-center rounded-control [&>svg]:size-[18px]',
          iconClass ?? 'bg-surface-2 text-muted',
        )}
        aria-hidden
      >
        {icon}
      </span>
      <span className="min-w-0 leading-tight max-[700px]:hidden">
        <span className="block truncate text-caption text-faint">{label}</span>
        <span className={cx('block truncate text-body font-semibold', valueClass)}>{value}</span>
      </span>
    </>
  )
  const cls =
    'flex h-10 max-w-48 shrink-0 items-center gap-2 rounded-control px-1.5 pr-2.5 text-left max-[700px]:pr-1.5'
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      title={title ?? full}
      aria-label={full}
      data-testid={testId}
      className={cx(cls, 'transition-colors hover:bg-surface-2')}
    >
      {body}
    </button>
  ) : (
    <span title={title ?? full} aria-label={full} role="img" data-testid={testId} className={cls}>
      {body}
    </span>
  )
}
