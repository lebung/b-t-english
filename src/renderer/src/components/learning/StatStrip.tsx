// Dải số liệu một dòng (PLAN 2.2): 3–4 con số quan trọng thay cho lưới ô số ở trang làm việc.
// Đặt sau NextStepCard, không đứng trước việc cần làm. Số chi tiết để ở trang Phân tích hoặc Thống kê.
// Mỗi mục: nhãn + số (+ chữ phụ); mục có onClick thành nút (ví dụ "Sửa" ngày thi). Hẹp thì các mục xuống hàng
// nguyên khối, không cắt chữ giữa mục.
import type { ReactNode } from 'react'
import { cx, toneText, type Tone } from '../ui'

export interface StatStripItem {
  /** Nhãn ngắn, ví dụ "Hôm nay" */
  label: string
  /** Con số hoặc giá trị chính, ví dụ "6/10 câu" */
  value: ReactNode
  /** Chữ phụ sau giá trị, ví dụ "còn 38 ngày" */
  sub?: ReactNode
  /** Màu của giá trị (mặc định chữ thường) */
  tone?: Tone
  /** Nút nhỏ sau mục (ví dụ [?] hoặc "Sửa") */
  extra?: ReactNode
  testId?: string
}

export function StatStrip({
  items,
  className,
  label,
  actions,
  testId = 'stat-strip',
}: {
  /** 3–4 mục; nhiều hơn thì cân nhắc chuyển sang trang Phân tích */
  items: StatStripItem[]
  className?: string
  /** Tên của dải cho trình đọc màn hình */
  label?: string
  /** Nút cuối dải, nằm sát mép phải (ví dụ "Sửa" mở hộp thoại đặt ngày thi và mục tiêu) */
  actions?: ReactNode
  testId?: string
}) {
  const list = (
    <dl
      aria-label={label}
      className={cx(
        'flex flex-wrap items-center gap-x-5 gap-y-2',
        actions ? 'min-w-0 flex-1' : cx('rounded-card border border-line bg-surface px-4 py-3', className),
      )}
      data-testid={actions ? undefined : testId}
    >
      {items.map((it) => (
        <div key={it.label} className="flex min-w-0 items-center gap-2 whitespace-nowrap" data-testid={it.testId}>
          <dt className="text-caption font-semibold text-muted">{it.label}</dt>
          <dd className={cx('text-body font-semibold tabular-nums', it.tone ? toneText(it.tone) : 'text-text')}>
            {it.value}
          </dd>
          {it.sub && <dd className="text-body text-muted">{it.sub}</dd>}
          {it.extra && <dd className="flex items-center">{it.extra}</dd>}
        </div>
      ))}
    </dl>
  )
  if (!actions) return list
  // Có nút: dải là khung ngoài, danh sách số bên trái, nút bên phải (cùng hàng khi đủ chỗ)
  return (
    <div
      className={cx(
        'flex flex-wrap items-center gap-x-5 gap-y-2 rounded-card border border-line bg-surface px-4 py-2',
        className,
      )}
      data-testid={testId}
    >
      {list}
      <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>
    </div>
  )
}
