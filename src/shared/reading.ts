// Bài đọc dài (PLAN UX 2.9, mẫu màn 4.6 số 5): lời và luật dùng chung cho ReadingLayout của máy tính và điện thoại.
// Mục lục dựng từ heading, thanh tiến độ đọc, nhớ chỗ đọc trên máy (không đổi schema hay đồng bộ),
// nút "Luyện phần này" dính đáy, cuối bài "Bài tiếp theo" và vài câu tự kiểm tra lấy từ câu hỏi có sẵn.

/** Lời của khung bài đọc, giống nhau ở hai nền tảng. */
export const READING_TEXT = {
  toc: 'Mục lục',
  progress: 'Đã đọc',
  practice: 'Luyện phần này',
  next: 'Bài tiếp theo',
  prev: 'Bài trước',
  selfCheck: 'Tự kiểm tra',
  selfCheckNote: 'Câu lấy từ ngân hàng của LO này, không tính vào thống kê.',
  terms: 'Thuật ngữ trong bài',
  resumeFrom: 'Đọc tiếp',
  toTop: 'Lên đầu',
} as const

/** Số câu tự kiểm tra cuối bài (PLAN: 3–5). */
export const SELF_CHECK_MIN = 3
export const SELF_CHECK_MAX = 5

/** Một mục của mục lục, dựng từ heading trong vùng đọc. level: 2 là mục lớn, 3 là mục con. */
export interface ReadingSection {
  id: string
  title: string
  level: number
}

/** Chỗ đọc đã lưu của một bài: mục đang đọc (chỉ số trong mục lục), tỉ lệ đã cuộn và lúc lưu. */
export interface ReadingSpot {
  section: number
  ratio: number
  at: string
  /** Tên mục lúc lưu: nội dung bài đổi thì vẫn ghi đúng "Đọc tiếp từ …". */
  title?: string
}

export type ReadingSpots = Record<string, ReadingSpot>

/** Số bài nhớ chỗ đọc tối đa trên một máy; quá thì bỏ bài lâu nhất. */
export const READING_SPOTS_MAX = 60

/** Khóa lưu chỗ đọc của một người dùng (kho key-value của giao diện, chỉ trên máy này). */
export const readingStoreKey = (userId: string | null) => `lq.reading.${userId ?? 'anon'}`

/** Mã bài đọc: phạm vi và mã bài, ví dụ readingDocId('istqb-lesson', 'FL-1.1.1'). */
export const readingDocId = (scope: string, id: string) => `${scope}:${id}`

/** Id DOM của mục thứ i trong một bài (dùng để cuộn tới). */
export const readingSectionId = (i: number) => `reading-sec-${i}`

/** Tỉ lệ đã đọc 0..1 của vùng cuộn. Bài ngắn hơn khung (không cuộn được) coi như đã đọc hết. */
export function readingRatio(scrollTop: number, scrollHeight: number, clientHeight: number): number {
  const max = scrollHeight - clientHeight
  if (max <= 1) return 1
  return Math.min(1, Math.max(0, scrollTop / max))
}

/**
 * Mục đang đọc: mục cuối cùng có đầu mục đã qua vạch đọc (y, tính theo cùng gốc với tops).
 * tops tăng dần; chưa qua mục nào thì -1 (đang ở phần mở đầu).
 */
export function sectionAt(tops: readonly number[], y: number): number {
  let cur = -1
  for (let i = 0; i < tops.length; i++) {
    if (tops[i]! <= y) cur = i
    else break
  }
  return cur
}

const isSpot = (v: unknown): v is ReadingSpot => {
  if (!v || typeof v !== 'object') return false
  const s = v as Record<string, unknown>
  return typeof s.section === 'number' && typeof s.ratio === 'number' && typeof s.at === 'string'
}

/** Đọc kho chỗ đọc; chuỗi hỏng hoặc thiếu thì rỗng, bỏ các mục sai dạng. */
export function parseSpots(raw: string | null | undefined): ReadingSpots {
  if (!raw) return {}
  try {
    const v = JSON.parse(raw) as unknown
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    const out: ReadingSpots = {}
    for (const [k, s] of Object.entries(v as Record<string, unknown>)) if (isSpot(s)) out[k] = s
    return out
  } catch {
    return {}
  }
}

/** Ghi chỗ đọc của một bài, giữ tối đa READING_SPOTS_MAX bài mới nhất. Trả về kho mới (không sửa kho cũ). */
export function putSpot(spots: ReadingSpots, docId: string, spot: ReadingSpot, max = READING_SPOTS_MAX): ReadingSpots {
  const next: ReadingSpots = { ...spots, [docId]: spot }
  const keys = Object.keys(next)
  if (keys.length <= max) return next
  const keep = keys.sort((a, b) => next[b]!.at.localeCompare(next[a]!.at)).slice(0, max)
  return Object.fromEntries(keep.map((k) => [k, next[k]!]))
}

/** Có nên mời "Đọc tiếp": đã qua phần mở đầu và chưa đọc tới cuối bài. */
export function canResume(spot: ReadingSpot | null | undefined): spot is ReadingSpot {
  return !!spot && spot.section >= 1 && spot.ratio < 0.95
}

/** "Đọc tiếp từ mục 3 · Bẫy thường gặp" (số mục đếm từ 1). */
export function resumeText(spot: ReadingSpot, title?: string): string {
  const name = title ?? spot.title
  return `Đọc tiếp từ mục ${spot.section + 1}${name ? ` · ${name}` : ''}`
}

/** Bài đọc dở gần nhất trong một phạm vi (cho thẻ "Đọc tiếp" ở danh sách bài). */
export function latestResume(spots: ReadingSpots, scope: string): { id: string; spot: ReadingSpot } | null {
  const prefix = `${scope}:`
  let best: { id: string; spot: ReadingSpot } | null = null
  for (const [k, s] of Object.entries(spots)) {
    if (!k.startsWith(prefix) || !canResume(s)) continue
    if (!best || s.at > best.spot.at) best = { id: k.slice(prefix.length), spot: s }
  }
  return best
}

/** "Đã đọc 40%" */
export const progressText = (ratio: number) =>
  `${READING_TEXT.progress} ${Math.round(Math.min(1, Math.max(0, ratio)) * 100)}%`

// Băm chuỗi ổn định (FNV-1a 32 bit) để chọn câu tự kiểm tra cố định theo bài, không phụ thuộc thứ tự tải
function hash(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h
}

/**
 * Câu tự kiểm tra cuối bài: tối đa n câu (mặc định SELF_CHECK_MIN) lấy từ câu có sẵn, thứ tự cố định theo seed
 * (cùng bài thì cùng câu). Chỉ là phần đọc, không phải cách chọn câu của bài thi; không lưu kết quả.
 */
export function pickSelfCheck<T extends { id: string }>(list: readonly T[], seed: string, n = SELF_CHECK_MIN): T[] {
  const count = Math.max(0, Math.min(SELF_CHECK_MAX, n))
  return [...list]
    .map((q) => ({ q, h: hash(`${seed}|${q.id}`) }))
    .sort((a, b) => a.h - b.h || a.q.id.localeCompare(b.q.id))
    .slice(0, count)
    .map((x) => x.q)
}

/** "Đúng 2/3" sau khi làm xong phần tự kiểm tra. */
export const selfCheckScore = (right: number, total: number) => `Đúng ${right}/${total}`

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Thuật ngữ được nhắc trong bài (so khớp tên tiếng Anh, không phân biệt hoa thường, trọn từ; tên ngắn hơn 3 ký tự
 * bỏ qua để tránh khớp nhầm). Giữ thứ tự của danh sách vào. Phần còn lại của chương gập thành một dòng.
 */
export function mentionedTerms<T extends { name: string }>(terms: readonly T[], text: string): T[] {
  const hay = text.toLowerCase()
  return terms.filter((t) => {
    const name = t.name.trim().toLowerCase()
    if (name.length < 3) return false
    return new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(name)}(?=$|[^\\p{L}\\p{N}])`, 'u').test(hay)
  })
}

/** Thời lượng học gọn: dưới 90 phút ghi phút, từ 90 phút ghi "khoảng N giờ" (làm tròn nửa giờ). */
export function studyTimeText(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return ''
  if (minutes < 90) return `${Math.round(minutes)} phút`
  const h = Math.round((minutes / 60) * 2) / 2
  return `khoảng ${String(h).replace('.', ',')} giờ`
}
