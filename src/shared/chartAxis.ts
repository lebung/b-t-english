// Toán trục biểu đồ dùng chung cho máy tính và điện thoại (PLAN 1.3, ChartAxis): bước vạch "đẹp", vạch khớp
// đúng giá trị (không làm tròn lệch), ước bề rộng chữ và cách đặt nhãn danh mục (một dòng, hai dòng hay xoay).
// Thuần dữ liệu, không phụ thuộc React hay DOM.

// Cỡ chữ nhỏ nhất của chữ trong biểu đồ (vai trò caption, PLAN 4.2)
export const CHART_FONT_PX = 12

// Làm tròn nhiễu số thực (0.30000000000000004 → 0.3)
export const cleanNumber = (n: number): number => Math.round(n * 1e9) / 1e9

// Bước "đẹp" (1, 2, 2.5, 5 × 10^n) chia range thành khoảng targetTicks đoạn
export function niceStep(range: number, targetTicks = 4): number {
  if (!Number.isFinite(range) || range <= 0) return 1
  const raw = range / Math.max(1, targetTicks)
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const norm = cleanNumber(raw / mag)
  const nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10
  return nice * mag
}

// Vạch bao phủ [min, max]; miền phẳng vẫn có ít nhất hai vạch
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
  const start = Math.floor(cleanNumber(lo / step)) * step
  const end = Math.ceil(cleanNumber(hi / step)) * step
  const ticks: number[] = []
  for (let v = start; v <= end + step / 2; v += step) ticks.push(cleanNumber(v))
  return ticks
}

// Vạch trục tung từ min (mặc định 0) tới max: bước là 1, 2, 2.5, 4 hoặc 5 × 10^n, 3 tới maxTicks đoạn; chọn bước có
// vạch cuối sát max nhất (ít khoảng trống trên cột cao nhất), hòa thì chọn số đoạn gần 5. Mọi vạch là bội của bước
// nên nhãn luôn đúng giá trị của vạch (max 1.6 → 0 / 0.4 / 0.8 / 1.2 / 1.6, không phải 0.3 / 0.6 / 1.0 / 1.3).
export function axisTicks(max: number, opts: { min?: number; maxTicks?: number } = {}): number[] {
  const lo = Number.isFinite(opts.min) ? (opts.min as number) : 0
  const hi = Number.isFinite(max) && max > lo ? max : lo + 1
  const limit = Math.max(3, opts.maxTicks ?? 8)
  const range = hi - lo
  const base = Math.pow(10, Math.floor(Math.log10(range / limit)))
  let best: { step: number; count: number; top: number } | null = null
  for (const mag of [base, base * 10, base * 100]) {
    for (const m of [1, 2, 2.5, 4, 5]) {
      const step = cleanNumber(m * mag)
      const count = Math.ceil(cleanNumber(range / step))
      if (count < 3 || count > limit) continue
      const top = cleanNumber(lo + count * step)
      if (
        !best ||
        top < best.top - 1e-9 ||
        (Math.abs(top - best.top) < 1e-9 && Math.abs(count - 5) < Math.abs(best.count - 5))
      )
        best = { step, count, top }
    }
  }
  if (!best) return niceTicks(lo, hi, 4)
  return Array.from({ length: best.count + 1 }, (_, i) => cleanNumber(lo + i * (best as { step: number }).step))
}

// Nhãn vạch: số sạch, bỏ số 0 thừa (0.4, 1.2, 25, 1,000 không cần)
export function formatTick(v: number): string {
  const c = cleanNumber(v)
  return Number.isInteger(c) ? String(c) : String(Number(c.toFixed(4)))
}

// Ước bề rộng chữ (px) theo số ký tự: font hệ thống khoảng 0,58 em mỗi ký tự, chữ hoa và số rộng hơn một chút
export function estimateTextWidth(text: string, fontPx = CHART_FONT_PX): number {
  let units = 0
  for (const ch of text) {
    if (ch === ' ') units += 0.3
    else if (/[A-Z0-9%]/.test(ch)) units += 0.64
    else if (/[iljtf.,:;'|!()]/.test(ch)) units += 0.3
    else if (/[mwMW]/.test(ch)) units += 0.85
    else units += 0.55
  }
  return Math.ceil(units * fontPx)
}

// Chia nhãn thành tối đa maxLines dòng theo khoảng trắng, mỗi dòng không quá width; null nếu không chia được
export function wrapLabel(text: string, width: number, fontPx = CHART_FONT_PX, maxLines = 2): string[] | null {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w
    if (estimateTextWidth(next, fontPx) <= width) cur = next
    else {
      if (!cur) return null
      lines.push(cur)
      cur = w
      if (estimateTextWidth(cur, fontPx) > width) return null
    }
  }
  if (cur) lines.push(cur)
  return lines.length <= maxLines ? lines : null
}

export interface CategoryLayout {
  // flat: một dòng; wrap: xuống dòng; tilt: xoay chéo
  mode: 'flat' | 'wrap' | 'tilt'
  lines: string[][]
  // Chiều cao cần dưới trục (px), gồm khoảng cách tới trục
  height: number
}

export const TILT_DEG = 40

// Chọn cách đặt nhãn danh mục cho bước step (px): giữ nguyên chữ, không cắt bớt
export function layoutCategoryLabels(labels: string[], step: number, fontPx = CHART_FONT_PX): CategoryLayout {
  const lineH = Math.round(fontPx * 1.25)
  const room = Math.max(8, step - 6)
  if (labels.every((l) => estimateTextWidth(l, fontPx) <= room))
    return { mode: 'flat', lines: labels.map((l) => [l]), height: lineH + 6 }
  const wrapped = labels.map((l) => wrapLabel(l, room, fontPx, 2))
  if (wrapped.every((w): w is string[] => w !== null)) {
    const rows = Math.max(...wrapped.map((w) => w.length))
    return { mode: 'wrap', lines: wrapped, height: rows * lineH + 6 }
  }
  const longest = Math.max(...labels.map((l) => estimateTextWidth(l, fontPx)))
  const rad = (TILT_DEG * Math.PI) / 180
  return {
    mode: 'tilt',
    lines: labels.map((l) => [l]),
    height: Math.ceil(longest * Math.sin(rad) + fontPx * Math.cos(rad)) + 10,
  }
}

// Lề trái của trục tung: đủ cho nhãn vạch dài nhất
export function axisLabelWidth(ticks: number[], fontPx = CHART_FONT_PX, format: (v: number) => string = formatTick) {
  return Math.max(...ticks.map((t) => estimateTextWidth(format(t), fontPx)), fontPx) + 8
}
