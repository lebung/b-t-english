// Thành phần chung của biểu đồ SVG: độ rộng, tooltip, trạng thái rỗng, focus
import { BarChart3 } from 'lucide-react'
import { useCallback, useId, useState, type KeyboardEvent, type ReactNode } from 'react'

// Đo bề rộng phần tử: dùng chung với ChartAxis của thư viện
export { useElementWidth } from '@/components/ui'

// Trạng thái hover/focus theo chỉ số, điều hướng bằng phím mũi tên
export function useActiveIndex(count: number) {
  const [active, setActive] = useState<number | null>(null)
  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!count) return
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault()
        setActive((a) => (a === null ? 0 : Math.min(count - 1, a + 1)))
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        setActive((a) => (a === null ? count - 1 : Math.max(0, a - 1)))
      } else if (e.key === 'Home') setActive(0)
      else if (e.key === 'End') setActive(count - 1)
      else if (e.key === 'Escape') setActive(null)
    },
    [count],
  )
  return {
    active,
    setActive,
    focusProps: {
      tabIndex: count ? 0 : -1,
      onKeyDown,
      onBlur: () => setActive(null),
      onMouseLeave: () => setActive(null),
    },
  }
}

// Id cho <title>/<desc> để trình đọc màn hình đọc biểu đồ
export function useChartIds() {
  const id = useId()
  return { titleId: `${id}-t`, descId: `${id}-d` }
}

// Tooltip đặt trên biểu đồ (x, y tính bằng px)
export function ChartTooltip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  // Giữ tooltip trong biểu đồ theo chiều ngang
  const left = Math.max(70, Math.min(width - 70, x))
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-control border border-line-strong bg-surface-2/95 px-2.5 py-1.5 text-caption whitespace-nowrap shadow-card"
      style={{ left, top: Math.max(0, y - 8) }}
    >
      {children}
    </div>
  )
}

// Khung trạng thái rỗng của biểu đồ
// Biểu đồ chưa có dữ liệu (PLAN UX 3.7): giữ đường nền của trục để thấy chỗ số liệu sẽ hiện, kèm một câu giải thích
export function ChartEmpty({ text, height }: { text: ReactNode; height: number }) {
  return (
    <div
      className="relative flex flex-col items-center justify-center gap-2 overflow-hidden rounded-card border border-dashed border-line text-center text-body text-muted"
      style={{ height }}
      data-testid="chart-empty"
    >
      <div className="pointer-events-none absolute inset-x-4 inset-y-6 flex flex-col justify-between" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={i === 3 ? 'border-t border-line-strong' : 'border-t border-dashed border-line'} />
        ))}
      </div>
      <BarChart3 className="relative size-6 text-faint" aria-hidden />
      <span className="relative max-w-xs rounded-control bg-surface px-4">{text}</span>
    </div>
  )
}
