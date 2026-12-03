// Toán biểu đồ thuần: tick đẹp, scale tuyến tính/band, dựng path

export interface Point {
  x: number
  y: number
}

// Bước "đẹp" (1, 2, 2.5, 5 × 10^n) chia range thành ~targetTicks đoạn
export function niceStep(range: number, targetTicks = 4): number {
  if (!Number.isFinite(range) || range <= 0) return 1
  const raw = range / Math.max(1, targetTicks)
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const norm = raw / mag
  const nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10
  return nice * mag
}

// Làm tròn nhiễu số thực (0.30000000000000004 → 0.3)
const clean = (n: number) => Math.round(n * 1e9) / 1e9

// Tick bao phủ [min, max]; miền phẳng vẫn có ít nhất hai tick
export function niceTicks(min: number, max: number, targetTicks = 4): number[] {
  let lo = Number.isFinite(min) ? min : 0
  let hi = Number.isFinite(max) ? max : 0
  if (lo > hi) [lo, hi] = [hi, lo]
  if (lo === hi) {
    if (hi === 0) hi = 1
    else if (lo > 0) lo = 0
    else hi = 0
  }
  const step = niceStep(hi - lo, targetTicks)
  const start = Math.floor(clean(lo / step)) * step
  const end = Math.ceil(clean(hi / step)) * step
  const ticks: number[] = []
  for (let v = start; v <= end + step / 2; v += step) ticks.push(clean(v))
  return ticks
}

// Miền [tick đầu, tick cuối] cho dữ liệu
export function niceDomain(min: number, max: number, targetTicks = 4): [number, number] {
  const t = niceTicks(min, max, targetTicks)
  return [t[0] ?? 0, t[t.length - 1] ?? 1]
}

// Scale tuyến tính; miền rộng 0 ánh xạ về giữa range
export function linearScale(domain: [number, number], range: [number, number]): (v: number) => number {
  const [d0, d1] = domain
  const [r0, r1] = range
  if (d1 === d0) return () => (r0 + r1) / 2
  const k = (r1 - r0) / (d1 - d0)
  return (v: number) => r0 + (v - d0) * k
}

// Các band cách đều cho biểu đồ cột; padding là phần trống mỗi bước
export function bandScale(count: number, width: number, padding = 0.25) {
  const n = Math.max(1, count)
  const step = width / n
  const pad = Math.min(0.9, Math.max(0, padding))
  const bandwidth = step * (1 - pad)
  return {
    step,
    bandwidth,
    x: (i: number) => i * step + (step - bandwidth) / 2,
    center: (i: number) => i * step + step / 2,
    indexAt: (px: number) => Math.max(0, Math.min(n - 1, Math.floor(px / step))),
  }
}

// Hiện tối đa maxLabels nhãn rải đều; true nếu nhãn i được vẽ
export function shouldShowLabel(i: number, count: number, maxLabels: number): boolean {
  if (count <= maxLabels) return true
  const every = Math.ceil(count / Math.max(1, maxLabels))
  // Luôn gắn nhãn điểm cuối và lùi dần từ đó
  return (count - 1 - i) % every === 0
}

// Đường gấp khúc thẳng
export function linePath(points: Point[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${round(p.x)} ${round(p.y)}`).join(' ')
}

// Vùng kín dưới đường gấp khúc
export function areaPath(points: Point[], baseline: number): string {
  return closeArea(linePath(points), points, baseline)
}

// Đóng một path xuống baseline
export function closeArea(line: string, points: Point[], baseline: number): string {
  if (!points.length) return ''
  const first = points[0] as Point
  const last = points[points.length - 1] as Point
  return `${line} L${round(last.x)} ${round(baseline)} L${round(first.x)} ${round(baseline)} Z`
}

// Đường cong mượt Catmull-Rom đổi sang Bézier bậc ba
export function smoothPath(points: Point[], tension = 0.5): string {
  if (points.length < 3) return linePath(points)
  let d = `M${round((points[0] as Point).x)} ${round((points[0] as Point).y)}`
  for (let i = 0; i < points.length - 1; i++) d += ' ' + curveSegment(points, i, tension)
  return d
}

// Lệnh Bézier "C…" cho đoạn points[i] → points[i + 1]
export function curveSegment(points: Point[], i: number, tension = 0.5): string {
  const t = tension / 3
  const p1 = points[i] as Point
  const p2 = (points[i + 1] ?? p1) as Point
  const p0 = points[i - 1] ?? p1
  const p3 = points[i + 2] ?? p2
  const c1 = { x: p1.x + (p2.x - p0.x) * t, y: p1.y + (p2.y - p0.y) * t }
  const c2 = { x: p2.x - (p3.x - p1.x) * t, y: p2.y - (p3.y - p1.y) * t }
  return `C${round(c1.x)} ${round(c1.y)} ${round(c2.x)} ${round(c2.y)} ${round(p2.x)} ${round(p2.y)}`
}

// Điểm trên đường tròn cho radar, chỉ số 0 hướng lên, theo chiều kim đồng hồ
export function polarPoint(cx: number, cy: number, r: number, index: number, total: number): Point {
  const angle = -Math.PI / 2 + (2 * Math.PI * index) / Math.max(1, total)
  return { x: round(cx + r * Math.cos(angle)), y: round(cy + r * Math.sin(angle)) }
}

// Thuộc tính points của đa giác cho giá trị 0..1
export function radarPolygon(values: number[], cx: number, cy: number, r: number): string {
  return values
    .map((v, i) => {
      const p = polarPoint(cx, cy, r * Math.max(0, Math.min(1, v)), i, values.length)
      return `${p.x},${p.y}`
    })
    .join(' ')
}

// Path cung SVG cho vòng tiến độ, bắt đầu ở 12 giờ
export function arcPath(cx: number, cy: number, r: number, fraction: number): string {
  const f = Math.max(0, Math.min(0.9999, fraction))
  if (f <= 0) return ''
  const start = { x: cx, y: cy - r }
  const angle = -Math.PI / 2 + 2 * Math.PI * f
  const end = { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) }
  const large = f > 0.5 ? 1 : 0
  return `M${round(start.x)} ${round(start.y)} A${r} ${r} 0 ${large} 1 ${round(end.x)} ${round(end.y)}`
}

// Giá trị dạng 0..1 hiển thị thành phần trăm, giá trị 0..100 giữ nguyên
export function toPercentSeries(values: number[]): number[] {
  const max = values.reduce((m, v) => Math.max(m, v), 0)
  return max <= 1 ? values.map((v) => Math.round(v * 1000) / 10) : values
}

const round = (n: number) => Math.round(n * 100) / 100
