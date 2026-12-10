// Vẽ hình Task 1 Academic từ chart spec của bộ đề bằng SVG thuần
import type { ChartSpec } from '../../contract'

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

const W = 640
const H = 320
const PAD = { l: 48, r: 12, t: 12, b: 64 }

// Chú thích các chuỗi
function Legend({ series }: { series: Series[] }) {
  if (series.length < 2) return null
  return (
    <div className="mt-1 flex flex-wrap justify-center gap-3 text-caption">
      {series.map((s, i) => (
        <span key={s.name} className="inline-flex items-center gap-1">
          <span className="size-2.5 rounded-control" style={{ background: COLORS[i % COLORS.length] }} />
          {s.name}
        </span>
      ))}
    </div>
  )
}

// Trục toạ độ
function Axes({ max, label }: { max: number; label?: string }) {
  const ticks = 5
  return (
    <g fontSize="10" fill="currentColor">
      {Array.from({ length: ticks + 1 }, (_, i) => {
        const v = (max / ticks) * i
        const y = H - PAD.b - ((H - PAD.t - PAD.b) * i) / ticks
        return (
          <g key={i}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y} y2={y} stroke="currentColor" opacity={0.12} />
            <text x={PAD.l - 4} y={y + 3} textAnchor="end" opacity={0.7}>
              {Number.isInteger(v) ? v : v.toFixed(1)}
            </text>
          </g>
        )
      })}
      {label && (
        <text x={10} y={H / 2} transform={`rotate(-90 10 ${H / 2})`} textAnchor="middle" opacity={0.7}>
          {label}
        </text>
      )}
    </g>
  )
}

// Nhãn danh mục dưới trục
function CategoryLabels({ cats }: { cats: string[] }) {
  const step = (W - PAD.l - PAD.r) / cats.length
  return (
    <g fontSize="10" fill="currentColor">
      {cats.map((c, i) => (
        <text key={c} x={PAD.l + step * (i + 0.5)} y={H - PAD.b + 14} textAnchor="middle">
          {c.length > 16 ? (
            <>
              <tspan x={PAD.l + step * (i + 0.5)}>
                {c.slice(0, c.lastIndexOf(' ', 16) > 0 ? c.lastIndexOf(' ', 16) : 16)}
              </tspan>
              <tspan x={PAD.l + step * (i + 0.5)} dy="12">
                {c.slice(c.lastIndexOf(' ', 16) > 0 ? c.lastIndexOf(' ', 16) + 1 : 16)}
              </tspan>
            </>
          ) : (
            c
          )}
        </text>
      ))}
    </g>
  )
}

// Biểu đồ cột
function Bars({ s }: { s: Spec }) {
  const cats = s.x_axis?.categories ?? []
  const series = s.series ?? []
  const stacked = s.kind === 'stacked_bar'
  const max =
    s.y_axis?.max ??
    Math.max(
      ...cats.map((_, i) =>
        stacked ? series.reduce((a, x) => a + (x.values[i] ?? 0), 0) : Math.max(...series.map((x) => x.values[i] ?? 0)),
      ),
    )
  const ph = H - PAD.t - PAD.b
  const step = (W - PAD.l - PAD.r) / Math.max(1, cats.length)
  const bw = stacked ? step * 0.6 : (step * 0.75) / Math.max(1, series.length)
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full text-text" role="img" aria-label={s.title}>
        <Axes max={max} label={s.y_axis?.label} />
        {cats.map((_, i) => {
          let acc = 0
          return series.map((x, j) => {
            const v = x.values[i] ?? 0
            const h = (v / max) * ph
            const xPos = stacked ? PAD.l + step * i + (step - bw) / 2 : PAD.l + step * i + step * 0.125 + bw * j
            const y = H - PAD.b - h - (stacked ? (acc / max) * ph : 0)
            acc += v
            return (
              <rect
                key={`${i}-${j}`}
                x={xPos}
                y={y}
                width={bw - 1}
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
    </>
  )
}

// Biểu đồ đường
function Lines({ s }: { s: Spec }) {
  const cats = s.x_axis?.categories ?? []
  const series = s.series ?? []
  const max = s.y_axis?.max ?? Math.max(...series.flatMap((x) => x.values))
  const ph = H - PAD.t - PAD.b
  const step = (W - PAD.l - PAD.r) / Math.max(1, cats.length)
  const pt = (i: number, v: number) => `${PAD.l + step * (i + 0.5)},${H - PAD.b - (v / max) * ph}`
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full text-text" role="img" aria-label={s.title}>
        <Axes max={max} label={s.y_axis?.label} />
        {series.map((x, j) => (
          <g key={x.name}>
            <polyline
              fill="none"
              stroke={COLORS[j % COLORS.length]}
              strokeWidth={2}
              points={x.values.map((v, i) => pt(i, v)).join(' ')}
            />
            {x.values.map((v, i) => {
              const [cx, cy] = pt(i, v).split(',')
              return (
                <circle key={i} cx={cx} cy={cy} r={3} fill={COLORS[j % COLORS.length]}>
                  <title>{`${x.name}, ${cats[i]}: ${v}`}</title>
                </circle>
              )
            })}
          </g>
        ))}
        <CategoryLabels cats={cats} />
      </svg>
      <Legend series={series} />
    </>
  )
}

// Biểu đồ tròn
function Pie({ s }: { s: Spec }) {
  const cats = s.x_axis?.categories ?? []
  const values = s.series?.[0]?.values ?? []
  const total = values.reduce((a, b) => a + b, 0) || 1
  let angle = -Math.PI / 2
  const r = 110
  const c = { x: 150, y: 130 }
  return (
    <svg viewBox="0 0 520 260" className="mx-auto w-full max-w-xl text-text" role="img" aria-label={s.title}>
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
            stroke="white"
          >
            <title>{`${cats[i]}: ${v}`}</title>
          </path>
        )
      })}
      <g fontSize="12" fill="currentColor">
        {cats.map((k, i) => (
          <g key={k} transform={`translate(290 ${30 + i * 22})`}>
            <rect width={12} height={12} fill={COLORS[i % COLORS.length]} />
            <text x={18} y={10}>
              {k} – {values[i]}
              {s.unit?.includes('%') ? '%' : ''}
            </text>
          </g>
        ))}
      </g>
    </svg>
  )
}

// Bảng số liệu
function Table({ s }: { s: Spec }) {
  const [head, ...rows] = s.rows ?? []
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-body">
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

// Bản đồ trước/sau
function Maps({ s }: { s: Spec }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {s.snapshots?.map((snap) => (
        <figure key={snap.label}>
          <svg
            viewBox="0 0 100 100"
            className="w-full rounded-control border border-line bg-white text-slate-800"
            role="img"
            aria-label={snap.label}
          >
            {snap.features.map((f, i) => {
              const fill =
                f.shape === 'river'
                  ? '#93c5fd'
                  : f.shape === 'road'
                    ? '#d4d4d8'
                    : f.shape === 'tree'
                      ? '#86efac'
                      : '#fde68a'
              return (
                <g key={i}>
                  <rect
                    x={f.x}
                    y={f.y}
                    width={f.w ?? 6}
                    height={f.h ?? 6}
                    fill={fill}
                    stroke="#475569"
                    strokeWidth={0.2}
                  />
                  <text
                    x={f.x + (f.w ?? 6) / 2}
                    y={f.y + (f.h ?? 6) / 2}
                    fontSize="2.6"
                    textAnchor="middle"
                    dominantBaseline="middle"
                  >
                    {f.label}
                  </text>
                </g>
              )
            })}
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
      <div className="space-y-4">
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
