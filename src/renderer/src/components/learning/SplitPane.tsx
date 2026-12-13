// Hai cột cạnh nhau có vạch chia kéo được (PLAN 5.3 bài tập Java, 5.6 IELTS Reading/Writing). Mỗi cột tự cuộn, cả
// khung cao bằng khung cha. Vùng hẹp hơn `stackBelow` (cửa sổ phóng to chữ) thì thành hai tab, mỗi lúc một cột.
// Tỉ lệ cột trái lưu ở máy (localStorage, khóa riêng từng màn, không đồng bộ): ←/→ đổi 2%, nhấp đúp về mặc định.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { SegmentedControl, cx } from '../ui'

/** Giới hạn tỉ lệ cột trái mặc định */
export const SPLIT_MIN = 0.25
export const SPLIT_MAX = 0.65

/** Đọc tỉ lệ đã lưu (số 0–1 dạng chuỗi); hỏng hoặc thiếu thì về `fallback`, luôn kẹp trong [min, max] */
export function readSplitRatio(raw: string | null, fallback: number, min = SPLIT_MIN, max = SPLIT_MAX): number {
  const v = raw === null ? NaN : Number.parseFloat(raw)
  return Math.min(max, Math.max(min, Number.isFinite(v) ? v : fallback))
}

function load(key: string, fallback: number, min: number, max: number): number {
  try {
    return readSplitRatio(localStorage.getItem(key), fallback, min, max)
  } catch {
    return fallback
  }
}

function save(key: string, v: number) {
  try {
    localStorage.setItem(key, v.toFixed(3))
  } catch {
    // Không lưu được thì lần sau về mặc định
  }
}

export function SplitPane<T extends string>({
  left,
  right,
  tabs,
  label,
  storageKey,
  defaultRatio,
  min = SPLIT_MIN,
  max = SPLIT_MAX,
  stackBelow = 720,
  active,
  onActive,
  testId = 'split',
}: {
  left: ReactNode
  right: ReactNode
  /** Nhãn hai tab khi vùng hẹp: [cột trái, cột phải] */
  tabs: [{ value: T; label: ReactNode }, { value: T; label: ReactNode }]
  /** Tên vạch chia cho trình đọc màn hình */
  label: string
  /** Khóa localStorage của tỉ lệ (chỉ trên máy) */
  storageKey: string
  defaultRatio: number
  min?: number
  max?: number
  stackBelow?: number
  /** Tab đang mở khi vùng hẹp */
  active: T
  onActive: (v: T) => void
  /** Mã kiểm thử của khung; vạch chia là `${testId}-handle` */
  testId?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const [ratio, setRatio] = useState(() => load(storageKey, defaultRatio, min, max))
  const [narrow, setNarrow] = useState(false)
  const [dragging, setDragging] = useState(false)
  const clamp = (v: number) => Math.min(max, Math.max(min, v))

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => e && setNarrow(e.contentRect.width < stackBelow))
    ro.observe(el)
    return () => ro.disconnect()
  }, [stackBelow])

  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = box.current?.getBoundingClientRect()
    if (!r || r.width === 0) return
    setRatio(clamp((e.clientX - r.left) / r.width))
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowLeft' ? -0.02 : e.key === 'ArrowRight' ? 0.02 : 0
    if (e.key === 'Home' || e.key === 'End' || step) {
      e.preventDefault()
      const next = e.key === 'Home' ? min : e.key === 'End' ? max : clamp(ratio + step)
      setRatio(next)
      save(storageKey, next)
    }
  }

  if (narrow)
    return (
      <div ref={box} className="flex min-h-0 flex-1 flex-col gap-3" data-testid={testId} data-split="tabs">
        <SegmentedControl<T> value={active} onChange={onActive} items={tabs} className="self-start" />
        <div className="flex min-h-0 flex-1 flex-col">{active === tabs[0].value ? left : right}</div>
      </div>
    )

  return (
    <div
      ref={box}
      className={cx('flex min-h-0 flex-1', dragging && 'cursor-col-resize select-none')}
      data-testid={testId}
      data-split="columns"
    >
      <div className="flex min-h-0 min-w-0 flex-col" style={{ flex: `0 0 ${ratio * 100}%` }}>
        {left}
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={label}
        aria-valuemin={Math.round(min * 100)}
        aria-valuemax={Math.round(max * 100)}
        aria-valuenow={Math.round(ratio * 100)}
        tabIndex={0}
        className="group flex w-4 shrink-0 cursor-col-resize justify-center outline-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          setDragging(true)
        }}
        onPointerMove={(e) => dragging && fromPointer(e)}
        onPointerUp={() => {
          setDragging(false)
          save(storageKey, ratio)
        }}
        onDoubleClick={() => {
          setRatio(defaultRatio)
          save(storageKey, defaultRatio)
        }}
        onKeyDown={onKey}
        data-testid={`${testId}-handle`}
      >
        <span
          className={cx(
            'h-full w-px transition-colors group-hover:bg-accent group-focus-visible:w-0.5 group-focus-visible:bg-accent',
            dragging ? 'bg-accent' : 'bg-line',
          )}
        />
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">{right}</div>
    </div>
  )
}
