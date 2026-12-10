// Lời và luật dùng chung cho các trang tiến độ ISTQB (PLAN việc 2.7) trên máy tính và điện thoại:
// ba tab của Phân tích, mục lục nhảy phần, chữ "Chưa có dữ liệu" thay gạch ngang, bảng LO ẩn mục chưa làm,
// tiêu đề cột thay đổi ở Lịch sử, tab mặc định của Ngân hàng câu hỏi. Không đọc dữ liệu, không đổi cách tính.

// ── Phân tích: ba tab ──────────────────────────────────────────────────────────

export type AnalysisTab = 'overview' | 'chapters' | 'gaps'

/** Thứ tự và tên tab (Tổng quan: mức sẵn sàng, xu hướng; Theo chương/LO: bảng LO; Lỗ hổng). */
export const ANALYSIS_TABS: readonly { value: AnalysisTab; label: string }[] = [
  { value: 'overview', label: 'Tổng quan' },
  { value: 'chapters', label: 'Theo chương/LO' },
  { value: 'gaps', label: 'Lỗ hổng' },
]

/** Đọc tab từ địa chỉ (`?tab=`); giá trị lạ hoặc thiếu là Tổng quan. */
export function readAnalysisTab(raw: string | null | undefined): AnalysisTab {
  return ANALYSIS_TABS.some((t) => t.value === raw) ? (raw as AnalysisTab) : 'overview'
}

/** Mục lục nhảy phần của từng tab (điện thoại); id là id của khối trên trang. */
export const ANALYSIS_SECTIONS: Record<AnalysisTab, readonly { id: string; label: string }[]> = {
  overview: [
    { id: 'an-readiness', label: 'Mức sẵn sàng' },
    { id: 'an-trend', label: 'Điểm qua các bài' },
    { id: 'an-behaviour', label: 'Hành vi làm bài' },
    { id: 'an-terms', label: 'Thuật ngữ' },
    { id: 'an-reports', label: 'Báo cáo' },
  ],
  chapters: [
    { id: 'an-chapters', label: 'Chương và cấp K' },
    { id: 'an-per-attempt', label: 'Qua từng bài' },
    { id: 'an-topics', label: 'Mục syllabus' },
    { id: 'an-los', label: 'Bảng LO' },
  ],
  gaps: [
    { id: 'an-critical', label: 'Lỗ hổng nghiêm trọng' },
    { id: 'an-patterns', label: 'Kiểu lỗi lặp lại' },
    { id: 'an-lo-trend', label: 'Xu hướng LO' },
  ],
}

// ── Ô trống ────────────────────────────────────────────────────────────────────

/** Ô chưa có số liệu ghi chữ này thay cho gạch ngang (PLAN 2.7). */
export const NO_DATA = 'Chưa có dữ liệu'

/** Phần trăm hoặc "Chưa có dữ liệu". */
export const pctOrNoData = (n: number | null | undefined): string => (n === null || n === undefined ? NO_DATA : `${n}%`)

/** "đúng/đã làm" hoặc "Chưa có dữ liệu" khi chưa làm câu nào. */
export const ratioOrNoData = (correct: number, answered: number): string =>
  answered > 0 ? `${correct}/${answered}` : NO_DATA

// ── Bảng LO: mặc định ẩn LO chưa làm ───────────────────────────────────────────

/** Tách LO đã làm và chưa làm; bảng mặc định chỉ hiện LO đã làm, nút mở thêm ghi số LO chưa làm. */
export function splitUnattempted<T extends { answered: number }>(
  rows: readonly T[],
  showUnattempted: boolean,
): { shown: T[]; hiddenCount: number } {
  const hidden = rows.filter((r) => !r.answered).length
  return showUnattempted
    ? { shown: [...rows], hiddenCount: hidden }
    : { shown: rows.filter((r) => r.answered > 0), hiddenCount: hidden }
}

/** Nhãn nút bật tắt LO chưa làm. */
export const unattemptedToggleText = (hiddenCount: number, showing: boolean): string =>
  showing ? 'Ẩn LO chưa làm' : `Hiện ${hiddenCount} LO chưa làm`

// ── Lịch sử ───────────────────────────────────────────────────────────────────

/** Tiêu đề cột thay đổi điểm (thay "Δ so với bài trước cùng loại"). */
export const HISTORY_DELTA_TITLE = 'Thay đổi so với lần trước'
/** Chữ ở hàng không có bài trước cùng loại. */
export const HISTORY_FIRST = 'Lần đầu'

// ── Ngân hàng câu hỏi ─────────────────────────────────────────────────────────

/**
 * Tab mở sẵn: tab đầu tiên (theo thứ tự `order`) có câu; không tab nào có câu thì tab đầu.
 * Ví dụ Chờ duyệt 0, Gắn cờ 0, Đã duyệt 678 → Đã duyệt (d-istqb-20, p-istqb-15).
 */
export function firstTabWithData<T extends string>(order: readonly T[], counts: Partial<Record<T, number>>): T {
  return order.find((s) => (counts[s] ?? 0) > 0) ?? order[0]!
}
