// Biểu đồ SVG nhỏ cho Phiêu lưu/Thống kê trên điện thoại: radar, đường, cột ngang, bản đồ nhiệt
import { useState } from 'react'
import { estimateTextWidth } from '@shared/chartAxis'
import { ChartText, chartFontPx, useElementWidth } from '../../../components/chart'
import { linePath, polarPoint, radarPolygon, type HeatCell, type Point } from '../../../lib/en-path/adventure-meta'

// Radar các kỹ năng: vòng CEFR, vòng mục tiêu, đa giác giá trị
export function RadarChart({
  axes,
  rings,
  targetRing,
  title,
}: {
  axes: { key: string; label: string; value: number }[]
  rings: { label: string; value: number }[]
  targetRing?: number
  title: string
}) {
  // Vẽ 1:1 theo bề rộng thật (tối đa 288px): chữ là caption thật theo cỡ chữ người học
  const { ref, width } = useElementWidth<HTMLDivElement>(288)
  const fp = chartFontPx()
  const S = Math.max(220, Math.min(width, 340))
  const c = S / 2
  const longest = Math.max(...axes.map((a) => estimateTextWidth(a.label, fp)), 0)
  const R = Math.max(56, Math.min(c - fp * 2, c - longest - 16))
  const n = Math.max(3, axes.length)
  // Nhãn vòng nằm cạnh trục đầu: bỏ nhãn trùng điểm dữ liệu trục đó, trừ vòng mục tiêu
  const topY = axes[0] ? polarPoint(c, c, R * Math.max(0, Math.min(1, axes[0].value)), 0, n).y : null
  // Nhãn vòng cách nhau ít nhất một dòng chữ: vòng mục tiêu luôn ghi, vòng khác bỏ nếu chật hoặc trùng điểm dữ liệu
  const ringShown = new Set<number>()
  const taken: number[] = []
  const order = rings.map((_, i) => i).sort((a, b) => (a === targetRing ? -1 : b === targetRing ? 1 : 0))
  for (const i of order) {
    const ry = c - R * (rings[i]?.value ?? 0)
    const free = taken.every((t) => Math.abs(t - ry) >= fp * 1.15)
    const clearOfPoint = topY === null || Math.abs(ry - topY) >= fp
    if (i === targetRing || (free && clearOfPoint)) {
      ringShown.add(i)
      taken.push(ry)
    }
  }
  return (
    <div ref={ref}>
      <svg
        width={S}
        height={S}
        viewBox={`0 0 ${S} ${S}`}
        className="mx-auto block overflow-visible"
        role="img"
        aria-label={title}
      >
        {rings.map((r, i) => (
          <g key={r.label}>
            <polygon
              points={radarPolygon(
                Array.from({ length: n }, () => r.value),
                c,
                c,
                R,
              )}
              fill="none"
              strokeWidth={i === targetRing ? 1.6 : 1}
              strokeDasharray={i === targetRing ? '4 4' : undefined}
              style={{ stroke: i === targetRing ? 'var(--success)' : 'var(--line)' }}
            />
            {ringShown.has(i) && (
              <ChartText
                x={c + 6}
                y={c - R * r.value}
                dy="0.32em"
                tone={i === targetRing ? 'text' : 'muted'}
                style={{ paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3, strokeLinejoin: 'round' }}
              >
                {r.label}
              </ChartText>
            )}
          </g>
        ))}
        {axes.map((a, i) => {
          const p = polarPoint(c, c, R, i, n)
          const l = polarPoint(c, c, R + 12, i, n)
          return (
            <g key={a.key}>
              <line x1={c} y1={c} x2={p.x} y2={p.y} strokeWidth={1} style={{ stroke: 'var(--line)' }} />
              <ChartText
                x={l.x}
                y={l.y}
                dy="0.32em"
                textAnchor={Math.abs(l.x - c) < 4 ? 'middle' : l.x > c ? 'start' : 'end'}
              >
                {a.label}
              </ChartText>
            </g>
          )
        })}
        {axes.length >= 3 && (
          <polygon
            points={radarPolygon(
              axes.map((a) => a.value),
              c,
              c,
              R,
            )}
            strokeWidth={2}
            style={{ fill: 'color-mix(in srgb, var(--accent) 25%, transparent)', stroke: 'var(--accent)' }}
          />
        )}
        {axes.map((a, i) => {
          const p = polarPoint(c, c, R * Math.max(0, Math.min(1, a.value)), i, n)
          return <circle key={a.key} cx={p.x} cy={p.y} r={3} style={{ fill: 'var(--accent)' }} />
        })}
      </svg>
    </div>
  )
}

// Biểu đồ đường; bấm điểm để xem giá trị
export function LineChart({
  data,
  domain,
  format = (v) => String(v),
  empty,
  title,
}: {
  data: { key: string; label: string; value: number }[]
  domain?: [number, number]
  format?: (v: number) => string
  empty: string
  title: string
}) {
  const [active, setActive] = useState<number | null>(null)
  if (!data.length) return <p className="py-6 text-center text-body text-muted">{empty}</p>
  // Một điểm chưa thành xu hướng: ghi giá trị thay vì vẽ một chấm lẻ trong khung trống
  const only = data.length === 1 ? data[0] : undefined
  if (only)
    return (
      <p className="py-4 text-center text-body text-muted">
        {only.label}: <span className="font-mono font-semibold text-text">{format(only.value)}</span>. Thêm một lần nữa
        để thấy xu hướng.
      </p>
    )
  const W = 320
  const H = 120
  const pad = 8
  const lo = domain?.[0] ?? Math.min(...data.map((d) => d.value))
  const hiRaw = domain?.[1] ?? Math.max(...data.map((d) => d.value))
  const hi = hiRaw === lo ? lo + 1 : hiRaw
  const pts: Point[] = data.map((d, i) => ({
    x: data.length === 1 ? W / 2 : pad + (i * (W - 2 * pad)) / (data.length - 1),
    y: H - pad - ((d.value - lo) / (hi - lo)) * (H - 2 * pad),
  }))
  const shown = active !== null ? data[active] : data[data.length - 1]
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-caption">
        <span className="text-muted">{shown?.label}</span>
        <span className="font-mono font-semibold">{shown ? format(shown.value) : ''}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={title}>
        <line x1={0} x2={W} y1={H - pad} y2={H - pad} strokeWidth={1} style={{ stroke: 'var(--line-strong)' }} />
        <path d={linePath(pts)} fill="none" strokeWidth={2} style={{ stroke: 'var(--accent)' }} />
        {pts.map((p, i) => (
          <g key={data[i]?.key ?? i} onClick={() => setActive(i)} className="cursor-pointer">
            <circle cx={p.x} cy={p.y} r={12} fill="transparent" />
            <circle cx={p.x} cy={p.y} r={active === i ? 4.5 : 3} style={{ fill: 'var(--accent)' }} />
          </g>
        ))}
      </svg>
      <div className="mt-1 flex justify-between font-mono text-caption text-muted">
        <span>thấp nhất {format(Math.min(...data.map((d) => d.value)))}</span>
        <span>cao nhất {format(Math.max(...data.map((d) => d.value)))}</span>
      </div>
    </div>
  )
}

// Cột ngang (thời gian theo kỹ năng)
export function HBarChart({
  data,
  format,
  empty,
}: {
  data: { key: string; label: string; value: number; sub?: string }[]
  format: (v: number) => string
  empty: string
}) {
  const max = Math.max(0, ...data.map((d) => d.value))
  if (max <= 0) return <p className="py-6 text-center text-body text-muted">{empty}</p>
  return (
    <ul className="space-y-2.5">
      {data.map((d) => (
        <li key={d.key}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-body">
            <span>{d.label}</span>
            <span className="font-mono text-caption text-muted">
              {format(d.value)}
              {d.sub ? ` · ${d.sub}` : ''}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-3">
            <div className="h-full rounded-full bg-accent" style={{ width: `${(d.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

const HEAT_FILL = [
  'var(--surface-3)',
  'color-mix(in srgb, var(--accent) 30%, var(--surface-3))',
  'color-mix(in srgb, var(--accent) 55%, var(--surface-3))',
  'color-mix(in srgb, var(--accent) 80%, var(--surface-3))',
  'var(--accent)',
]

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

// Lịch học kiểu bản đồ nhiệt: cột là tuần, hàng là thứ; chạm một ô để xem số liệu
export function Heatmap({ cols, title }: { cols: HeatCell[][]; title: string }) {
  const [picked, setPicked] = useState<HeatCell | null>(null)
  // Vẽ 1:1 theo bề rộng thật: ô giãn ngang lấp đủ thẻ, nhãn tháng/thứ là caption thật
  const { ref, width } = useElementWidth<HTMLDivElement>(320)
  const fp = chartFontPx()
  const gap = 3
  const left = Math.ceil(Math.max(...WEEKDAYS.map((w) => estimateTextWidth(w, fp)))) + 10
  const top = Math.ceil(fp * 1.4)
  const step = Math.max(8, (width - left) / Math.max(1, cols.length))
  const cellW = step - gap
  const cell = Math.min(cellW, 20)
  const rowStep = cell + gap
  const W = width
  const H = top + 7 * rowStep
  let lastMonthX = -Infinity
  return (
    <div ref={ref}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block" role="img" aria-label={title}>
        {cols.map((col, ci) => {
          const first = col.find((c) => c.date.endsWith('-01'))
          if (!first && ci !== 0) return null
          const x = left + ci * step
          const label = `thg ${Number((first ?? col[0])?.date.slice(5, 7))}`
          // Bỏ nhãn tháng nếu đè nhãn trước (tuần đầu là cuối tháng trước)
          if (x < lastMonthX + 6) return null
          lastMonthX = x + estimateTextWidth(label, fp)
          return (
            <ChartText key={`m${ci}`} x={x} y={top - fp * 0.45}>
              {label}
            </ChartText>
          )
        })}
        {[0, 2, 4, 6].map((d) => (
          <ChartText key={d} x={left - 6} y={top + d * rowStep + cell / 2} dy="0.32em" textAnchor="end">
            {WEEKDAYS[d]}
          </ChartText>
        ))}
        {cols.map((col, ci) =>
          col.map((c) =>
            c.future ? null : (
              <rect
                key={c.date}
                x={left + ci * step}
                y={top + c.weekday * rowStep}
                width={cellW}
                height={cell}
                rx={2.5}
                className="cursor-pointer"
                onClick={() => setPicked(c)}
                strokeWidth={picked?.date === c.date ? 1.5 : 0}
                style={{ fill: HEAT_FILL[c.level] ?? HEAT_FILL[0], stroke: 'var(--text)' }}
              >
                <title>{`${c.date}: ${Math.round(c.minutes)} phút · ${c.xp} XP`}</title>
              </rect>
            ),
          ),
        )}
      </svg>
      <div className="mt-2 flex items-center justify-between gap-2 text-caption text-muted">
        <span className="min-h-5">
          {picked
            ? `${picked.date.slice(8)}/${picked.date.slice(5, 7)}: ${Math.round(picked.minutes)} phút · ${picked.xp} XP`
            : 'Chạm một ô để xem ngày đó'}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          Ít
          {HEAT_FILL.map((f) => (
            <span key={f} className="inline-block size-2.5 rounded-control" style={{ background: f }} />
          ))}
          Nhiều
        </span>
      </div>
    </div>
  )
}
