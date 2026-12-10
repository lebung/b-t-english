// Hàng lọc của điện thoại (PLAN 2.7, cùng tên FilterBar với máy tính): một nút "Lọc: …" ghi điều kiện đang
// áp, nút bỏ lọc khi đang lọc, và Sheet chứa các ô lọc. Màn chỉ đưa ô lọc vào children; nút cuối Sheet
// ("Bỏ lọc", "Xem N kết quả") do hàng lọc dựng để mọi trang giống nhau.
import { Filter, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { filterLabel } from '@shared/library'
import { Button, Sheet } from './ui'

export interface FilterBarProps {
  /** Tiêu đề Sheet, ví dụ "Lọc lịch sử" */
  title: string
  /** Điều kiện đang áp, ví dụ "Đề chuẩn · Đạt"; bỏ trống khi không lọc */
  summary?: string
  active: boolean
  onClear: () => void
  /** Nhãn nút đóng Sheet, ví dụ "Xem 7 bài" */
  resultText?: string
  /** Dòng ghi chú dưới hàng lọc khi đang lọc */
  note?: ReactNode
  children: ReactNode
  testId?: string
  /**
   * Dáng gọn của thư viện (PLAN 4.6 điểm 2): chỉ một nút "Lọc (n)" đứng cạnh ô tìm; n là số điều kiện đang áp.
   * Nút "Bỏ lọc" nằm trong Sheet.
   */
  compact?: boolean
  count?: number
}

export function FilterBar({
  title,
  summary,
  active,
  onClear,
  resultText = 'Xem kết quả',
  note,
  children,
  testId,
  compact,
  count = 0,
}: FilterBarProps) {
  const [open, setOpen] = useState(false)
  const sheet = (
    <Sheet open={open} onClose={() => setOpen(false)} title={title}>
      <div className="space-y-4">
        {children}
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={onClear}>Bỏ lọc</Button>
          <Button variant="primary" onClick={() => setOpen(false)}>
            {resultText}
          </Button>
        </div>
        {note && <p className="text-caption text-muted">{note}</p>}
      </div>
    </Sheet>
  )
  if (compact)
    return (
      <>
        <Button
          icon={<Filter className="size-4" />}
          onClick={() => setOpen(true)}
          className="shrink-0"
          aria-haspopup="dialog"
          data-ui="filterbar"
          data-testid={testId}
        >
          {filterLabel(active ? count : 0)}
        </Button>
        {sheet}
      </>
    )
  return (
    <div className="space-y-1.5" data-ui="filterbar">
      <div className="flex items-center gap-2">
        <Button
          icon={<Filter className="size-4" />}
          onClick={() => setOpen(true)}
          className="min-w-0 flex-1 justify-start"
          aria-haspopup="dialog"
          data-testid={testId}
        >
          <span className="truncate">{active && summary ? `Lọc: ${summary}` : 'Lọc: mọi bài'}</span>
        </Button>
        {active && <Button variant="ghost" aria-label="Bỏ lọc" icon={<X className="size-4" />} onClick={onClear} />}
      </div>
      {active && note && <p className="px-1 text-caption text-muted">{note}</p>}
      {sheet}
    </div>
  )
}
