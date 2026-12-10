// Nhãn ISTQB dùng chung cho máy tính và điện thoại (PLAN việc 2.8): tên chương, mục, LO, cấp K, mức sẵn sàng
// và bảng từ ngữ. Tên lấy từ names.ts; file này không đọc nội dung giáo trình (nơi gọi đưa titleVi của LO vào).
import { ISTQB_CHAPTERS, ISTQB_SECTIONS } from './names'

// ── Chương và mục ──────────────────────────────────────────────────────────────

/**
 * Cách viết tên chương:
 * - long: "Chương 4 · Phân tích và thiết kế kiểm thử" (tiêu đề nhóm, thanh chương, chip bài học)
 * - short: "Chương 4" (chip lọc, ô hẹp)
 * - code: "C4" (đầu cột bảng)
 * - name: "Phân tích và thiết kế kiểm thử" (khi số chương đã ở chỗ khác)
 */
export type ChapterForm = 'long' | 'short' | 'code' | 'name'

export function chapterLabel(chapter: number | string, form: ChapterForm = 'long'): string {
  const n = Number(chapter)
  const name = ISTQB_CHAPTERS[n]?.vi
  if (form === 'code') return `C${chapter}`
  if (form === 'short' || !name) return form === 'name' ? '' : `Chương ${chapter}`
  return form === 'name' ? name : `Chương ${chapter} · ${name}`
}

/** Tên gốc tiếng Anh của chương (dòng phụ hoặc tooltip khi cần đối chiếu giáo trình). */
export const chapterTitleEn = (chapter: number | string): string => ISTQB_CHAPTERS[Number(chapter)]?.en ?? ''

/** "4.2 · Kỹ thuật hộp đen"; form 'name' chỉ trả tên. Mục lạ thì trả mã. */
export function sectionLabel(id: string, form: 'long' | 'name' = 'long'): string {
  const name = ISTQB_SECTIONS[id]?.vi
  if (!name) return id
  return form === 'name' ? name : `${id} · ${name}`
}

// ── Learning Objective và cấp K ───────────────────────────────────────────────

/** Nghĩa của cấp K trong giáo trình CTFL. */
export const K_MEANING: Record<number, string> = { 1: 'Nhớ', 2: 'Hiểu', 3: 'Áp dụng' }

/** "K2 · Hiểu". Nhận 2, '2' hoặc 'K2'. */
export function kLabel(k: number | string): string {
  const n = Number(String(k).replace(/^K/i, ''))
  const meaning = K_MEANING[n]
  return meaning ? `K${n} · ${meaning}` : `K${n || k}`
}

export interface LoLike {
  id: string
  /** Câu LO gốc tiếng Anh trong giáo trình */
  text?: string
  k?: number
}

export interface LoLabel {
  /** Tên tiếng Việt (tên bài học); thiếu thì dùng câu gốc */
  title: string
  /** Mã LO, phần phụ: "FL-4.2.1" */
  code: string
  /** Câu gốc tiếng Anh, cho dòng phụ hoặc tooltip */
  en: string
  /** "K3 · Áp dụng" khi biết cấp K */
  k?: string
}

/** Nhãn một LO: tên tiếng Việt là chính, mã LO và cấp K là phụ. */
export function loLabel(lo: LoLike, titleVi?: string | null): LoLabel {
  const en = lo.text ?? ''
  return {
    title: titleVi?.trim() || en || lo.id,
    code: lo.id,
    en,
    ...(lo.k ? { k: kLabel(lo.k) } : {}),
  }
}

/** Một dòng: "Kỹ thuật chuyển trạng thái · FL-4.2.4". */
export const loText = (lo: LoLike, titleVi?: string | null): string => {
  const l = loLabel(lo, titleVi)
  return l.title === l.code ? l.code : `${l.title} · ${l.code}`
}

// ── Mức sẵn sàng ──────────────────────────────────────────────────────────────

export type ReadinessLevel = 'not_ready' | 'borderline' | 'approaching' | 'likely_ready'

/** Thang mức sẵn sàng, từ thấp tới cao. */
export const READINESS_ORDER: readonly ReadinessLevel[] = ['not_ready', 'borderline', 'approaching', 'likely_ready']

export const READINESS_SCALE: Record<ReadinessLevel, string> = {
  not_ready: 'Chưa sẵn sàng',
  borderline: 'Sát ngưỡng',
  approaching: 'Gần đạt',
  likely_ready: 'Có thể đạt',
}

/** Số đề chuẩn 40 câu tối thiểu để app ước lượng mức sẵn sàng (readinessOf cần ít nhất một). */
export const READINESS_MIN_EXAMS = 1

export interface ReadinessStatus {
  /** Chưa đủ dữ liệu: hiện chữ xám, không gắn màu đỏ */
  insufficient: boolean
  /** "Sát ngưỡng" hoặc "Chưa đủ dữ liệu – cần 1 đề chuẩn" */
  label: string
  /** Số đề chuẩn còn thiếu (0 khi đủ) */
  need: number
}

export function readinessStatus(r: { level: ReadinessLevel; standardAttempts: number }): ReadinessStatus {
  const need = Math.max(0, READINESS_MIN_EXAMS - r.standardAttempts)
  if (need > 0) return { insufficient: true, label: `Chưa đủ dữ liệu – cần ${need} đề chuẩn`, need }
  return { insufficient: false, label: READINESS_SCALE[r.level], need: 0 }
}

/** "Sẵn sàng: Sát ngưỡng · 3 đề gần nhất 62–68%" (điểm các đề chuẩn gần nhất, cũ trước). */
export function readinessLine(
  r: { level: ReadinessLevel; standardAttempts: number },
  recentPcts: readonly number[] = [],
): string {
  const s = readinessStatus(r)
  if (s.insufficient || !recentPcts.length) return `Sẵn sàng: ${s.label}`
  const lo = Math.min(...recentPcts)
  const hi = Math.max(...recentPcts)
  const range = lo === hi ? `${lo}%` : `${lo}–${hi}%`
  const what = recentPcts.length === 1 ? 'đề gần nhất' : `${recentPcts.length} đề gần nhất`
  return `Sẵn sàng: ${s.label} · ${what} ${range}`
}

// ── Bảng từ ngữ ISTQB (p-istqb-17, d-istqb-18) ─────────────────────────────────

/** Một tên cho mỗi khái niệm; lần đầu trên màn viết dạng đầy đủ, sau đó dạng ngắn. */
export const ISTQB_TERMS = {
  lo: 'mục tiêu học (LO)',
  loTitle: 'Mục tiêu học (LO)',
  loShort: 'LO',
  kLevel: 'Cấp độ câu hỏi (K1–K3)',
  pointsPct: 'điểm phần trăm',
  change: 'Thay đổi',
  /** Trạng thái câu trong Ngân hàng câu hỏi (tab và chip) */
  bankStatus: {
    needs_review: 'Chờ duyệt',
    flagged: 'Gắn cờ',
    approved: 'Đã duyệt',
    rejected: 'Đã loại',
  },
} as const
