// Khuôn thư viện của các phòng kỹ năng (PLAN UX 4.5, mẫu 4.6 điểm 2), cùng tên với bản máy tính:
// LibraryHeader xếp đúng thứ tự ContinueCard → dải số liệu gọn → ô tìm + "Lọc (n)" → chip trạng thái → tiêu đề danh sách;
// ContinueCard là bài dở hoặc 1–3 bài gợi ý hợp trình độ với đúng một nút chính (chọn bài: src/shared/library.ts);
// LibraryRow là một kiểu hàng bài luyện cho mọi phòng (trình độ, tên, một dòng phụ, trạng thái chỉ khi đã làm).
import { ChevronRight, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Cefr } from '@shared/content'
import { LIBRARY_TEXT } from '@shared/library'
import { useApp } from '../store'
import { FilterBar, type FilterBarProps } from './FilterBar'
import { StatStrip, type StatStripItem } from './NextStep'
import { Button, Card, Chip, HScroll, cx } from './ui'

export interface ContinueMore {
  key: string
  title: string
  meta?: string
  onOpen: () => void
}

/** Thẻ "Làm tiếp" / "Gợi ý cho bạn" ở đầu thư viện: một bài chính với một nút chính, tối đa hai bài phụ. */
export function ContinueCard({
  label,
  title,
  meta,
  action,
  onAction,
  icon,
  more = [],
  footer,
  testId = 'library-continue',
  actionTestId,
}: {
  /** "Làm tiếp", "Gợi ý cho bạn · A1"… */
  label: string
  title: ReactNode
  meta?: ReactNode
  /** Nhãn nút chính, nói rõ việc: "Nghe tiếp", "Đọc bài này"… */
  action: string
  onAction: () => void
  icon?: ReactNode
  more?: ContinueMore[]
  /** Dòng phụ cuối thẻ (liên kết khác, ghi chú). */
  footer?: ReactNode
  testId?: string
  actionTestId?: string
}) {
  return (
    <Card tone="accent" className="overflow-hidden" data-testid={testId} data-ui="continue-card">
      <div className="text-footnote font-semibold text-accent">{label}</div>
      <h2
        className="mt-1 line-clamp-2 text-body font-semibold [overflow-wrap:anywhere]"
        data-testid={`${testId}-title`}
      >
        {title}
      </h2>
      {meta && <p className="mt-0.5 text-footnote text-muted">{meta}</p>}
      <Button
        variant="primary"
        size="lg"
        className="mt-3 w-full"
        icon={icon}
        onClick={onAction}
        data-testid={actionTestId ?? `${testId}-action`}
      >
        <span className="truncate">{action}</span>
      </Button>
      {more.length > 0 && (
        <ul className="-mx-4 -mb-4 mt-3 divide-y divide-line border-t border-line">
          {more.slice(0, 2).map((m) => (
            <li key={m.key}>
              <button
                type="button"
                onClick={m.onOpen}
                className="flex min-h-12 w-full items-center gap-2 px-4 py-2 text-left active:bg-surface-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-medium">{m.title}</span>
                  {m.meta && <span className="block truncate text-caption text-muted">{m.meta}</span>}
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {footer && <div className={cx(more.length > 0 ? 'mt-5' : 'mt-1')}>{footer}</div>}
    </Card>
  )
}

export interface LibrarySearch {
  value: string
  onChange: (v: string) => void
  placeholder: string
  label?: string
}

export interface LibraryChips<T extends string> {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  label: string
}

/**
 * Đầu trang thư viện, thứ tự cố định: tabs (nếu có) → ContinueCard → lối vào phụ → dải số liệu một hàng → thông báo →
 * ô tìm cạnh nút "Lọc (n)" → một hàng chip trạng thái (cuộn ngang, không xuống hai hàng) → tiêu đề danh sách.
 * Nút "Tạo … bằng AI" là hành động phụ ở tiêu đề danh sách, không bao giờ là nút chính.
 */
export function LibraryHeader<T extends string>({
  tabs,
  continueCard,
  entries,
  stats,
  notice,
  search,
  filter,
  chips,
  listTitle,
  listAction,
  listNote,
  testId = 'library-header',
}: {
  tabs?: ReactNode
  continueCard?: ReactNode
  /** Lối vào phụ của phòng (Lộ trình phát âm, Lịch sử, Viết tự do…), ngay dưới ContinueCard. */
  entries?: ReactNode
  stats?: StatStripItem[]
  notice?: ReactNode
  search?: LibrarySearch
  filter?: Omit<FilterBarProps, 'compact'>
  chips?: LibraryChips<T>
  listTitle?: ReactNode
  listAction?: ReactNode
  /** Dòng ghi chú dưới tiêu đề danh sách, ví dụ lý do nút tạo bằng AI đang khóa ("Cần mạng · Ngoại tuyến"). */
  listNote?: ReactNode
  testId?: string
}) {
  return (
    <div className="space-y-3" data-testid={testId} data-ui="library-header">
      {tabs}
      {continueCard}
      {entries}
      {stats && stats.length > 0 && <StatStrip items={stats} testId={`${testId}-stats`} />}
      {notice}
      {(search || filter) && (
        <div className="flex items-center gap-2">
          {search && (
            <label className="relative block min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={search.value}
                onChange={(e) => search.onChange(e.target.value)}
                placeholder={search.placeholder}
                aria-label={search.label ?? search.placeholder}
                className="h-11 w-full rounded-control border border-line border-b-line-control bg-surface-2 pl-9 pr-3 text-body-lg text-text outline-none placeholder:text-faint focus:border-b-2 focus:border-b-accent"
              />
            </label>
          )}
          {filter && <FilterBar {...filter} compact />}
        </div>
      )}
      {chips && (
        <HScroll label={chips.label}>
          {chips.options.map((o) => (
            <button
              key={o.value}
              type="button"
              aria-pressed={o.value === chips.value}
              onClick={() => chips.onChange(o.value)}
              className={cx(
                'min-h-11 shrink-0 rounded-full border px-3.5 text-body',
                o.value === chips.value
                  ? 'border-accent bg-accent/15 font-semibold text-accent'
                  : 'border-line text-muted',
              )}
            >
              {o.label}
            </button>
          ))}
        </HScroll>
      )}
      {listTitle && (
        <div>
          <div className="flex min-h-11 items-center justify-between gap-2">
            <h2 className="text-footnote font-semibold text-muted">{listTitle}</h2>
            {listAction}
          </div>
          {listNote && <p className="text-right text-caption text-muted">{listNote}</p>}
        </div>
      )}
    </div>
  )
}

export interface RowStatus {
  label: string
  tone?: 'success' | 'accent' | 'warning' | 'danger' | 'neutral'
}

/**
 * Một hàng bài luyện (dùng trong ListCard): trình độ + dòng phụ ở trên, tên bài, trạng thái bên phải chỉ khi
 * đã làm ("Tốt nhất 85%", "Đã xong 1/3 chặng"); bài chưa làm không ghi gì. Bài trên trình độ ghi "Trên trình độ".
 */
export function LibraryRow({
  title,
  cefr,
  above,
  meta,
  leading,
  status,
  to,
  onOpen,
  trailing,
  testId,
}: {
  title: string
  cefr?: Cefr
  above?: boolean
  meta?: string
  leading?: ReactNode
  status?: RowStatus | null
  to?: string
  onOpen?: () => void
  /** Nút phụ ở mép phải (yêu thích, xóa) — nằm ngoài vùng bấm mở bài. */
  trailing?: ReactNode
  testId?: string
}) {
  const lang = useApp((s) => s.lang)
  const body = (
    <>
      {leading}
      <span className="min-w-0 flex-1">
        {/* Cỡ chữ lớn: chip trình độ và "Trên trình độ" xuống hàng thay vì tràn khỏi màn 320 (PLAN UX 6.5) */}
        <span className="flex min-w-0 items-center gap-1.5 text-caption text-muted in-data-font-large:flex-wrap">
          {cefr && <Chip tone="accent">{cefr}</Chip>}
          {above && <Chip tone="warning">{LIBRARY_TEXT[lang].above}</Chip>}
          {meta && <span className="truncate">{meta}</span>}
        </span>
        <span className="mt-0.5 line-clamp-2 block font-medium leading-snug">{title}</span>
      </span>
      {status && (
        <Chip tone={status.tone ?? 'neutral'} className="self-center">
          {status.label}
        </Chip>
      )}
    </>
  )
  const cls = 'flex min-h-16 min-w-0 flex-1 items-start gap-3 px-4 py-2.5 text-left active:bg-surface-2'
  return (
    <div className="flex items-center" data-ui="library-row">
      {to ? (
        <Link to={to} className={cls} data-testid={testId}>
          {body}
        </Link>
      ) : (
        <button type="button" onClick={onOpen} className={cls} data-testid={testId}>
          {body}
        </button>
      )}
      {trailing && <div className="flex shrink-0 items-center pr-1">{trailing}</div>}
    </div>
  )
}
