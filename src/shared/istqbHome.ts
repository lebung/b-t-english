// Lời của trang chủ ISTQB (PLAN UX 2.3), chung cho máy tính và điện thoại: hàng trạng thái (khối 2),
// dòng "Yếu nhất…" (khối 4) và việc ánh xạ các mục "Nên làm tiếp" của mức sẵn sàng thành nút.
// File này chỉ viết lời và chọn loại việc; đường dẫn do tầng giao diện quyết định. Không đọc analysis.ts.

/** "15/01" từ "2027-01-15"; chuỗi không đúng dạng thì trả nguyên. */
export function shortDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? `${m[3]}/${m[2]}` : iso
}

/**
 * Mục ngày thi của hàng trạng thái: "Thi 15/01 · còn 38 ngày", "Thi ngày mai (15/01)", "Thi hôm nay",
 * "Ngày thi đã qua", "Chưa đặt ngày thi". `soon` = còn từ 0 tới 7 ngày (tô màu cảnh báo).
 */
export function examDateItem(date: string | null, days: number | null): { text: string; soon: boolean } {
  if (!date || days === null) return { text: 'Chưa đặt ngày thi', soon: false }
  const d = shortDate(date)
  if (days > 1) return { text: `Thi ${d} · còn ${days} ngày`, soon: days <= 7 }
  if (days === 1) return { text: `Thi ngày mai (${d})`, soon: true }
  if (days === 0) return { text: 'Thi hôm nay', soon: true }
  return { text: 'Ngày thi đã qua', soon: false }
}

/** Mục số câu hôm nay: "Hôm nay 6/10 câu". */
export const todayItem = (done: number, goal: number): string => `Hôm nay ${done}/${goal} câu`

/** Nhãn nút mở chỗ đặt ngày thi và mục tiêu ngày. */
export const STATUS_EDIT_LABEL = 'Sửa'

/** Tiêu đề danh sách việc nên làm của mức sẵn sàng (giờ là nút). */
export const READINESS_ACTIONS_TITLE = 'Nên làm tiếp'

// ── Dòng "Yếu nhất…" (khối 4)

export interface ChapterScore {
  /** Số chương, dạng số hoặc chuỗi ("4"). */
  key: number | string
  pct: number
  answered: number
}

/** Chương có tỉ lệ đúng thấp nhất trong các chương đã có ít nhất `minAnswered` câu; hòa thì chương làm nhiều câu hơn. */
export function weakestChapter(chapters: readonly ChapterScore[], minAnswered = 1): { n: number; pct: number } | null {
  const best = chapters
    .filter((c) => c.answered >= minAnswered)
    .slice()
    .sort((a, b) => a.pct - b.pct || b.answered - a.answered || Number(a.key) - Number(b.key))[0]
  return best ? { n: Number(best.key), pct: best.pct } : null
}

/** "Yếu nhất: Chương 4 · 45%" (nhãn chương do gọi truyền vào, ví dụ chapterLabel(n, 'short')). */
export const weakestText = (chapter: string, pct: number): string => `Yếu nhất: ${chapter} · ${pct}%`

/** Liên kết cuối dòng "Yếu nhất…". */
export const WEAKEST_LINK = 'Xem phân tích'

// ── "Nên làm tiếp" của mức sẵn sàng thành nút

/**
 * Loại việc của một mục "Nên làm tiếp":
 * - lesson: học lại bài của một LO (kèm `lo`);
 * - diagnose: bài chẩn đoán bằng câu chưa gặp (kèm `los` nếu có);
 * - standard: làm đề chuẩn 40 câu;
 * - adaptive: luyện thích ứng (mặc định khi không nhận ra câu).
 */
export type ReadinessActionKind = 'lesson' | 'diagnose' | 'standard' | 'adaptive'

export interface ReadinessAction {
  kind: ReadinessActionKind
  /** Câu gốc, hiện nguyên trên nút. */
  text: string
  lo?: string
  los?: string[]
}

const LO_RE = /FL-\d+\.\d+\.\d+/g

/**
 * Nhận ra loại việc từ câu "Nên làm tiếp" (lời của readinessOf). Câu có mã LO thì học lại LO đầu tiên;
 * câu nói chẩn đoán thì chẩn đoán trên các LO nghiêm trọng; câu nói đề chuẩn thì mở đề chuẩn; còn lại là luyện thích ứng.
 */
export function readinessAction(text: string, criticalLos: readonly string[] = []): ReadinessAction {
  const los = text.match(LO_RE) ?? []
  if (los.length > 0) return { kind: 'lesson', text, lo: los[0], los }
  if (/chẩn đoán/i.test(text)) return { kind: 'diagnose', text, los: criticalLos.slice(0, 8) }
  if (/thích ứng/i.test(text)) return { kind: 'adaptive', text }
  if (/đề (thi thử )?chuẩn/i.test(text)) return { kind: 'standard', text }
  return { kind: 'adaptive', text }
}
