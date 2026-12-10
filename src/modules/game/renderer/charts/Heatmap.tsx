// Bản đồ nhiệt lịch: mỗi cột một tuần, 5 mức theo mục tiêu ngày
import { useState } from 'react'
import { estimateTextWidth } from '@shared/chartAxis'
import { ChartText } from '@/components/ui'
import { ChartTooltip, useChartIds, useElementWidth } from './common'
import { monthStarts, type HeatCell } from './heatmapData'

export interface HeatmapProps {
  cols: HeatCell[][]
  title: string
  description: string
  weekdayLabels: string[]
  monthLabel: (date: string) => string
  tooltip: (cell: HeatCell) => { title: string; body: string }
  legend: { less: string; more: string }
}

// Màu từng mức, trộn màu nhấn vào màu ô trống
export const HEAT_FILLS = [
  'var(--surface-3)',
  'color-mix(in oklab, var(--accent) 30%, var(--surface-3))',
  'color-mix(in oklab, var(--accent) 55%, var(--surface-3))',
  'color-mix(in oklab, var(--accent) 80%, var(--surface-3))',
  'var(--accent-2)',
]

const TOP = 20

// Bản đồ nhiệt theo tuần
export function Heatmap({ cols, title, description, weekdayLabels, monthLabel, tooltip, legend }: HeatmapProps) {
  const { ref, width } = useElementWidth<HTMLDivElement>()
  const { titleId, descId } = useChartIds()
  const [hover, setHover] = useState<{ w: number; d: number } | null>(null)
  const gap = 3
  // Lề trái đủ cho nhãn thứ dài nhất (12px); ô giãn ngang để lưới lấp đủ thẻ, cao tối đa 24px
  const LEFT = Math.max(...weekdayLabels.map((l) => estimateTextWidth(l)), 12) + 10
  const cellW = Math.max(9, Math.min(60, Math.floor((width - LEFT) / Math.max(1, cols.length)) - gap))
  const cell = Math.min(cellW, 24)
  const step = cellW + gap
  const rowStep = cell + gap
  const gridW = cols.length * step
  const height = TOP + 7 * rowStep
  const months = monthStarts(cols)
  const hovered = hover ? cols[hover.w]?.[hover.d] : undefined
  const tip = hovered && !hovered.future ? tooltip(hovered) : null

  return (
    <div ref={ref} className="relative w-full">
      <svg
        width={Math.max(LEFT + gridW, 0)}
        height={height}
        role="img"
        aria-labelledby={`${titleId} ${descId}`}
        className="block"
        onMouseLeave={() => setHover(null)}
      >
        <title id={titleId}>{title}</title>
        <desc id={descId}>{description}</desc>
        {months.map((m) => (
          <ChartText key={m.date} x={LEFT + m.index * step} y={13}>
            {monthLabel(m.date)}
          </ChartText>
        ))}
        {weekdayLabels.map((label, d) =>
          d % 2 === 0 ? (
            <ChartText key={label + d} x={LEFT - 6} y={TOP + d * rowStep + cell / 2} dy="0.32em" textAnchor="end">
              {label}
            </ChartText>
          ) : null,
        )}
        {cols.map((col, w) =>
          col.map((c, d) => (
            <rect
              key={c.date}
              x={LEFT + w * step}
              y={TOP + d * rowStep}
              width={cellW}
              height={cell}
              rx={Math.min(4, cell / 4)}
              style={{
                fill: c.future ? 'transparent' : (HEAT_FILLS[c.level] ?? HEAT_FILLS[0]),
                stroke:
                  hover && hover.w === w && hover.d === d ? 'var(--text)' : c.future ? 'var(--line)' : 'transparent',
                strokeWidth: 1.2,
              }}
              opacity={c.future ? 0.5 : 1}
              onMouseEnter={() => setHover({ w, d })}
            />
          )),
        )}
      </svg>
      {tip && hover && (
        <ChartTooltip
          x={LEFT + hover.w * step + cellW / 2}
          y={TOP + hover.d * rowStep}
          width={Math.max(width, LEFT + gridW)}
        >
          <div className="text-muted">{tip.title}</div>
          <div className="font-semibold text-text">{tip.body}</div>
        </ChartTooltip>
      )}
      <div
        className="mt-2 flex items-center justify-end gap-1.5 text-caption text-muted"
        style={{ maxWidth: Math.max(LEFT + gridW, 0) }}
        aria-hidden
      >
        <span>{legend.less}</span>
        {HEAT_FILLS.map((f) => (
          <span key={f} className="inline-block size-3 rounded-control" style={{ background: f }} />
        ))}
        <span>{legend.more}</span>
      </div>
    </div>
  )
}
