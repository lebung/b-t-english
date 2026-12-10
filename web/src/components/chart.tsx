// ChartAxis (PLAN 1.3, 4.5): phần dùng chung của mọi biểu đồ SVG tự vẽ trên điện thoại.
// Luật: SVG vẽ đúng 1:1 với điểm ảnh (width = bề rộng đo được, không co giãn bằng viewBox), nên chữ trong biểu đồ
// là cỡ hiển thị thật: vai trò caption (max(12px, 0.75rem), theo cỡ chữ người học chọn), màu --muted.
// Toán trục (vạch đẹp, ước bề rộng chữ, cách đặt nhãn) ở src/shared/chartAxis.ts, dùng chung với máy tính.
import { useEffect, useRef, useState, type SVGProps } from 'react'
import { CHART_FONT_PX, TILT_DEG, formatTick, type CategoryLayout } from '@shared/chartAxis'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

// Đo bề rộng phần tử bằng ResizeObserver để vẽ đúng điểm ảnh
export function useElementWidth<T extends HTMLElement>(fallback = 340) {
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

// Cỡ chữ biểu đồ thật (px) theo cỡ chữ người học: caption = max(12px, 0.75rem)
export function chartFontPx(): number {
  if (typeof document === 'undefined') return CHART_FONT_PX
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  return Math.max(CHART_FONT_PX, Math.round(root * 0.75 * 2) / 2)
}

// Màu dữ liệu thứ i (token --chart-1…8, lặp lại khi nhiều chuỗi hơn)
export const chartColor = (i: number) => `var(--chart-${(((i % 8) + 8) % 8) + 1})`

const TONE = {
  muted: 'fill-muted',
  text: 'fill-text',
  warning: 'fill-warning',
  accent: 'fill-accent',
} as const

export type ChartTone = keyof typeof TONE

// Chữ trong biểu đồ: cỡ caption, màu theo tone (mặc định muted)
export function ChartText({ tone = 'muted', className, ...rest }: SVGProps<SVGTextElement> & { tone?: ChartTone }) {
  return <text className={cx('text-caption', TONE[tone], className)} {...rest} />
}

// Trục tung: đường lưới và nhãn vạch, nhãn canh phải sát lề trái vùng vẽ (x0)
export function ChartYAxis({
  ticks,
  y,
  x0,
  x1,
  format = formatTick,
}: {
  ticks: number[]
  y: (v: number) => number
  x0: number
  x1: number
  format?: (v: number) => string
}) {
  return (
    <g>
      {ticks.map((t, i) => (
        <g key={`${t}-${i}`}>
          <line
            x1={x0}
            x2={x1}
            y1={y(t)}
            y2={y(t)}
            style={{ stroke: i === 0 ? 'var(--line-strong)' : 'var(--line)' }}
          />
          <ChartText x={x0 - 5} y={y(t)} dy="0.32em" textAnchor="end">
            {format(t)}
          </ChartText>
        </g>
      ))}
    </g>
  )
}

// Nhãn danh mục dưới trục hoành theo cách đặt đã chọn (một dòng, hai dòng hoặc xoay chéo)
export function ChartXLabels({
  layout,
  centers,
  y,
  fontPx = CHART_FONT_PX,
}: {
  layout: CategoryLayout
  centers: number[]
  y: number
  fontPx?: number
}) {
  const lineH = Math.round(fontPx * 1.25)
  return (
    <g>
      {layout.lines.map((lines, i) => {
        const x = centers[i] ?? 0
        const top = y + fontPx + 2
        if (layout.mode === 'tilt')
          return (
            <ChartText key={i} x={x} y={top} textAnchor="end" transform={`rotate(-${TILT_DEG} ${x} ${top})`}>
              {lines[0]}
            </ChartText>
          )
        return (
          <ChartText key={i} x={x} y={top} textAnchor="middle">
            {lines.map((l, j) => (
              <tspan key={j} x={x} dy={j === 0 ? 0 : lineH}>
                {l}
              </tspan>
            ))}
          </ChartText>
        )
      })}
    </g>
  )
}
