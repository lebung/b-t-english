// Hình Task 1 Academic vẽ bằng SVG cho màn hình hẹp (port ChartView của desktop): cột, cột nhóm/chồng,
// đường, tròn, bảng, quy trình, bản đồ trước/sau và hình ghép nhiều panel
import type { ChartSpec } from '../../../lib/en-produce/ielts'

// Màu dữ liệu của các chuỗi (đọc được trên cả nền sáng và tối)
const COLORS = ['#3b82f6', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16']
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

// Khung nhỏ để chữ trong SVG không bị thu quá bé trên điện thoại
const W = 360
const H = 240
const PAD = { l: 36, r: 8, t: 10, b: 52 }

const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1))

// Chú thích các chuỗi (HTML để chữ rõ)
function Legend({ series }: { series: Series[] }) {
  if (series.length < 2) return null
  return (
    <div className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1 text-caption">
      {series.map((s, i) => (
        <span key={s.name} className="inline-flex items-center gap-1">
          <span className="size-2.5 shrink-0 rounded-control" style={{ background: COLORS[i % COLORS.length] }} />
          {s.name}
        </span>
      ))}
    </div>
  )
}

// Trục tung và lưới
function Axes({ max }: { max: number }) {
  const ticks = 4
  return (
    <g fontSize="10" fill="currentColor">
      {Array.from({ length: ticks + 1 }, (_, i) => {
        const v = (max / ticks) * i
        const y = H - PAD.b - ((H - PAD.t - PAD.b) * i) / ticks
        return (
          <g key={i}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y} y2={y} stroke="currentColor" opacity={0.12} />
            <text x={PAD.l - 3} y={y + 3} textAnchor="end" opacity={0.7}>
              {fmt(v)}
            </text>
          </g>
        )
      })}
    </g>
  )
}

// Nhãn danh mục: nhiều nhãn thì xoay chéo cho khỏi chồng nhau
function CategoryLabels({ cats }: { cats: string[] }) {
  const step = (W - PAD.l - PAD.r) / Math.max(1, cats.length)
  const tilt = cats.length > 5 || cats.some((c) => c.length > 10)
  return (
    <g fontSize="9.5" fill="currentColor">
      {cats.map((c, i) => {
        const x = PAD.l + step * (i + 0.5)
        const y = H - PAD.b + 12
        const label = c.length > 18 ? `${c.slice(0, 17)}…` : c
        return tilt ? (
          <text key={`${c}-${i}`} x={x} y={y} textAnchor="end" transform={`rotate(-35 ${x} ${y})`}>
            {label}
          </text>
        ) : (
          <text key={`${c}-${i}`} x={x} y={y} textAnchor="middle">
            {label}
          </text>
        )
      })}
    </g>
  )
}

// Nhãn trục (HTML dưới hình)
function AxisNote({ s }: { s: Spec }) {
  const parts = [s.y_axis?.label && `Trục dọc: ${s.y_axis.label}`, s.x_axis?.label && `Trục ngang: ${s.x_axis.label}`]
  const text = parts.filter(Boolean).join(' · ')
  return text ? <p className="text-center text-caption text-faint">{text}</p> : null
}

// Biểu đồ cột (thường, nhóm, chồng)
function Bars({ s }: { s: Spec }) {
  const cats = s.x_axis?.categories ?? []
  const series = s.series ?? []
  const stacked = s.kind === 'stacked_bar'
  const max =
    s.y_axis?.max ??
    Math.max(
      1,
      ...cats.map((_, i) =>
        stacked ? series.reduce((a, x) => a + (x.values[i] ?? 0), 0) : Math.max(...series.map((x) => x.values[i] ?? 0)),
      ),
    )
  const ph = H - PAD.t - PAD.b
  const step = (W - PAD.l - PAD.r) / Math.max(1, cats.length)
  const bw = stacked ? step * 0.6 : (step * 0.8) / Math.max(1, series.length)
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full text-text" role="img" aria-label={s.title}>
        <Axes max={max} />
        {cats.map((_, i) => {
          let acc = 0
          return series.map((x, j) => {
            const v = x.values[i] ?? 0
            const h = (v / max) * ph
            const xPos = stacked ? PAD.l + step * i + (step - bw) / 2 : PAD.l + step * i + step * 0.1 + bw * j
            const y = H - PAD.b - h - (stacked ? (acc / max) * ph : 0)
            acc += v
            return (
              <rect
                key={`${i}-${j}`}
                x={xPos}
                y={y}
                width={Math.max(1, bw - 1)}
                height={Math.max(0, h)}
                fill={COLORS[j % COLORS.length]}
              >
                <title>{`${x.name}: ${v}`}</title>
              </rect>
            )
          })
        })}
        <CategoryLabels cats={cats} />
      </svg>
      <Legend series={series} />
      <AxisNote s={s} />
    </>
  )
}

// Biểu đồ đường
function Lines({ s }: { s: Spec }) {
  const cats = s.x_axis?.categories ?? []
  const series = s.series ?? []
  const max = s.y_axis?.max ?? Math.max(1, ...series.flatMap((x) => x.values))
  const ph = H - PAD.t - PAD.b
  const step = (W - PAD.l - PAD.r) / Math.max(1, cats.length)
  const at = (i: number, v: number) => ({ x: PAD.l + step * (i + 0.5), y: H - PAD.b - (v / max) * ph })
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full text-text" role="img" aria-label={s.title}>
        <Axes max={max} />
        {series.map((x, j) => (
          <g key={x.name}>
            <polyline
              fill="none"
              stroke={COLORS[j % COLORS.length]}
              strokeWidth={2}
              points={x.values.map((v, i) => `${at(i, v).x},${at(i, v).y}`).join(' ')}
            />
            {x.values.map((v, i) => (
              <circle key={i} cx={at(i, v).x} cy={at(i, v).y} r={2.5} fill={COLORS[j % COLORS.length]}>
                <title>{`${x.name}, ${cats[i]}: ${v}`}</title>
              </circle>
            ))}
          </g>
        ))}
        <CategoryLabels cats={cats} />
      </svg>
      <Legend series={series} />
      <AxisNote s={s} />
    </>
  )
}

// Biểu đồ tròn, chú thích HTML bên dưới
function Pie({ s }: { s: Spec }) {
  const cats = s.x_axis?.categories ?? []
  const values = s.series?.[0]?.values ?? []
  const total = values.reduce((a, b) => a + b, 0) || 1
  let angle = -Math.PI / 2
  const r = 90
  const c = { x: 100, y: 100 }
  const pct = s.unit?.includes('%') ? '%' : ''
  return (
    <div>
      <svg viewBox="0 0 200 200" className="mx-auto w-full max-w-[14rem]" role="img" aria-label={s.title}>
        {values.map((v, i) => {
          const a0 = angle
          const a1 = angle + (v / total) * Math.PI * 2
          angle = a1
          const large = a1 - a0 > Math.PI ? 1 : 0
          const p0 = `${c.x + r * Math.cos(a0)},${c.y + r * Math.sin(a0)}`
          const p1 = `${c.x + r * Math.cos(a1)},${c.y + r * Math.sin(a1)}`
          return (
            <path
              key={i}
              d={`M${c.x},${c.y} L${p0} A${r},${r} 0 ${large} 1 ${p1} Z`}
              fill={COLORS[i % COLORS.length]}
              className="stroke-surface"
              strokeWidth={1}
            >
              <title>{`${cats[i]}: ${v}`}</title>
            </path>
          )
        })}
      </svg>
      <ul className="mt-2 grid grid-cols-1 gap-1 text-caption">
        {cats.map((k, i) => (
          <li key={`${k}-${i}`} className="flex items-center gap-2">
            <span className="size-3 shrink-0 rounded-control" style={{ background: COLORS[i % COLORS.length] }} />
            <span className="min-w-0 flex-1">{k}</span>
            <span className="font-mono">
              {values[i]}
              {pct}
            </span>
          </li>
        ))}
      </ul>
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
    <ol className="mx-auto max-w-md space-y-1 text-sm">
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

const FILL: Record<string, string> = { river: '#93c5fd', road: '#d4d4d8', tree: '#86efac' }

// Bản đồ trước/sau (nền sáng cố định như bản đồ in)
function Maps({ s }: { s: Spec }) {
  return (
    <div className="grid gap-3">
      {s.snapshots?.map((snap) => (
        <figure key={snap.label}>
          <svg
            viewBox="0 0 100 100"
            className="w-full rounded-control border border-line bg-white text-slate-800"
            role="img"
            aria-label={snap.label}
          >
            {snap.features.map((f, i) => (
              <g key={i}>
                <rect
                  x={f.x}
                  y={f.y}
                  width={f.w ?? 6}
                  height={f.h ?? 6}
                  fill={FILL[f.shape] ?? '#fde68a'}
                  stroke="#475569"
                  strokeWidth={0.2}
                />
                <text
                  x={f.x + (f.w ?? 6) / 2}
                  y={f.y + (f.h ?? 6) / 2}
                  fontSize="3"
                  fill="currentColor"
                  textAnchor="middle"
                  dominantBaseline="middle"
                >
                  {f.label}
                </text>
              </g>
            ))}
          </svg>
          <figcaption className="mt-1 text-center text-caption font-medium">{snap.label}</figcaption>
        </figure>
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
      {s.title && <figcaption className="text-center text-sm font-semibold">{s.title}</figcaption>}
      {s.unit && s.kind !== 'table' && <div className="text-center text-caption text-muted">{s.unit}</div>}
      {body}
      {s.notes && <p className="text-center text-caption text-muted">{s.notes}</p>}
    </figure>
  )
}
