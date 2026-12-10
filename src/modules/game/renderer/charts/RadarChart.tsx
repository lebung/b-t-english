// Biểu đồ radar: vòng cấp độ, vòng mục tiêu và hình dạng người học
import { motion } from 'framer-motion'
import { ChartText } from '@/components/ui'
import { ChartTooltip, useActiveIndex, useChartIds, useElementWidth } from './common'
import { polarPoint, radarPolygon } from './scale'

// Một trục của radar
export interface RadarAxis {
  key: string
  label: string
  value: number
  detail: string
}

export interface RadarChartProps {
  axes: RadarAxis[]
  rings: { label: string; value: number }[]
  targetRing?: number
  targetLabel?: string
  title: string
  size?: number
}

// Biểu đồ radar
export function RadarChart({ axes, rings, targetRing, targetLabel, title, size = 300 }: RadarChartProps) {
  const { titleId, descId } = useChartIds()
  const { ref, width } = useElementWidth<HTMLDivElement>(size)
  // Vẽ 1:1 theo bề rộng thật (tối đa size): chữ là cỡ hiển thị thật, không co theo khung
  const box = Math.max(200, Math.min(width, size))
  const { active, setActive, focusProps } = useActiveIndex(axes.length)
  const pad = 46
  const cx = box / 2
  const cy = box / 2
  const r = box / 2 - pad
  const n = axes.length
  const ringPolygon = (f: number) =>
    radarPolygon(
      Array.from({ length: n }, () => f),
      cx,
      cy,
      r,
    )
  const shape = radarPolygon(
    axes.map((a) => a.value),
    cx,
    cy,
    r,
  )
  const activeAxis = active !== null ? axes[active] : undefined
  const activePoint =
    active !== null && activeAxis ? polarPoint(cx, cy, r * Math.max(0.02, activeAxis.value), active, n) : null
  // Nhãn vòng nằm cạnh trục đầu (hướng lên): bỏ nhãn trùng điểm dữ liệu của trục đó, trừ vòng mục tiêu
  const topPointY = axes[0] ? polarPoint(cx, cy, r * Math.max(0.02, axes[0].value), 0, n).y : null
  // Nhãn vòng cách nhau ít nhất một dòng (16px): vòng mục tiêu luôn ghi, vòng khác chen thì bỏ
  const LINE = 16
  const ringLabels: { label: string; y: number; isTarget: boolean }[] = []
  const ringOrder = rings
    .map((ring, i) => ({ ...ring, i }))
    .sort((a, b) => Number(b.i === targetRing) - Number(a.i === targetRing))
  for (const { label, value: f, i } of ringOrder) {
    const y = cy - r * f
    const isTarget = i === targetRing
    if (!isTarget && topPointY !== null && Math.abs(y - topPointY) < 9) continue
    if (!isTarget && ringLabels.some((l) => Math.abs(l.y - y) < LINE)) continue
    ringLabels.push({ label, y, isTarget })
  }

  return (
    <div ref={ref} className="relative mx-auto w-full" style={{ maxWidth: size }}>
      <svg
        width={box}
        height={box}
        viewBox={`0 0 ${box} ${box}`}
        className="mx-auto block overflow-visible outline-none focus-visible:outline-2 focus-visible:outline-accent"
        role="img"
        aria-labelledby={`${titleId} ${descId}`}
        {...focusProps}
      >
        <title id={titleId}>{title}</title>
        <desc id={descId}>{axes.map((a) => `${a.label}: ${a.detail}`).join(', ')}</desc>
        {rings.map(({ label, value: f }, i) => {
          const isTarget = i === targetRing
          return (
            <g key={label}>
              <polygon
                points={ringPolygon(f)}
                fill="none"
                strokeWidth={isTarget ? 1.5 : 1}
                strokeDasharray={isTarget ? '5 4' : undefined}
                style={{ stroke: isTarget ? 'var(--warning)' : 'var(--line)' }}
              />
            </g>
          )
        })}
        {axes.map((a, i) => {
          const end = polarPoint(cx, cy, r, i, n)
          const lab = polarPoint(cx, cy, r + 22, i, n)
          const anchor = Math.abs(lab.x - cx) < 4 ? 'middle' : lab.x > cx ? 'start' : 'end'
          return (
            <g key={a.key} onMouseEnter={() => setActive(i)}>
              <line x1={cx} y1={cy} x2={end.x} y2={end.y} style={{ stroke: 'var(--line)' }} />
              <ChartText
                x={lab.x}
                y={lab.y}
                dy="0.32em"
                textAnchor={anchor}
                fontWeight={600}
                tone={active === i ? 'text' : 'muted'}
                style={{ cursor: 'default' }}
              >
                {a.label}
              </ChartText>
            </g>
          )
        })}
        <motion.polygon
          points={shape}
          strokeWidth={2}
          strokeLinejoin="round"
          style={{ stroke: 'var(--accent)', fill: 'color-mix(in srgb, var(--accent) 28%, transparent)' }}
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
        />
        {/* Nhãn vòng vẽ trên lớp tô dữ liệu, có viền nền để không bị màu tô che */}
        {ringLabels.map(({ label, y, isTarget }) => (
          <ChartText
            key={label}
            x={cx + 7}
            y={y}
            dy="0.32em"
            tone={isTarget ? 'warning' : 'muted'}
            style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3, strokeLinejoin: 'round' }}
          >
            {label}
            {isTarget && targetLabel ? ` · ${targetLabel}` : ''}
          </ChartText>
        ))}
        {axes.map((a, i) => {
          const p = polarPoint(cx, cy, r * Math.max(0.02, a.value), i, n)
          return (
            <circle
              key={a.key}
              cx={p.x}
              cy={p.y}
              r={active === i ? 6 : 4}
              strokeWidth={2}
              style={{ fill: 'var(--surface)', stroke: 'var(--accent)' }}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
            />
          )
        })}
      </svg>
      {activeAxis && activePoint && (
        <ChartTooltip x={activePoint.x + (width - box) / 2} y={activePoint.y} width={width}>
          <div className="text-muted">{activeAxis.label}</div>
          <div className="font-semibold text-text">{activeAxis.detail}</div>
        </ChartTooltip>
      )}
    </div>
  )
}
