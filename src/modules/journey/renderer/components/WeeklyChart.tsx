// Biểu đồ phút theo tuần (SVG tự vẽ)
import { motion } from 'framer-motion'
import type { DailyStat } from '@shared/types'
import { ChartText, useElementWidth } from '@/components/ui'
import { useFormat, useL } from '@/i18n'

// Cột phút học 7 ngày
export function WeeklyChart({ days, goal }: { days: DailyStat[]; goal: number }) {
  const L = useL()
  const fmt = useFormat()
  // Vẽ 1:1 theo bề rộng thật: chữ trục là caption 12px ở mọi cỡ cửa sổ
  const { ref, width: W } = useElementWidth<HTMLDivElement>(280)
  const H = 132
  const pad = { top: 18, bottom: 24, left: 4, right: 4 }
  const max = Math.max(goal, ...days.map((d) => d.minutes), 10)
  const innerH = H - pad.top - pad.bottom
  const slot = (W - pad.left - pad.right) / Math.max(1, days.length)
  const barW = Math.min(32, slot * 0.56)
  const y = (v: number) => pad.top + innerH - (v / max) * innerH
  const total = Math.round(days.reduce((n, d) => n + d.minutes, 0))
  const hit = days.filter((d) => d.minutes >= goal).length
  return (
    <div ref={ref}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
        <div className="font-display text-subtitle font-semibold tabular-nums">
          {fmt.number(total)}{' '}
          <span className="text-body font-normal text-muted">
            {L('min in the last 7 days', 'phút trong 7 ngày qua')}
          </span>
        </div>
        <div className="text-caption text-faint">
          {L(`${hit}/7 days on the ${goal}-min goal`, `${hit}/7 ngày đạt mục tiêu ${goal}p`)}
        </div>
      </div>
      <svg
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        className="block"
        role="img"
        aria-label={L('Minutes studied in the last 7 days', 'Số phút học 7 ngày qua')}
      >
        <line
          x1={pad.left}
          x2={W - pad.right}
          y1={y(goal)}
          y2={y(goal)}
          className="stroke-accent/50"
          strokeDasharray="4 4"
          strokeWidth={1}
        >
          <title>{L(`goal ${goal}m`, `mục tiêu ${goal}p`)}</title>
        </line>
        {days.map((d, i) => {
          const x = pad.left + slot * i + (slot - barW) / 2
          const h = Math.max(2, (d.minutes / max) * innerH)
          const isToday = i === days.length - 1
          const reached = d.minutes >= goal
          return (
            <g key={d.date}>
              <title>{`${fmt.date(d.date, { weekday: 'short', day: 'numeric', month: 'short' })}: ${Math.round(d.minutes)} ${L('min', 'phút')}`}</title>
              <rect x={x} y={pad.top} width={barW} height={innerH} rx={6} className="fill-surface-3/60" />
              <motion.rect
                x={x}
                width={barW}
                rx={6}
                initial={{ y: pad.top + innerH, height: 0 }}
                animate={{ y: pad.top + innerH - h, height: h }}
                transition={{ duration: 0.6, delay: i * 0.04, ease: 'easeOut' }}
                style={{ fill: reached ? 'var(--accent)' : 'color-mix(in oklab, var(--accent) 45%, transparent)' }}
              />
              <ChartText
                x={x + barW / 2}
                y={H - 7}
                textAnchor="middle"
                tone={isToday ? 'text' : 'muted'}
                className={isToday ? 'font-bold' : undefined}
              >
                {fmt.date(d.date, { weekday: 'narrow' })}
              </ChartText>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
