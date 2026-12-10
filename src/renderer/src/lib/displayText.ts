// Dịch lúc hiển thị chuỗi do code sinh ra (PLAN 3.1, bảng 4.7 tên gọi).
// Nguồn ở src/core và main giữ nguyên từng byte vì được lưu lại hoặc so bằng regex
// (vd "Review 12 due words" ở src/core/roadmap.ts là khóa chọn đường dẫn /vocabulary/review
// và đánh dấu xong của kế hoạch ngày; mã khoảng ôn "1m" của src/core/srs.ts).
export type UiLang = 'vi' | 'en'

// Tiêu đề do src/core/roadmap.ts sinh (không phải tên bài trong nội dung học)
const PLAN_TITLES: { re: RegExp; vi: (n: string) => string; en: (n: string) => string }[] = [
  { re: /^Review (\d+) due words$/, vi: (n) => `Ôn ${n} thẻ cần ôn`, en: (n) => `Review ${n} cards due` },
  { re: /^Collect (\d+) new words$/, vi: (n) => `Thêm ${n} từ mới`, en: (n) => `Collect ${n} new words` },
]

/** Tiêu đề một mục kế hoạch ngày theo ngôn ngữ giao diện; tên bài học (nội dung) giữ nguyên. */
export function displayPlanTitle(title: string, lang: UiLang): string {
  for (const t of PLAN_TITLES) {
    const m = t.re.exec(title)
    if (m) return t[lang](m[1] as string)
  }
  return title
}

const UNITS: Record<string, { vi: string; en: [string, string] }> = {
  m: { vi: 'phút', en: ['min', 'min'] },
  h: { vi: 'giờ', en: ['hour', 'hours'] },
  d: { vi: 'ngày', en: ['day', 'days'] },
  mo: { vi: 'tháng', en: ['month', 'months'] },
  y: { vi: 'năm', en: ['year', 'years'] },
}

/** Khoảng ôn của `formatInterval` ("1m", "3h", "8d", "4mo", "1.2y") thành chữ đầy đủ; chuỗi lạ giữ nguyên. */
export function formatIntervalLabel(label: string, lang: UiLang): string {
  const m = /^(\d+(?:\.\d+)?)(mo|m|h|d|y)$/.exec(label.trim())
  if (!m) return label
  const num = m[1] as string
  const unit = UNITS[m[2] as string] as (typeof UNITS)[string]
  if (lang === 'vi') return `${num.replace('.', ',')} ${unit.vi}`
  return `${num} ${Number(num) === 1 ? unit.en[0] : unit.en[1]}`
}

/** Khoảng ôn tiếng Việt: "1m" → "1 phút", "8d" → "8 ngày". */
export const formatIntervalVi = (label: string): string => formatIntervalLabel(label, 'vi')
