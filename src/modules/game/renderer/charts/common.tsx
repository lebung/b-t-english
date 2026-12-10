// Thành phần chung của biểu đồ SVG: độ rộng, tooltip, trạng thái rỗng, focus
import { BarChart3 } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

// Đo độ rộng phần tử bằng ResizeObserver để vẽ đúng pixel
export function useElementWidth<T extends HTMLElement>(fallback = 560) {
  const ref = useRef<T | null>(null)
  const [width, setWidth] = useState(fallback)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const w = Math.round(el.getBoundingClientRect().width)
      if (w > 0) setWidth(w)
    }
    update()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return { ref, width }
}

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
export function ChartEmpty({ text, height }: { text: ReactNode; height: number }) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-2 rounded-card border border-dashed border-line text-center text-body text-muted"
      style={{ height }}
    >
      <BarChart3 className="size-6 text-faint" aria-hidden />
      <span className="max-w-xs px-4">{text}</span>
    </div>
  )
}
