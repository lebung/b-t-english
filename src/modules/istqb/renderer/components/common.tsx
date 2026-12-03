// Thành phần dùng chung của các trang ISTQB: nhãn mức nắm vững, mức sẵn sàng, thân câu hỏi
import { Badge, cx } from '@/components/ui'
import { api } from '@/lib/api'
import { Markdown } from '../../../code/renderer/components/Markdown'
import type { Confidence, MasteryBand, Readiness } from '../../shared/analysis'
import type { QuestionOption } from '../../shared/types'

// Nhãn và màu cho từng mức nắm vững
export const BAND: Record<MasteryBand, { vi: string; tone: 'danger' | 'warning' | 'info' | 'accent' | 'success' }> = {
  critical: { vi: 'Lỗ hổng nghiêm trọng', tone: 'danger' },
  weak: { vi: 'Yếu', tone: 'danger' },
  basic: { vi: 'Cơ bản, chưa ổn định', tone: 'warning' },
  good: { vi: 'Khá – cần kiểm chứng', tone: 'info' },
  strong: { vi: 'Vững', tone: 'accent' },
  potential: { vi: 'Có thể thành thạo – cần kiểm chứng lặp lại', tone: 'success' },
}

export const CONFIDENCE: Record<Confidence, string> = {
  insufficient: 'Chưa đủ dữ liệu',
  low: 'Độ tin cậy thấp',
  moderate: 'Độ tin cậy trung bình',
  high: 'Độ tin cậy cao',
}

// Nhãn và màu cho từng mức sẵn sàng
export const READINESS: Record<Readiness, { vi: string; tone: 'danger' | 'warning' | 'info' | 'success' }> = {
  not_ready: { vi: 'Chưa sẵn sàng', tone: 'danger' },
  borderline: { vi: 'Sát ngưỡng đạt – rủi ro cao', tone: 'warning' },
  approaching: { vi: 'Đang tiến gần – còn rủi ro', tone: 'info' },
  likely_ready: { vi: 'Có khả năng sẵn sàng (không đảm bảo đỗ)', tone: 'success' },
}

// Tên tiếng Việt của các chế độ thi
export const MODE_VI: Record<string, string> = {
  standard: 'Đề chuẩn 40 câu',
  adaptive: 'Luyện thích ứng',
  diagnostic: 'Chẩn đoán',
  sample: 'Đề mẫu chính thức',
}

// Tên tiếng Việt của các mẫu lỗi
export const PATTERN_VI: Record<string, string> = {
  definition_confusion: 'Nhầm định nghĩa',
  concept_confusion: 'Nhầm hai khái niệm gần nhau',
  wording_misread: 'Đọc sai câu chữ',
  negative_keyword_missed: 'Bỏ sót từ phủ định (NOT)',
  scenario_misread: 'Hiểu sai tình huống',
  technique_misapplied: 'Áp dụng sai kỹ thuật',
  calculation_error: 'Tính toán sai',
  logic_error: 'Suy luận sai',
  guessing: 'Đoán nhanh (trả lời sai dưới 20 giây)',
  time_management: 'Phân bổ thời gian',
}

export const STRENGTH_VI = {
  confirmed: 'đã xác nhận',
  probable: 'có khả năng',
  hypothesis: 'giả thuyết (mới gặp 1 lần)',
}

// ISTQB Testing Body of Knowledge: tìm kiếm ngữ nghĩa trên web trong các giáo trình chính thức
export const tbokUrl = (q: string) => `https://tbok.istqb.org/search?q=${encodeURIComponent(q).replace(/%20/g, '+')}`
// Mở tìm kiếm trên ISTQB TBOK bằng trình duyệt ngoài
export const openTbok = (q: string) => void api('app:openExternal', { url: tbokUrl(q) }).catch(() => undefined)

export const pct = (n: number | null | undefined) => (n === null || n === undefined ? '–' : `${n}%`)
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
export const dateVi = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '–'

// Huy hiệu mức nắm vững
export function BandBadge({ band }: { band: MasteryBand }) {
  return <Badge tone={BAND[band].tone}>{BAND[band].vi}</Badge>
}

// Thân câu hỏi: đề dạng Markdown và các lựa chọn
export function QuestionBody({
  stem,
  options,
  select,
  selected,
  onToggle,
  correct,
  disabled,
}: {
  stem: string
  options: QuestionOption[]
  select: number
  selected: string[]
  onToggle?: (key: string) => void
  // Hiện sau khi nộp: đánh dấu đáp án và các lựa chọn sai
  correct?: string[]
  disabled?: boolean
}) {
  return (
    <div className="space-y-3">
      <Markdown text={stem} className="text-[15px] leading-relaxed" />
      {select > 1 && <p className="text-xs font-semibold text-warning">Chọn {select} phương án.</p>}
      <div className="space-y-2" role={select > 1 ? 'group' : 'radiogroup'}>
        {options.map((o) => {
          const on = selected.includes(o.key)
          const isKey = correct?.includes(o.key)
          return (
            <button
              key={o.key}
              type="button"
              disabled={disabled || !onToggle}
              onClick={() => onToggle?.(o.key)}
              aria-pressed={on}
              data-testid={`istqb-option-${o.key}`}
              className={cx(
                'flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors',
                correct
                  ? isKey
                    ? 'border-success/60 bg-success/10'
                    : on
                      ? 'border-danger/60 bg-danger/10'
                      : 'border-line'
                  : on
                    ? 'border-accent bg-accent/10'
                    : 'border-line hover:border-line-strong',
              )}
            >
              <span
                className={cx(
                  'flex size-6 shrink-0 items-center justify-center rounded-md border text-xs font-bold uppercase',
                  on ? 'border-accent bg-accent text-accent-ink' : 'border-line',
                )}
              >
                {o.key}
              </span>
              <span className="pt-0.5">{o.text}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
