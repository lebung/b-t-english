// Phần tính toán của trang chủ ISTQB (PLAN 2.3), không phụ thuộc React để test bằng Node:
//   - hàng trạng thái: "Thi 15/01 · còn 38 ngày · Hôm nay 6/10 câu · Sẵn sàng: Sát ngưỡng";
//   - dòng "Yếu nhất: Chương 4 · 45%";
//   - các mục "Nên làm tiếp" của mức sẵn sàng thành nút (ánh xạ ở tầng giao diện, analysis.ts giữ nguyên).
import type { ReadinessResult } from '../shared/analysis'
import { localDay } from '../shared/days'

/** "2027-01-15" → "15/01" khi ngày thi trong khoảng 300 ngày tới (không nhầm năm), còn lại "15/01/2027" */
export function examDateShort(iso: string, days: number | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return ''
  return days !== null && days >= 0 && days <= 300 ? `${m[3]}/${m[2]}` : `${m[3]}/${m[2]}/${m[1]}`
}

/** Chữ phụ sau ngày thi: "còn 38 ngày", "ngày mai", "hôm nay", "đã qua" */
export function daysLeftText(days: number | null): string | null {
  if (days === null) return null
  if (days > 1) return `còn ${days} ngày`
  if (days === 1) return 'ngày mai'
  if (days === 0) return 'hôm nay'
  return 'đã qua'
}

/** Số câu đã trả lời (không tính bỏ trống) trong các bài nộp hôm nay, theo ngày ở máy */
export function answeredToday(
  history: { submittedAt: string | null; correct: number; wrong: number }[],
  now: Date,
): number {
  const today = localDay(now)
  return history
    .filter((a) => a.submittedAt && localDay(new Date(a.submittedAt)) === today)
    .reduce((s, a) => s + a.correct + a.wrong, 0)
}

export interface ChapterStatLike {
  n: number
  stat: { pct: number; correct: number; answered: number } | null
}

/** Chương có tỉ lệ đúng thấp nhất trong các chương đã có câu trả lời; bằng nhau thì chương số nhỏ hơn */
export function weakestChapter<T extends ChapterStatLike>(
  chapters: T[],
): (T & { stat: NonNullable<T['stat']> }) | null {
  let best: T | null = null
  for (const c of chapters)
    if (
      c.stat &&
      c.stat.answered > 0 &&
      (!best || c.stat.pct < best.stat!.pct || (c.stat.pct === best.stat!.pct && c.n < best.n))
    )
      best = c
  return best as (T & { stat: NonNullable<T['stat']> }) | null
}

/** Hành động của một gợi ý "Nên làm tiếp" */
export type ReadinessSuggestionAction =
  { type: 'standard' } | { type: 'adaptive' } | { type: 'diagnostic' } | { type: 'lesson'; lo: string }

export interface ReadinessSuggestion {
  /** Nhãn nút ngắn */
  label: string
  /** Câu gốc của mức sẵn sàng (chú thích khi rê chuột) */
  why: string
  action: ReadinessSuggestionAction
}

// Nhận diện câu "Nên làm tiếp" theo phần mở đầu (analysis.ts readinessOf). Câu lạ thì bỏ qua, không đoán.
const RULES: { test: RegExp; make: (r: ReadinessResult) => Omit<ReadinessSuggestion, 'why'> | null }[] = [
  {
    test: /^Học lại bài của /,
    make: (r) =>
      r.criticalLos[0]
        ? { label: `Học lại ${r.criticalLos[0]}`, action: { type: 'lesson', lo: r.criticalLos[0] } }
        : null,
  },
  { test: /^Kiểm chứng bằng câu mới/, make: () => ({ label: 'Làm bài chẩn đoán', action: { type: 'diagnostic' } }) },
  { test: /^Luyện các LO K3 /, make: () => ({ label: 'Luyện thích ứng K3', action: { type: 'adaptive' } }) },
  { test: /^Làm bài luyện thích ứng /, make: () => ({ label: 'Luyện LO chưa làm', action: { type: 'adaptive' } }) },
  {
    test: /^Làm đề chuẩn có bấm giờ/,
    make: () => ({ label: 'Làm đề chuẩn có bấm giờ', action: { type: 'standard' } }),
  },
  { test: /^Làm thêm \d+ đề chuẩn/, make: () => ({ label: 'Làm thêm đề chuẩn', action: { type: 'standard' } }) },
  { test: /^Giữ nhịp/, make: () => ({ label: 'Làm đề chuẩn tuần này', action: { type: 'standard' } }) },
]

/**
 * Các mục "Nên làm tiếp" thành nút (tối đa `max`, mỗi loại hành động một nút).
 * Chưa có đề chuẩn thì không có gợi ý: thẻ Việc tiếp theo đã là "Làm đề thi thử chuẩn đầu tiên".
 */
export function readinessSuggestions(r: ReadinessResult, max = 3): ReadinessSuggestion[] {
  if (r.confidence === 'insufficient' || r.standardAttempts === 0) return []
  const out: ReadinessSuggestion[] = []
  const seen = new Set<string>()
  for (const why of r.actions ?? []) {
    const rule = RULES.find((x) => x.test.test(why))
    const s = rule?.make(r)
    if (!s) continue
    const key = s.action.type === 'lesson' ? `lesson:${s.action.lo}` : s.action.type
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ ...s, why })
    if (out.length >= max) break
  }
  return out
}
