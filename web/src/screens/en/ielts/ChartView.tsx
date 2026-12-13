// Hình Task 1 Academic vẽ bằng SVG cho màn hình hẹp (cùng cách vẽ với ChartView của máy tính): cột, cột nhóm/chồng,
// đường, tròn, bảng, quy trình, bản đồ trước/sau và hình ghép nhiều panel.
// Biểu đồ vẽ 1:1 theo bề rộng đo được (ChartAxis): chữ trục ≥ 12px theo cỡ chữ người học, vạch trục là bội của một bước đẹp
// nên nhãn luôn đúng giá trị (đề bài phải đọc được số liệu thì mới làm bài được).
import {
  TILT_DEG,
  axisLabelWidth,
  axisTicks,
  estimateTextWidth,
  layoutCategoryLabels,
  wrapLabel,
} from '@shared/chartAxis'
import { IELTS_MAP_COLORS } from '@shared/ieltsMapColors'
import { ChartXLabels, ChartYAxis, chartColor, chartFontPx, useElementWidth } from '../../../components/chart'
import type { ReactNode } from 'react'
import type { ChartSpec } from '../../../lib/en-produce/ielts'

type Series = { name: string; values: number[] }
interface Spec extends ChartSpec {
  unit?: string
  notes?: string
  x_axis?: { label?: string; categories?: string[] }
  y_axis?: { label?: string; min?: number; max?: number }
  series?: Series[]
  rows?: (string | number)[][]
  steps?: { id: string; label: string }[]
  snapshots?: {
    label: string
    features: { label: string; shape: string; x: number; y: number; w?: number; h?: number }[]
  }[]
  panels?: Spec[]
}

const PAD = { r: 6, t: 10 }

// Chú thích các chuỗi (HTML)
function Legend({ series }: { series: Series[] }) {
  if (series.length < 2) return null
  return (
    <div className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1 text-caption">
      {series.map((s, i) => (
        <span key={s.name} className="inline-flex items-center gap-1">
          <span className="size-2.5 shrink-0 rounded-control" style={{ background: chartColor(i) }} />
          {s.name}
        </span>
      ))}
    </div>
  )
}

// Nhãn hai trục (HTML dưới hình, không xoay chữ)
function AxisNote({ s }: { s: Spec }) {
  const parts = [s.y_axis?.label && `Trục dọc: ${s.y_axis.label}`, s.x_axis?.label && `Trục ngang: ${s.x_axis.label}`]
  const text = parts.filter(Boolean).join(' · ')
  return text ? <p className="text-center text-caption text-muted">{text}</p> : null
}

interface Frame {
  width: number
  left: number
  step: number
  plotH: number
  y: (v: number) => number
  center: (i: number) => number
}

// Khung hệ trục chung của biểu đồ cột và đường: đo bề rộng, chọn vạch, đặt nhãn danh mục
function Cartesian({ s, dataMax, children }: { s: Spec; dataMax: number; children: (f: Frame) => ReactNode }) {
  const { ref, width } = useElementWidth<HTMLDivElement>(340)
  const fontPx = chartFontPx()
  const cats = s.x_axis?.categories ?? []
  const ticks = axisTicks(Math.max(s.y_axis?.max ?? 0, dataMax), { min: s.y_axis?.min ?? 0, maxTicks: 7 })
  const lo = ticks[0] ?? 0
  const top = ticks[ticks.length - 1] ?? 1
  let left = axisLabelWidth(ticks, fontPx)
  let step = Math.max(1, width - left - PAD.r) / Math.max(1, cats.length)
  let labels = layoutCategoryLabels(cats, step, fontPx)
  // Nhãn xoay chéo mọc sang trái: lề trái đủ cho nhãn đầu tiên (không bị cắt ở mép khung)
  if (labels.mode === 'tilt') {
    const reach = estimateTextWidth(cats[0] ?? '', fontPx) * Math.cos((TILT_DEG * Math.PI) / 180) + 4
    left = Math.max(left, Math.ceil(reach - step / 2))
    step = Math.max(1, width - left - PAD.r) / Math.max(1, cats.length)
    labels = layoutCategoryLabels(cats, step, fontPx)
  }
  const plotH = Math.round(Math.min(220, Math.max(150, width * 0.5)))
  const height = PAD.t + plotH + labels.height
  const y = (v: number) => PAD.t + plotH - ((v - lo) / (top - lo || 1)) * plotH
  const center = (i: number) => left + step * (i + 0.5)
  return (
    <div ref={ref}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block"
        role="img"
        aria-label={s.title}
      >
        <ChartYAxis ticks={ticks} y={y} x0={left} x1={width - PAD.r} />
        {children({ width, left, step, plotH, y, center })}
        <ChartXLabels layout={labels} centers={cats.map((_, i) => center(i))} y={PAD.t + plotH} fontPx={fontPx} />
      </svg>
    </div>
  )
}

// Biểu đồ cột (thường, nhóm, chồng)
function Bars({ s }: { s: Spec }) {
  const cats = s.x_axis?.categories ?? []
  const series = s.series ?? []
  const stacked = s.kind === 'stacked_bar'
  const dataMax = Math.max(
    0,
    ...cats.map((_, i) =>
      stacked
        ? series.reduce((a, x) => a + (x.values[i] ?? 0), 0)
        : Math.max(0, ...series.map((x) => x.values[i] ?? 0)),
    ),
  )
  return (
    <>
      <Cartesian s={s} dataMax={dataMax}>
        {({ left, step, y }) => {
          const bw = stacked ? step * 0.6 : (step * 0.78) / Math.max(1, series.length)
          return cats.map((_, i) => {
            let acc = 0
            return series.map((x, j) => {
              const v = x.values[i] ?? 0
              const x0 = stacked ? left + step * i + (step - bw) / 2 : left + step * i + step * 0.11 + bw * j
              const yTop = y(acc + v)
              const yBase = y(acc)
              if (stacked) acc += v
              return (
                <rect
                  key={`${i}-${j}`}
                  x={x0}
                  y={yTop}
                  width={Math.max(1, bw - 1)}
                  height={Math.max(0, yBase - yTop)}
                  style={{ fill: chartColor(j) }}
                >
                  <title>{`${x.name}, ${cats[i]}: ${v}`}</title>
                </rect>
              )
            })
          })
        }}
      </Cartesian>
      <Legend series={series} />
      <AxisNote s={s} />
    </>
  )
}

// Biểu đồ đường
function Lines({ s }: { s: Spec }) {
  const cats = s.x_axis?.categories ?? []
  const series = s.series ?? []
  const dataMax = Math.max(0, ...series.flatMap((x) => x.values))
  return (
    <>
      <Cartesian s={s} dataMax={dataMax}>
        {({ y, center }) =>
          series.map((x, j) => (
            <g key={x.name}>
              <polyline
                fill="none"
                style={{ stroke: chartColor(j) }}
                strokeWidth={2}
                points={x.values.map((v, i) => `${center(i)},${y(v)}`).join(' ')}
              />
              {x.values.map((v, i) => (
                <circle key={i} cx={center(i)} cy={y(v)} r={3.5} style={{ fill: chartColor(j) }}>
                  <title>{`${x.name}, ${cats[i]}: ${v}`}</title>
                </circle>
              ))}
            </g>
          ))
        }
      </Cartesian>
      <Legend series={series} />
      <AxisNote s={s} />
    </>
  )
}

// Một hình tròn kèm bảng giá trị (HTML) của từng phần
function OnePie({ title, cats, values, pct }: { title?: string; cats: string[]; values: number[]; pct: string }) {
  const total = values.reduce((a, b) => a + b, 0) || 1
  let angle = -Math.PI / 2
  const r = 80
  const c = 84
  return (
    <figure className="flex min-w-0 flex-col items-center gap-2">
      {title && <figcaption className="text-body font-semibold">{title}</figcaption>}
      <svg width={168} height={168} viewBox="0 0 168 168" className="block shrink-0" role="img" aria-label={title}>
        {values.map((v, i) => {
          const a0 = angle
          const a1 = angle + (v / total) * Math.PI * 2
          angle = a1
          const large = a1 - a0 > Math.PI ? 1 : 0
          const p0 = `${c + r * Math.cos(a0)},${c + r * Math.sin(a0)}`
          const p1 = `${c + r * Math.cos(a1)},${c + r * Math.sin(a1)}`
          return (
            <path
              key={i}
              d={`M${c},${c} L${p0} A${r},${r} 0 ${large} 1 ${p1} Z`}
              style={{ fill: chartColor(i), stroke: 'var(--surface)' }}
              strokeWidth={1.5}
            >
              <title>{`${cats[i]}: ${v}${pct}`}</title>
            </path>
          )
        })}
      </svg>
      <ul className="grid w-full max-w-xs gap-1 text-caption">
        {cats.map((k, i) => (
          <li key={`${k}-${i}`} className="flex items-center gap-2">
            <span className="size-3 shrink-0 rounded-control" style={{ background: chartColor(i) }} />
            <span className="min-w-0 flex-1">{k}</span>
            <span className="tabular-nums">
              {values[i]}
              {pct}
            </span>
          </li>
        ))}
      </ul>
    </figure>
  )
}

// Biểu đồ tròn: mỗi chuỗi (năm, nhóm) một hình
function Pie({ s }: { s: Spec }) {
  const cats = s.x_axis?.categories ?? []
  const series = s.series ?? []
  const pct = s.unit?.includes('%') ? '%' : ''
  return (
    <div className={series.length > 1 ? 'grid gap-5' : ''}>
      {series.map((x) => (
        <OnePie key={x.name} title={series.length > 1 ? x.name : undefined} cats={cats} values={x.values} pct={pct} />
      ))}
    </div>
  )
}

// Bảng số liệu (cuộn ngang nếu rộng)
function Table({ s }: { s: Spec }) {
  const [head, ...rows] = s.rows ?? []
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full min-w-max border-collapse text-caption">
        <thead>
          <tr>
            {head?.map((h, i) => (
              <th key={i} className="border border-line bg-surface-2 px-2 py-1 text-left">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className="border border-line px-2 py-1">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Sơ đồ quy trình
function Process({ s }: { s: Spec }) {
  return (
    <ol className="mx-auto max-w-md space-y-1 text-body">
      {s.steps?.map((st, i) => (
        <li key={st.id}>
          <div className="rounded-control border border-line bg-surface-2 px-3 py-2">
            <span className="mr-2 font-semibold text-accent">{i + 1}</span>
            {st.label}
          </div>
          {i < (s.steps?.length ?? 0) - 1 && <div className="text-center text-faint">↓</div>}
        </li>
      ))}
    </ol>
  )
}

// Màu nền cố định của bản đồ (như bản đồ in, giống nhau ở hai giao diện): src/shared/ieltsMapColors.ts
const MAP_FILL = IELTS_MAP_COLORS.fill
const MAP_INK = IELTS_MAP_COLORS.ink

// Một bản đồ: vẽ 1:1 theo bề rộng; tên vừa ô thì ghi trong ô, không vừa thì ghi số và liệt kê dưới hình
function OneMap({ snap }: { snap: NonNullable<Spec['snapshots']>[number] }) {
  const { ref, width } = useElementWidth<HTMLDivElement>(300)
  const fontPx = chartFontPx()
  const lineH = Math.round(fontPx * 1.2)
  const k = width / 100
  const inside = snap.features.map((f) => {
    const w = (f.w ?? 6) * k - 6
    const h = (f.h ?? 6) * k
    const lines = wrapLabel(f.label, w, fontPx, Math.max(1, Math.floor((h - 2) / lineH)))
    return lines && estimateTextWidth(lines[0] ?? '', fontPx) <= w ? lines : null
  })
  let n = 0
  const nums = inside.map((l) => (l ? 0 : ++n))
  return (
    <figure className="min-w-0">
      <div ref={ref}>
        <svg
          width={width}
          height={width}
          viewBox={`0 0 ${width} ${width}`}
          className="block rounded-control border border-line"
          style={{ background: IELTS_MAP_COLORS.paper }}
          role="img"
          aria-label={snap.label}
        >
          {snap.features.map((f, i) => (
            <rect
              key={i}
              x={f.x * k}
              y={f.y * k}
              width={(f.w ?? 6) * k}
              height={(f.h ?? 6) * k}
              fill={MAP_FILL[f.shape] ?? IELTS_MAP_COLORS.other}
              stroke={IELTS_MAP_COLORS.stroke}
              strokeWidth={0.75}
            >
              <title>{f.label}</title>
            </rect>
          ))}
          {/* Chữ vẽ sau mọi hình để không bị hình khác (cầu, đường) che; dải dài và thấp (sông, đường) ghi từ mép trái */}
          {snap.features.map((f, i) => {
            const x = f.x * k
            const y = f.y * k
            const w = (f.w ?? 6) * k
            const h = (f.h ?? 6) * k
            const lines = inside[i]
            const strip = w > h * 4
            const tx = strip ? x + 8 : x + w / 2
            if (lines)
              return (
                <text
                  key={i}
                  x={tx}
                  y={y + h / 2 - ((lines.length - 1) * lineH) / 2}
                  dominantBaseline="middle"
                  textAnchor={strip ? 'start' : 'middle'}
                  className="text-caption"
                  fill={MAP_INK}
                >
                  {lines.map((l, j) => (
                    <tspan key={j} x={tx} dy={j === 0 ? 0 : lineH}>
                      {l}
                    </tspan>
                  ))}
                </text>
              )
            return (
              <g key={i}>
                <circle cx={x + w / 2} cy={y + h / 2} r={9} fill={IELTS_MAP_COLORS.paper} stroke={MAP_INK} strokeWidth={1} />
                <text
                  x={x + w / 2}
                  y={y + h / 2}
                  dominantBaseline="central"
                  textAnchor="middle"
                  className="text-caption font-semibold"
                  fill={MAP_INK}
                >
                  {nums[i]}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
      <figcaption className="mt-1 text-center text-caption font-medium">{snap.label}</figcaption>
      {n > 0 && (
        <ol className="mt-1 grid gap-0.5 text-caption text-muted">
          {snap.features.map((f, i) =>
            nums[i] ? (
              <li key={i} className="flex gap-1.5">
                <span className="w-4 shrink-0 text-right font-semibold text-text tabular-nums">{nums[i]}</span>
                <span>{f.label}</span>
              </li>
            ) : null,
          )}
        </ol>
      )}
    </figure>
  )
}

// Bản đồ trước/sau
function Maps({ s }: { s: Spec }) {
  return (
    <div className="grid gap-3">
      {s.snapshots?.map((snap) => (
        <OneMap key={snap.label} snap={snap} />
      ))}
    </div>
  )
}

// Chọn kiểu vẽ theo loại biểu đồ
export function ChartView({ chart }: { chart: ChartSpec }) {
  const s = chart as Spec
  const body =
    s.kind === 'mixed' ? (
      <div className="space-y-5">
        {s.panels?.map((p, i) => (
          <ChartView key={i} chart={p} />
        ))}
      </div>
    ) : s.kind === 'line' ? (
      <Lines s={s} />
    ) : s.kind === 'pie' ? (
      <Pie s={s} />
    ) : s.kind === 'table' ? (
      <Table s={s} />
    ) : s.kind === 'process' ? (
      <Process s={s} />
    ) : s.kind === 'map' ? (
      <Maps s={s} />
    ) : (
      <Bars s={s} />
    )
  return (
    <figure className="space-y-1" data-testid="ielts-chart">
      {s.title && <figcaption className="text-center text-body font-semibold">{s.title}</figcaption>}
      {s.unit && s.kind !== 'table' && <div className="text-center text-caption text-muted">{s.unit}</div>}
      {body}
      {s.notes && <p className="text-center text-caption text-muted">{s.notes}</p>}
    </figure>
  )
}
