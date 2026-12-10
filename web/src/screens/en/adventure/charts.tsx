// Biểu đồ SVG nhỏ cho Phiêu lưu/Thống kê trên điện thoại: radar, đường, cột ngang, bản đồ nhiệt
import { useState } from 'react'
import { cx } from '../../../components/ui'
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
  const S = 280
  const c = S / 2
  const R = 92
  const n = Math.max(3, axes.length)
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="mx-auto block w-full max-w-[18rem]" role="img" aria-label={title}>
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
          <text x={c + 3} y={c - R * r.value + 3} fontSize={8} style={{ fill: 'var(--faint)' }}>
            {r.label}
          </text>
        </g>
      ))}
      {axes.map((a, i) => {
        const p = polarPoint(c, c, R, i, n)
        const l = polarPoint(c, c, R + 22, i, n)
        return (
          <g key={a.key}>
            <line x1={c} y1={c} x2={p.x} y2={p.y} strokeWidth={1} style={{ stroke: 'var(--line)' }} />
            <text
              x={l.x}
              y={l.y}
              fontSize={11}
              textAnchor={Math.abs(l.x - c) < 4 ? 'middle' : l.x > c ? 'start' : 'end'}
              dominantBaseline="middle"
              style={{ fill: 'var(--muted)' }}
            >
              {a.label}
            </text>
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
  if (!data.length) return <p className="py-6 text-center text-sm text-muted">{empty}</p>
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
      <div className="mt-1 flex justify-between font-mono text-caption text-faint">
        <span>min {format(Math.min(...data.map((d) => d.value)))}</span>
        <span>max {format(Math.max(...data.map((d) => d.value)))}</span>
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
  if (max <= 0) return <p className="py-6 text-center text-sm text-muted">{empty}</p>
  return (
    <ul className="space-y-2.5">
      {data.map((d) => (
        <li key={d.key}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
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
  const cell = 13
  const gap = 3
  const left = 18
  const top = 12
  const W = left + cols.length * (cell + gap)
  const H = top + 7 * (cell + gap)
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={title}>
        {cols.map((col, ci) => {
          const first = col.find((c) => c.date.endsWith('-01'))
          return first || ci === 0 ? (
            <text key={`m${ci}`} x={left + ci * (cell + gap)} y={8} fontSize={8} style={{ fill: 'var(--faint)' }}>
              T{Number((first ?? col[0])?.date.slice(5, 7))}
            </text>
          ) : null
        })}
        {[0, 2, 4].map((d) => (
          <text key={d} x={0} y={top + d * (cell + gap) + 10} fontSize={8} style={{ fill: 'var(--faint)' }}>
            {WEEKDAYS[d]}
          </text>
        ))}
        {cols.map((col, ci) =>
          col.map((c) =>
            c.future ? null : (
              <rect
                key={c.date}
                x={left + ci * (cell + gap)}
                y={top + c.weekday * (cell + gap)}
                width={cell}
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
        <span className={cx('min-h-5', !picked && 'text-faint')}>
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
