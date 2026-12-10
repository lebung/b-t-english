// Phần không có React của ReadingLayout (PLAN 2.9): chữ dùng chung, tính tiến độ đọc, mục đang đọc, và nhớ chỗ đọc.
// Chỗ đọc lưu trên máy (localStorage), không đổi schema hay đồng bộ (PLAN 4.x "Lưu trên máy").
// Khóa: `lq.read.<storageKey>`; bài đọc gần nhất của một phạm vi (phần trước dấu "/" của storageKey, ví dụ "istqb")
// ở `lq.read.last.<phạm vi>`. ISTQB dùng ở GĐ2; OCP ở GĐ5.

/** Chữ dùng chung của bài đọc dài. */
export const READING_TEXT = {
  toc: 'Mục lục',
  tocCount: (n: number) => `${n} mục`,
  tocShow: 'Mở mục lục',
  tocHide: 'Thu gọn mục lục',
  progress: 'Tiến độ đọc',
  progressPct: (pct: number) => `Đã đọc ${pct}%`,
  resume: (n: string) => `Đọc tiếp từ mục ${n}`,
  resumeWhere: (n: string, title: string) => `Lần trước bạn đọc tới mục ${n}: ${title}`,
  resumeDismiss: 'Đọc từ đầu',
  practice: 'Luyện phần này',
  nextLesson: 'Bài tiếp theo',
  prevLesson: 'Bài trước',
  selfCheck: 'Tự kiểm tra',
} as const

/** Chỗ đọc đã lưu của một bài. */
export interface ReadingPos {
  /** Mục đang đọc, tính từ 0 */
  section: number
  /** Tên mục, để hiện "Đọc tiếp từ mục 3: …" mà không cần dựng lại mục lục */
  title: string
  /** Phần trăm đã đọc 0–100 */
  pct: number
  /** Đã đọc tới cuối bài */
  done: boolean
  /** Thời điểm lưu (ISO) */
  at: string
}

type ReadStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export const READING_KEY_PREFIX = 'lq.read.'
const store = (): ReadStore | undefined => {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

/** Phạm vi của một khóa: phần trước dấu "/" đầu tiên ("istqb/lesson/FL-1.1.1" → "istqb"). */
export const readingScope = (key: string) => key.split('/')[0] ?? key

/** Tỉ lệ 0–1 của bài đã đi qua đáy khung nhìn. Bài ngắn hơn khung nhìn thì đọc trọn ngay. */
export function readingProgress(m: { scrollTop: number; viewport: number; top: number; height: number }): number {
  if (m.height <= 0) return 0
  const seen = m.scrollTop + m.viewport - m.top
  return Math.max(0, Math.min(1, seen / m.height))
}

/** Mục đang đọc: mục cuối cùng có đầu mục đã lên tới (gần) mép trên khung nhìn; chưa tới mục nào thì -1. */
export function currentSection(tops: readonly number[], scrollTop: number, offset = 96): number {
  let idx = -1
  for (let i = 0; i < tops.length; i++) if (tops[i]! <= scrollTop + offset) idx = i
  return idx
}

/** Đọc chỗ đọc đã lưu; thiếu hay hỏng thì null. */
export function loadReadingPos(key: string, s: ReadStore | undefined = store()): ReadingPos | null {
  try {
    const raw = s?.getItem(READING_KEY_PREFIX + key)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<ReadingPos>
    if (typeof v.section !== 'number' || !Number.isFinite(v.section) || v.section < 0) return null
    return {
      section: Math.floor(v.section),
      title: typeof v.title === 'string' ? v.title : '',
      pct: typeof v.pct === 'number' ? Math.max(0, Math.min(100, Math.round(v.pct))) : 0,
      done: v.done === true,
      at: typeof v.at === 'string' ? v.at : '',
    }
  } catch {
    return null
  }
}

/** Lưu chỗ đọc và ghi bài này là bài đọc gần nhất của phạm vi. */
export function saveReadingPos(key: string, pos: ReadingPos, s: ReadStore | undefined = store()) {
  try {
    s?.setItem(READING_KEY_PREFIX + key, JSON.stringify(pos))
    s?.setItem(`${READING_KEY_PREFIX}last.${readingScope(key)}`, key)
  } catch {
    // không lưu được: lần sau đọc lại từ đầu
  }
}

/** Bài đọc gần nhất của một phạm vi (khóa đầy đủ) kèm chỗ đọc; chưa có thì null. */
export function lastReading(
  scope: string,
  s: ReadStore | undefined = store(),
): { key: string; pos: ReadingPos } | null {
  try {
    const key = s?.getItem(`${READING_KEY_PREFIX}last.${scope}`)
    if (!key) return null
    const pos = loadReadingPos(key, s)
    return pos ? { key, pos } : null
  } catch {
    return null
  }
}

/** Có nên mời "Đọc tiếp từ mục n": đã qua mục đầu và chưa đọc xong. */
export const shouldOfferResume = (pos: ReadingPos | null): pos is ReadingPos => !!pos && !pos.done && pos.section >= 1

/** Số mục hiển thị: mục lớn 1, 2, 3…; mục con theo mục lớn gần nhất 2.1, 2.2… (mục con đứng đầu thì đánh như mục lớn). */
export function sectionNumbers(levels: readonly (1 | 2)[]): string[] {
  let major = 0
  let minor = 0
  return levels.map((lv) => {
    if (lv === 1 || major === 0) {
      major++
      minor = 0
      return String(major)
    }
    minor++
    return `${major}.${minor}`
  })
}
