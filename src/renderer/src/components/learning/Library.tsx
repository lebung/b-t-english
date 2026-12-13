// Khuôn thư viện của các phòng kỹ năng (PLAN UX 4.5, mẫu 4.6 điểm 2), cùng tên với bản điện thoại:
// LibraryHeader xếp đúng thứ tự đầu trang → ContinueCard → lối vào phụ → dải số liệu một dòng → thông báo →
// tiêu đề danh sách → FilterBar; ContinueCard là bài dở hoặc 1–3 bài gợi ý hợp trình độ với đúng một nút chính
// (luật chọn bài: ./library); LibraryCard là một kiểu thẻ bài luyện cho mọi phòng (trình độ và dạng bài ở trên,
// tên, mô tả, chân thẻ thẳng hàng; trạng thái chỉ khi đã làm). "Tạo … bằng AI" luôn là nút phụ.
import { ChevronRight } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import type { Cefr } from '@shared/content'
import { useLang } from '@/lib/store'
import { Badge, Button, Card, CefrBadge, FilterBar, PageHeader, StretchedButton, cx } from '../ui'
import { LIBRARY_TEXT } from './libraryPick'
import { StatStrip, type StatStripItem } from './StatStrip'

export interface ContinueMore {
  key: string
  title: string
  meta?: string
  onOpen: () => void
}

/** Thẻ "Làm tiếp" / "Gợi ý cho bạn · A1" ở đầu thư viện: một bài chính với một nút chính, tối đa hai bài phụ. */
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
  /** Tối đa hai bài phụ, hiện thành liên kết dưới bài chính */
  more?: ContinueMore[]
  /** Nút phụ cuối thẻ (ví dụ "Kiểm tra cuối cấp") */
  footer?: ReactNode
  testId?: string
  actionTestId?: string
}) {
  const shown = more.slice(0, 2)
  return (
    <Card tone="accent" padding="sm" className="@container" data-testid={testId} data-ui="continue-card">
      {/* Khối chữ giữ ít nhất 16rem: thiếu chỗ thì nút chính xuống dưới, thẳng mép trái với chữ */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-64 flex-1">
          <p className="text-caption font-semibold text-accent">{label}</p>
          <h2 className="mt-0.5 line-clamp-2 text-body-lg font-semibold" data-testid={`${testId}-title`}>
            {title}
          </h2>
          {meta && <p className="mt-0.5 text-body text-muted">{meta}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {footer}
          <Button variant="primary" icon={icon} onClick={onAction} data-testid={actionTestId ?? `${testId}-action`}>
            {action}
          </Button>
        </div>
      </div>
      {shown.length > 0 && (
        <ul className="mt-3 grid gap-x-4 border-t border-accent/20 pt-2 @min-[640px]:grid-cols-2">
          {shown.map((m) => (
            <li key={m.key} className="min-w-0">
              <button
                type="button"
                onClick={m.onOpen}
                className="group -mx-2 flex w-[calc(100%+1rem)] min-w-0 items-center gap-2 rounded-control px-2 py-1.5 text-left transition-colors hover:bg-accent/10"
                data-testid={`${testId}-more`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-medium">{m.title}</span>
                  {m.meta && <span className="block truncate text-caption text-muted">{m.meta}</span>}
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted group-hover:text-text" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

type HeaderProps = ComponentProps<typeof PageHeader>
type FilterProps = ComponentProps<typeof FilterBar>

/**
 * Đầu trang thư viện, thứ tự cố định: thanh mục (nếu có) → PageHeader (chỉ nút phụ) → ContinueCard → lối vào phụ →
 * dải số liệu một dòng → thông báo → tiêu đề danh sách (kèm hành động phụ) → FilterBar. Danh sách đặt ngay sau.
 */
export function LibraryHeader({
  top,
  header,
  continueCard,
  entries,
  stats,
  statsActions,
  notice,
  listTitle,
  listAction,
  filter,
  testId = 'library-header',
}: {
  /** Thanh mục phía trên tiêu đề (SectionTabs của Hành trình) */
  top?: ReactNode
  header: HeaderProps
  continueCard?: ReactNode
  /** Lối vào phụ của phòng (Lộ trình phát âm, sách riêng…) */
  entries?: ReactNode
  /** 2–4 số, một dòng */
  stats?: StatStripItem[]
  statsActions?: ReactNode
  notice?: ReactNode
  listTitle?: ReactNode
  listAction?: ReactNode
  filter?: FilterProps
  testId?: string
}) {
  return (
    <div data-testid={testId} data-ui="library-header">
      {top}
      <PageHeader {...header} />
      <div className="mb-6 space-y-4 empty:hidden">
        {continueCard}
        {entries}
        {stats && stats.length > 0 && <StatStrip items={stats} actions={statsActions} testId={`${testId}-stats`} />}
        {notice}
      </div>
      {listTitle && (
        <div className="mb-3 flex min-h-10 items-center justify-between gap-3">
          <h2 className="text-body-lg font-semibold">{listTitle}</h2>
          {listAction}
        </div>
      )}
      {filter && <FilterBar {...filter} />}
    </div>
  )
}

export interface CardStatus {
  label: ReactNode
  tone?: 'success' | 'accent' | 'warning' | 'danger' | 'info' | 'neutral'
}

/**
 * Một thẻ bài luyện, chung cho mọi phòng: trình độ + dạng bài ở trên (nút phụ như yêu thích ở góc phải), tên bài,
 * mô tả hai dòng, chân thẻ dính đáy (thông số bên trái, trạng thái bên phải chỉ khi đã làm, ví dụ "Tốt nhất 85%").
 * Bài trên trình độ người học có nhãn "Trên trình độ". Thẻ chỉ đổi nền khi rê chuột, không nhô lên.
 * Cả thẻ bấm được qua nút tên bài (lớp phủ), không phải `role="button"` trên thẻ: nút yêu thích, xóa không lồng trong nút.
 */
export function LibraryCard({
  title,
  cefr,
  above,
  kind,
  description,
  meta,
  status,
  leading,
  trailing,
  onOpen,
  highlight,
  testId,
}: {
  title: ReactNode
  cefr?: Cefr
  above?: boolean
  /** Dạng bài / thể loại, ví dụ biểu tượng + "Nói đuổi" */
  kind?: ReactNode
  description?: ReactNode
  /** Thông số ở chân thẻ, ví dụ "~3 phút · 12 câu" */
  meta?: ReactNode
  status?: CardStatus | null
  /** Ảnh hoặc biểu tượng bên trái (hàng gọn) */
  leading?: ReactNode
  /** Nút phụ ở góc phải (yêu thích, xóa), nằm ngoài vùng bấm mở bài */
  trailing?: ReactNode
  onOpen: () => void
  /** Bài đang được gợi ý: nền nhấn nhạt */
  highlight?: boolean
  testId?: string
}) {
  const lang = useLang()
  return (
    <Card
      interactive
      padding="sm"
      tone={highlight ? 'accent' : undefined}
      className="relative flex h-full gap-4"
      data-ui="library-card"
      {...(testId ? { 'data-testid': testId } : {})}
    >
      {leading && <div className="shrink-0">{leading}</div>}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-h-7 items-center gap-2">
          {/* Một dòng: trình độ, nhãn "Trên trình độ" (chữ, không phải chip), dạng bài cắt bớt khi chật */}
          <div className="flex min-w-0 flex-1 items-center gap-2 text-caption text-muted">
            {cefr && <CefrBadge level={cefr} className="shrink-0" />}
            {above && <span className="shrink-0 font-medium text-warning">{LIBRARY_TEXT[lang].above}</span>}
            {kind && (
              <span className="min-w-0 truncate [&>svg]:mr-1 [&>svg]:inline [&>svg]:size-3.5 [&>svg]:align-[-2px]">
                {kind}
              </span>
            )}
          </div>
          {trailing && <div className="relative z-10 -my-1 -mr-1 flex shrink-0 items-center">{trailing}</div>}
        </div>
        <h3 className="mt-1 text-body-lg leading-snug font-semibold">
          <StretchedButton onClick={onOpen} className="block w-full">
            <span className="line-clamp-2">{title}</span>
          </StretchedButton>
        </h3>
        {description && <p className="mt-1 line-clamp-2 text-body text-muted">{description}</p>}
        {(meta || status) && (
          <div className="mt-auto flex items-center justify-between gap-2 pt-3">
            <span className={cx('min-w-0 truncate text-caption text-muted', !meta && 'invisible')}>{meta ?? '·'}</span>
            {status && (
              <Badge tone={status.tone ?? 'success'} className="shrink-0">
                {status.label}
              </Badge>
            )}
          </div>
        )}
      </div>
    </Card>
  )
}
