// Thư viện các phòng kỹ năng (PLAN UX 4.5, mẫu 4.6 điểm 2), chung cho máy tính và điện thoại:
// chọn bài cho ContinueCard (bài dở trước, rồi 1–3 bài hợp trình độ), lời của LibraryHeader / ContinueCard,
// nhãn chủ đề viết đúng kiểu (không viết hoa từng chữ). Chỉ dùng lúc hiển thị: không đổi dữ liệu đã lưu.
import type { Cefr } from './content'
import type { Lang } from './names'

const ORDER: readonly Cefr[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
const rank = (c: Cefr): number => ORDER.indexOf(c)

/** Bài có trình độ cao hơn người học: thẻ ghi "Trên trình độ" (không ẩn, không khóa). */
export const aboveLevel = (cefr: Cefr, level: Cefr): boolean => rank(cefr) > rank(level)

export interface LibraryEntry {
  cefr: Cefr
  /** Đã bắt đầu mà chưa xong (đọc dở, xem dở, mới xong 1/3 chặng…). */
  inProgress: boolean
  /** Đã làm ít nhất một lần (không gợi ý lại khi còn bài mới). */
  done: boolean
}

export interface LibraryPick<T> {
  /** continue: có bài dở; suggest: bài gợi ý theo trình độ; none: không có gì để gợi ý. */
  mode: 'continue' | 'suggest' | 'none'
  items: T[]
}

/**
 * Chọn bài cho ContinueCard: bài dở trước (giữ thứ tự truyền vào, nên truyền theo lần học gần nhất);
 * không có thì bài chưa làm đúng trình độ, rồi cao hơn một bậc, rồi thấp hơn (gần nhất trước).
 * Mặc định tối đa 3 bài (1 nút chính + 2 dòng phụ).
 */
export function pickLibraryItems<T>(
  items: readonly T[],
  level: Cefr,
  entry: (t: T) => LibraryEntry,
  max = 3,
): LibraryPick<T> {
  const open = items.filter((t) => entry(t).inProgress)
  if (open.length) return { mode: 'continue', items: open.slice(0, max) }
  const lv = rank(level)
  const fresh = items.filter((t) => !entry(t).done)
  // Khoảng cách tới trình độ: đúng cấp 0, cao hơn một bậc 1, thấp hơn một bậc 2, cao hơn hai bậc 3…
  const dist = (t: T) => {
    const d = rank(entry(t).cefr) - lv
    return d >= 0 ? d * 2 - (d > 0 ? 1 : 0) : -d * 2
  }
  const picked = fresh
    .map((t, i) => ({ t, i, d: dist(t) }))
    .filter((x) => x.d <= 2)
    .sort((a, b) => a.d - b.d || a.i - b.i)
    .slice(0, max)
    .map((x) => x.t)
  return picked.length ? { mode: 'suggest', items: picked } : { mode: 'none', items: [] }
}

const TEXT = {
  vi: {
    continue: 'Làm tiếp',
    suggest: (level: Cefr) => `Gợi ý cho bạn · ${level}`,
    filter: (n: number) => (n > 0 ? `Lọc (${n})` : 'Lọc'),
    above: 'Trên trình độ',
  },
  en: {
    continue: 'Continue',
    suggest: (level: Cefr) => `Suggested for you · ${level}`,
    filter: (n: number) => (n > 0 ? `Filter (${n})` : 'Filter'),
    above: 'Above your level',
  },
} as const

export const LIBRARY_TEXT = TEXT

/** Nhãn khối ContinueCard theo kiểu chọn bài. */
export function continueLabel(mode: LibraryPick<unknown>['mode'], level: Cefr, lang: Lang = 'vi'): string {
  return mode === 'continue' ? TEXT[lang].continue : TEXT[lang].suggest(level)
}

/** Nút mở bảng lọc: "Lọc" hoặc "Lọc (n)" với n là số điều kiện đang áp. */
export const filterLabel = (n: number, lang: Lang = 'vi'): string => TEXT[lang].filter(n)

// Chủ đề có sẵn của Phòng nghe và Phiêu lưu đọc (dữ liệu tiếng Anh, chữ thường): dịch lúc hiển thị
const TOPIC_VI: Record<string, string> = {
  café: 'Quán cà phê',
  cafe: 'Quán cà phê',
  directions: 'Hỏi đường',
  introductions: 'Làm quen',
  airport: 'Sân bay',
  health: 'Sức khỏe',
  'free time': 'Thời gian rảnh',
  workplace: 'Nơi làm việc',
  work: 'Công việc',
  travel: 'Du lịch',
  'learning new skills': 'Học kỹ năng mới',
  'university lecture': 'Bài giảng đại học',
  'ielts interview': 'Phỏng vấn IELTS',
  'work and society': 'Công việc và xã hội',
  home: 'Nhà cửa',
  neighbours: 'Hàng xóm',
  'daily life': 'Đời sống hằng ngày',
  food: 'Ăn uống',
  technology: 'Công nghệ',
  environment: 'Môi trường',
  education: 'Giáo dục',
  sports: 'Thể thao',
  shopping: 'Mua sắm',
  family: 'Gia đình',
  weather: 'Thời tiết',
  kindness: 'Lòng tốt',
  community: 'Cộng đồng',
  nature: 'Thiên nhiên',
  biology: 'Sinh học',
  internet: 'Internet',
  electronics: 'Đồ điện tử',
  'small business': 'Kinh doanh nhỏ',
  habits: 'Thói quen',
  'self-confidence': 'Tự tin',
  identity: 'Bản sắc',
  ethics: 'Đạo đức',
  robots: 'Robot',
  // Chủ đề kịch bản hội thoại (gói Cadence)
  networking: 'Làm quen công việc',
  'work updates': 'Cập nhật công việc',
  appointments: 'Lịch hẹn',
  'product review': 'Góp ý sản phẩm',
  'project communication': 'Trao đổi dự án',
  storytelling: 'Kể chuyện',
  career: 'Nghề nghiệp',
  negotiation: 'Thương lượng',
  'client communication': 'Làm việc với khách hàng',
  // Chủ đề từ điển có sẵn
  describing: 'Miêu tả',
  actions: 'Hành động',
  academic: 'Học thuật',
  people: 'Con người',
  emotions: 'Cảm xúc',
  time: 'Thời gian',
  'daily-life': 'Đời sống hằng ngày',
  society: 'Xã hội',
  places: 'Địa điểm',
  business: 'Kinh doanh',
}

/**
 * Nhãn chủ đề để hiển thị: chủ đề có sẵn dịch sang tiếng Việt; chủ đề lạ (bài AI) viết hoa chữ đầu
 * như câu thường ("work and society" → "Work and society"), không viết hoa từng chữ.
 */
export function topicLabel(topic: string, lang: Lang = 'vi'): string {
  const t = topic.trim()
  if (!t) return ''
  const vi = lang === 'vi' ? TOPIC_VI[t.toLowerCase()] : undefined
  if (vi) return vi
  // Giữ nguyên chữ viết hoa sẵn (IELTS, AI…), chỉ nâng chữ cái đầu
  return t.charAt(0).toLocaleUpperCase('en') + t.slice(1)
}
