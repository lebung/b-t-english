// Mẫu trang Cài đặt kiểu Windows Settings (PLAN 3.8, d-shell-ds-10): thẻ nhóm và hàng cài đặt dùng chung cho mọi tab
import type { ReactNode } from 'react'
import { cx } from './classMerge'

// Thẻ một nhóm cài đặt: biểu tượng, tiêu đề 16px, mô tả, vùng nút bên phải; nội dung (hàng cài đặt) bên dưới
export function SettingsCard({
  icon,
  title,
  desc,
  badge,
  actions,
  danger,
  children,
  testId,
  id,
}: {
  icon?: ReactNode
  title: ReactNode
  desc?: ReactNode
  /** Nhãn trạng thái cạnh tiêu đề */
  badge?: ReactNode
  /** Nút của cả nhóm, đặt bên phải tiêu đề */
  actions?: ReactNode
  /** Nhóm nguy hiểm: tiêu đề và biểu tượng màu đỏ */
  danger?: boolean
  children?: ReactNode
  testId?: string
  id?: string
}) {
  return (
    <section
      id={id}
      className="scroll-mt-4 rounded-card border border-line bg-surface p-5 shadow-card"
      data-testid={testId}
      data-ui="settings-card"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          {icon && (
            <span className={cx('mt-0.5 shrink-0 [&>svg]:size-5', danger ? 'text-danger' : 'text-accent')}>{icon}</span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className={cx('text-body-lg font-semibold', danger && 'text-danger')}>{title}</h3>
              {badge}
            </div>
            {desc && <div className="mt-0.5 text-body text-muted">{desc}</div>}
          </div>
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-3">{children}</div>}
    </section>
  )
}

// Một hàng cài đặt: nhãn và mô tả bên trái, điều khiển bên phải; vùng hẹp hơn 560px thì xếp dọc
export function SettingRow({
  title,
  desc,
  children,
  testId,
}: {
  title: ReactNode
  desc?: ReactNode
  children?: ReactNode
  testId?: string
}) {
  return (
    <div className="@container border-t border-line first:border-t-0" data-testid={testId} data-ui="setting-row">
      <div className="flex flex-col gap-2 py-3 @min-[560px]:flex-row @min-[560px]:items-center @min-[560px]:justify-between @min-[560px]:gap-6">
        <div className="min-w-0">
          <div className="text-body font-medium">{title}</div>
          {desc && <div className="mt-0.5 text-caption text-muted">{desc}</div>}
        </div>
        {children && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
      </div>
    </div>
  )
}
