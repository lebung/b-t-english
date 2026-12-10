// Thành phần giao diện dùng chung của các màn phân tích ISTQB trên điện thoại (port từ desktop renderer kit.tsx)
// Chỉ dùng token màu, vùng chạm ≥ 44px, biểu đồ co theo bề ngang màn hình
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { cx } from '../../components/ui'
import { BG, PASS_PCT, SOFT, toneOf, type Tone } from '../../components/panels'

// Thành phần chung đã lên web/src/components/panels.tsx; giữ đường import cũ cho các màn ISTQB
export {
  Callout,
  DateField,
  FilterChips,
  Help,
  Meter,
  Panel,
  PASS_PCT,
  ScoreRing,
  softTone,
  toneBg,
  toneOf,
  toneText,
  type Tone,
} from '../../components/panels'

export const pct = (n: number | null | undefined) => (n === null || n === undefined ? '–' : `${n}%`)
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
export const dateVi = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '–'
export const dayVi = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }) : '–'

// Ô bảng tô màu theo tỉ lệ đúng
export const heat = (v: number | null | undefined) =>
  v === null || v === undefined
    ? 'text-faint'
    : v >= PASS_PCT
      ? 'bg-success/15 text-success'
      : v >= 50
        ? 'bg-warning/15 text-warning'
        : 'bg-danger/15 text-danger'

// Nhãn tiếng Việt dùng chung
export const PATTERN_VI: Record<string, string> = {
  definition_confusion: 'Nhầm định nghĩa',
  concept_confusion: 'Nhầm hai khái niệm gần nhau',
  wording_misread: 'Đọc sai câu chữ',
  negative_keyword_missed: 'Bỏ sót từ phủ định (NOT)',
  scenario_misread: 'Hiểu sai tình huống',
  technique_misapplied: 'Áp dụng sai kỹ thuật',
  calculation_error: 'Tính toán sai',
  logic_error: 'Suy luận sai',
  guessing: 'Đoán nhanh (sai dưới 20 giây)',
  time_management: 'Phân bổ thời gian',
}
export const STRENGTH_VI: Record<string, string> = {
  confirmed: 'đã xác nhận',
  probable: 'có khả năng',
  hypothesis: 'giả thuyết (mới gặp 1 lần)',
}
export const MODE_SHORT: Record<string, string> = {
  standard: 'Đề chuẩn',
  adaptive: 'Luyện',
  diagnostic: 'Chẩn đoán',
  sample: 'Đề mẫu',
}
export const CHAPTER_VI: Record<number, string> = {
  1: 'Cơ bản về kiểm thử',
  2: 'Kiểm thử trong vòng đời phát triển phần mềm',
  3: 'Kiểm thử tĩnh',
  4: 'Phân tích và thiết kế kiểm thử',
  5: 'Quản lý các hoạt động kiểm thử',
  6: 'Công cụ kiểm thử',
}

// Chip chênh lệch: mũi tên lên/xuống, màu theo tốt/xấu
export function Delta({
  value,
  unit = '',
  lowerIsBetter = false,
  className,
}: {
  value: number | null | undefined
  unit?: string
  lowerIsBetter?: boolean
  className?: string
}) {
  if (value === null || value === undefined) return <span className={cx('text-faint', className)}>–</span>
  const good = lowerIsBetter ? value < 0 : value > 0
  const tone: Tone = value === 0 ? 'neutral' : good ? 'success' : 'danger'
  const Icon = value === 0 ? Minus : value > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center gap-0.5 rounded-control px-1.5 py-0.5 text-caption font-semibold tabular-nums',
        SOFT[tone],
        className,
      )}
    >
      <Icon className="size-3.5" />
      {value > 0 ? '+' : ''}
      {value}
      {unit}
    </span>
  )
}

export interface TrendPoint {
  id: string
  pct: number
  standard: boolean
  passed: boolean
  title: string
}

// Biểu đồ điểm qua các bài: đường nối đề chuẩn, vạch ngưỡng đạt, chạm chấm để mở bài
export function TrendChart({
  points,
  onOpen,
  height = 180,
}: {
  points: TrendPoint[]
  onOpen?: (id: string) => void
  height?: number
}) {
  const n = points.length
  const x = (i: number) => (n <= 1 ? 50 : 5 + (i * 90) / (n - 1))
  const y = (p: number) => 100 - p
  const std = points.map((p, i) => ({ ...p, i })).filter((p) => p.standard)
  const line = std.map((p) => `${x(p.i)},${y(p.pct)}`).join(' ')
  const area = std.length > 1 ? `${x(std[0]!.i)},100 ${line} ${x(std[std.length - 1]!.i)},100` : ''
  // Nhiều chấm thì bỏ số trên chấm cho đỡ rối
  const showLabels = n <= 12
  return (
    <div className="relative ml-8 mr-1 mt-3" style={{ height }} data-testid="istqb-trend-chart">
      {[0, 50, PASS_PCT, 100].map((g) => (
        <div
          key={g}
          className={cx(
            'absolute inset-x-0 border-t',
            g === PASS_PCT ? 'border-dashed border-warning/80' : 'border-line',
          )}
          style={{ top: `${y(g)}%` }}
        >
          <span
            className={cx(
              'absolute -left-8 -top-2 w-7 text-right text-caption tabular-nums',
              g === PASS_PCT ? 'font-semibold text-warning' : 'text-faint',
            )}
          >
            {g}%
          </span>
        </div>
      ))}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
        {area && <polygon points={area} fill="var(--accent)" fillOpacity={0.1} />}
        {std.length > 1 && (
          <polyline
            points={line}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
        )}
      </svg>
      {points.map((p, i) => (
        <button
          key={p.id}
          type="button"
          onClick={() => onOpen?.(p.id)}
          aria-label={p.title}
          title={p.title}
          className="absolute flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
          style={{ left: `${x(i)}%`, top: `${y(p.pct)}%` }}
        >
          <span
            className={cx(
              'block size-3 rounded-full border-2',
              p.standard
                ? p.passed
                  ? 'border-success bg-success'
                  : 'border-danger bg-danger'
                : 'border-faint bg-surface',
            )}
          />
          {showLabels && (
            <span className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 text-caption font-semibold tabular-nums text-muted">
              {p.pct}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}

// Chú thích màu của biểu đồ xu hướng
export function TrendLegend() {
  return (
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-caption text-muted">
      <Swatch tone="success" label="Đề chuẩn đạt" />
      <Swatch tone="danger" label="Đề chuẩn chưa đạt" />
      <Swatch tone="neutral" hollow label="Bài luyện/chẩn đoán" />
    </div>
  )
}

export function Swatch({ tone, label, hollow }: { tone: Tone; label: string; hollow?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cx('size-2.5 rounded-full', hollow ? 'border-2 border-faint' : BG[tone])} /> {label}
    </span>
  )
}

// Thanh xếp chồng: tỉ lệ từng trạng thái trong một nhóm
export function StackBar({
  parts,
  className,
}: {
  parts: { value: number; tone: Tone; label: string }[]
  className?: string
}) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1
  return (
    <div
      className={cx('flex h-2 gap-0.5 overflow-hidden rounded-full bg-surface-3', className)}
      role="img"
      aria-label={parts.map((p) => `${p.label}: ${p.value}`).join(', ')}
    >
      {parts
        .filter((p) => p.value > 0)
        .map((p) => (
          <span key={p.label} className={BG[p.tone]} style={{ width: `${(p.value / total) * 100}%` }} />
        ))}
    </div>
  )
}

// Hai thanh trước → sau và chip chênh lệch (so sánh bài)
export function ChangeBar({
  label,
  before,
  after,
}: {
  label: string
  before: number | null | undefined
  after: number | null | undefined
}) {
  const bar = (v: number | null | undefined, faded: boolean) => (
    <span className="relative block h-1.5 rounded-full bg-surface-3">
      {v !== null && v !== undefined && (
        <span
          className={cx('absolute inset-y-0 left-0 rounded-full', faded ? 'bg-faint/60' : BG[toneOf(v)])}
          style={{ width: `${Math.max(2, v)}%` }}
        />
      )}
      <span className="absolute -inset-y-0.5 w-px bg-text/40" style={{ left: `${PASS_PCT}%` }} />
    </span>
  )
  const d = before !== null && before !== undefined && after !== null && after !== undefined ? after - before : null
  return (
    <div className="py-1.5">
      <div className="mb-1 flex items-center gap-2 text-sm">
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span className="text-caption tabular-nums text-faint">{pct(before)}</span>
        <span className="text-caption text-faint">→</span>
        <span className="text-caption font-semibold tabular-nums">{pct(after)}</span>
        <Delta value={d} />
      </div>
      <span className="block space-y-1">
        {bar(before, true)}
        {bar(after, false)}
      </span>
    </div>
  )
}
