// Trang kết quả ISTQB (PLAN việc 2.6): lời, nhãn kết quả và dòng tóm tắt câu dùng chung cho máy tính và điện thoại.
// Thứ tự trang: thẻ điểm + một câu nhận xét → "Xem lại N câu sai" → danh sách xem lại (lưới nhảy câu, câu gập sẵn,
// lọc Sai / Đánh dấu / Tất cả) → "Bước tiếp theo" ("Luyện lại các LO sai") → "Phân tích bài này" (gập).
// Không đổi cách chấm điểm: chỉ đọc mode, score, maxScore, passed, config.passScore đã có trong bài.

/** Lời trên trang kết quả. Hàm nhận số để hai nền tảng ghi giống nhau. */
export const RESULT_TEXT = {
  /** Nút chính: cuộn tới câu sai (hoặc bỏ trống) đầu tiên và mở nó. */
  reviewWrong: (n: number) => `Xem lại ${n} câu sai`,
  reviewTitle: 'Xem lại từng câu',
  filterLabel: 'Lọc câu',
  filters: { wrong: 'Sai', marked: 'Đánh dấu', all: 'Tất cả' },
  empty: {
    wrong: 'Không có câu sai hay bỏ trống.',
    marked: 'Không có câu nào được đánh dấu.',
    all: 'Không có câu nào.',
  },
  gridLabel: 'Lưới câu: chạm một ô để mở câu đó',
  legend: { correct: 'Đúng', wrong: 'Sai', skipped: 'Bỏ trống', marked: 'Đánh dấu' },
  nextTitle: 'Bước tiếp theo',
  retryWrongLos: 'Luyện lại các LO sai',
  retryWrongLosHint: (los: number) => `Bài ngắn chỉ gồm câu chưa làm của ${los} LO bạn làm sai.`,
  anotherTest: 'Làm bài khác',
  analysisTitle: 'Phân tích bài này',
  /** Hai việc cần mạng (AI) – khi ngoại tuyến là nút phụ bị khóa, ghi "Cần mạng". */
  report: 'Báo cáo đánh giá',
  explainAi: 'Giải thích bằng AI',
  explainAll: (n: number) => `Giải thích bằng AI cả ${n} câu sai`,
  explainProgress: (done: number, total: number) => `Đang giải thích ${done}/${total}`,
  versions: (syllabus: string, template: string, scoring: string) =>
    `syllabus ${syllabus} · cấu trúc ${template} · chấm điểm ${scoring}`,
} as const

/** Luyện lại khi ngoại tuyến: chỉ dùng câu chưa làm có sẵn trong ngân hàng. */
export const unseenLeftText = (n: number): string => `Còn ${n} câu mới; cần mạng để tạo thêm`

/** Chỉ đề thi chuẩn và đề mẫu mới chấm Đạt / Chưa đạt; bài luyện dùng giọng trung tính. */
export const isGradedMode = (mode: string): boolean => mode === 'standard' || mode === 'sample'

export type OutcomeTone = 'success' | 'danger' | 'info'

export interface Outcome {
  graded: boolean
  passed: boolean
  /** "Đạt" / "Chưa đạt"; null với bài luyện (không dán nhãn). */
  label: string | null
  tone: OutcomeTone
}

/** Nhãn kết quả của một bài đã nộp (dùng cho trang kết quả, Lịch sử, bài gần đây). */
export function outcomeOf(a: { mode: string; passed: boolean }): Outcome {
  const graded = isGradedMode(a.mode)
  if (!graded) return { graded, passed: a.passed, label: null, tone: 'info' }
  return { graded, passed: a.passed, label: a.passed ? 'Đạt' : 'Chưa đạt', tone: a.passed ? 'success' : 'danger' }
}

/**
 * Một câu nhận xét dưới điểm. Đề chuẩn/đề mẫu: vượt hay còn thiếu bao nhiêu câu so với ngưỡng đạt.
 * Bài luyện: số câu đúng và số LO cần ôn, không nói đạt hay trượt.
 */
export function resultSummary(
  a: { mode: string; score: number; maxScore: number; passed: boolean; config: { passScore: number } },
  wrongLos: number,
): string {
  const need = `${a.config.passScore}/${a.maxScore}`
  if (isGradedMode(a.mode)) {
    const diff = a.score - a.config.passScore
    if (a.passed) return diff > 0 ? `Vượt ngưỡng đạt (${need}) ${diff} câu.` : `Vừa chạm ngưỡng đạt (${need}).`
    return `Còn thiếu ${-diff} câu để đạt (cần ${need}).`
  }
  const base = `Đúng ${a.score}/${a.maxScore}`
  return wrongLos > 0 ? `${base} · ${wrongLos} LO cần ôn.` : `${base} · không có LO nào cần ôn thêm.`
}

/** Bài luyện: điểm không dùng để dự đoán kết quả thi (một câu ngắn dưới nhận xét). */
export const PRACTICE_NOTE = 'Điểm bài luyện không dùng để dự đoán kết quả thi.'

// ── Dòng tóm tắt câu trong danh sách xem lại: chữ trơn, bỏ ký hiệu Markdown, bảng thành "[bảng]"

const SEPARATOR = /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/
const PIPE_ROW = /^\|.*\|$/

/** Đề (Markdown nhỏ) thành một dòng chữ trơn: bảng → "[bảng]", bỏ tiêu đề, gạch đầu dòng, đậm/nghiêng, mã. */
export function plainText(md: string, table = '[bảng]'): string {
  const lines = md
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
  const inTable = new Array<boolean>(lines.length).fill(false)
  lines.forEach((l, i) => {
    if (PIPE_ROW.test(l)) inTable[i] = true
    // Bảng không có | ở hai mép: dòng ngăn cách "--- | ---", dòng tiêu đề ngay trên và các dòng có | ngay dưới
    if (l.includes('-') && SEPARATOR.test(l) && (l.includes('|') || (lines[i - 1] ?? '').includes('|'))) {
      inTable[i] = true
      if ((lines[i - 1] ?? '').includes('|')) inTable[i - 1] = true
      for (let j = i + 1; j < lines.length && (lines[j] ?? '').includes('|'); j++) inTable[j] = true
    }
  })
  const out: string[] = []
  let fence = false
  lines.forEach((l, i) => {
    if (/^(`{3,}|~{3,})/.test(l)) {
      fence = !fence
      return
    }
    if (inTable[i]) {
      if (!inTable[i - 1]) out.push(table)
      return
    }
    if (fence) {
      out.push(l)
      return
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(l)) return
    out.push(
      l
        .replace(/^#{1,6}\s+/, '')
        .replace(/^>\s?/, '')
        .replace(/^([-*+]|\d+\.)\s+/, ''),
    )
  })
  return out
    .join(' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|[^\w*])[*_]([^*_\s][^*_]*?)[*_](?=[^\w*]|$)/g, '$1$2')
    .replace(/`+([^`]*)`+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}
