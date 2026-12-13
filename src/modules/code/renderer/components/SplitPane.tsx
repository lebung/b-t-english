// Hai cột cạnh nhau có vạch chia kéo được (bài tập Java, PLAN 5.3 / d-code-02). Mỗi cột tự cuộn, cả khung cao bằng
// khung cha. Vùng hẹp hơn `stackBelow` (cửa sổ phóng to chữ) thì thành hai tab, mỗi lúc một cột.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { SegmentedControl, cx } from '@/components/ui'

/** Khóa localStorage tỉ lệ cột trái (chỉ trên máy này, không đồng bộ): số 0–1 dạng chuỗi */
export const SPLIT_KEY = 'lq.code.exerciseSplit.v1'
export const SPLIT_DEFAULT = 0.4
const MIN = 0.25
const MAX = 0.65

const clamp = (v: number) => Math.min(MAX, Math.max(MIN, v))

/** Đọc tỉ lệ đã lưu; giá trị hỏng hoặc thiếu thì về mặc định 40/60 */
export function readSplit(raw: string | null): number {
  const v = raw === null ? NaN : Number.parseFloat(raw)
  return Number.isFinite(v) ? clamp(v) : SPLIT_DEFAULT
}

function loadSplit(): number {
  try {
    return readSplit(localStorage.getItem(SPLIT_KEY))
  } catch {
    return SPLIT_DEFAULT
  }
}

function saveSplit(v: number) {
  try {
    localStorage.setItem(SPLIT_KEY, v.toFixed(3))
  } catch {
    // Không lưu được thì lần sau về mặc định
  }
}

export function SplitPane<T extends string>({
  left,
  right,
  tabs,
  label,
  stackBelow = 720,
  active,
  onActive,
}: {
  left: ReactNode
  right: ReactNode
  /** Nhãn hai tab khi vùng hẹp: [cột trái, cột phải] */
  tabs: [{ value: T; label: ReactNode }, { value: T; label: ReactNode }]
  /** Tên vạch chia cho trình đọc màn hình */
  label: string
  stackBelow?: number
  /** Tab đang mở khi vùng hẹp */
  active: T
  onActive: (v: T) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [ratio, setRatio] = useState(loadSplit)
  const [narrow, setNarrow] = useState(false)
  const [dragging, setDragging] = useState(false)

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
      const next = e.key === 'Home' ? MIN : e.key === 'End' ? MAX : clamp(ratio + step)
      setRatio(next)
      saveSplit(next)
    }
  }

  if (narrow)
    return (
      <div ref={box} className="flex min-h-0 flex-1 flex-col gap-3" data-testid="code-split" data-split="tabs">
        <SegmentedControl<T> value={active} onChange={onActive} items={tabs} className="self-start" />
        <div className="flex min-h-0 flex-1 flex-col">{active === tabs[0].value ? left : right}</div>
      </div>
    )

  return (
    <div
      ref={box}
      className={cx('flex min-h-0 flex-1', dragging && 'cursor-col-resize select-none')}
      data-testid="code-split"
      data-split="columns"
    >
      <div className="flex min-h-0 min-w-0 flex-col" style={{ flex: `0 0 ${ratio * 100}%` }}>
        {left}
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={label}
        aria-valuemin={Math.round(MIN * 100)}
        aria-valuemax={Math.round(MAX * 100)}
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
          saveSplit(ratio)
        }}
        onDoubleClick={() => {
          setRatio(SPLIT_DEFAULT)
          saveSplit(SPLIT_DEFAULT)
        }}
        onKeyDown={onKey}
        data-testid="code-split-handle"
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
