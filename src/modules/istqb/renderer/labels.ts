// Nhãn chương, LO, cấp K và mức sẵn sàng ISTQB trên máy tính (PLAN GĐ2 việc 2.8).
// Một cách gọi cho mọi màn: tên tiếng Việt trước, mã (Chương 4, FL-4.2.1, K2) là phụ.
// API giữ giống bản điện thoại để hai nền tảng đọc cùng một nhãn.
import type { Readiness, ReadinessResult } from '../shared/analysis'

// Tên tiếng Việt của 6 chương syllabus CTFL v4.0.1
export const CHAPTER_VI: Record<number, string> = {
  1: 'Cơ bản về kiểm thử',
  2: 'Kiểm thử trong vòng đời phát triển phần mềm',
  3: 'Kiểm thử tĩnh',
  4: 'Phân tích và thiết kế kiểm thử',
  5: 'Quản lý các hoạt động kiểm thử',
  6: 'Công cụ kiểm thử',
}

export type ChapterForm = 'long' | 'short' | 'name'

// long: "Chương 4 · Phân tích và thiết kế kiểm thử"; short: "Chương 4"; name: "Phân tích và thiết kế kiểm thử"
export function chapterLabel(n: number | string, form: ChapterForm = 'long'): string {
  const c = Number(n)
  const name = CHAPTER_VI[c]
  if (form === 'short' || !name) return `Chương ${n}`
  if (form === 'name') return name
  return `Chương ${c} · ${name}`
}

// Nghĩa của cấp nhận thức: K1 nhớ, K2 hiểu, K3 áp dụng
export const K_MEANING: Record<1 | 2 | 3, string> = { 1: 'Nhớ', 2: 'Hiểu', 3: 'Áp dụng' }

// "K2 · Hiểu"; nhận 2, "2" hoặc "K2"
export function kLabel(k: number | string): string {
  const n = Number(String(k).replace(/^K/i, ''))
  const meaning = K_MEANING[n as 1 | 2 | 3]
  return meaning ? `K${n} · ${meaning}` : String(k)
}

// LO: tên tiếng Việt kèm mã ở sau; chưa có tên tiếng Việt thì chỉ mã
export function loLabel(lo: string, titleVi?: string | null): string {
  const t = titleVi?.trim()
  return t && t !== lo ? `${t} · ${lo}` : lo
}

// Thang mức sẵn sàng (PLAN 2.8): cùng bốn chữ ở mọi màn; hint là nghĩa đầy đủ cho chú thích
export const READINESS: Record<
  Readiness,
  { vi: string; hint: string; tone: 'danger' | 'warning' | 'info' | 'success' }
> = {
  not_ready: { vi: 'Chưa sẵn sàng', hint: 'Điểm đề chuẩn còn xa ngưỡng đạt 65%.', tone: 'danger' },
  borderline: { vi: 'Sát ngưỡng', hint: 'Điểm quanh ngưỡng đạt 65% – rủi ro trượt còn cao.', tone: 'warning' },
  approaching: { vi: 'Gần đạt', hint: 'Điểm trên ngưỡng nhưng còn rủi ro chưa xử lý.', tone: 'info' },
  likely_ready: {
    vi: 'Có thể đạt',
    hint: 'Điểm ổn định trên ngưỡng, ít rủi ro – không đảm bảo đỗ.',
    tone: 'success',
  },
}
export const READINESS_SCALE: Readiness[] = ['not_ready', 'borderline', 'approaching', 'likely_ready']

// Số đề chuẩn 40 câu tối thiểu để có mức sẵn sàng (analysis.readinessOf cần ít nhất một)
export const READINESS_MIN_STANDARD = 1

export type ReadinessView =
  | { insufficient: true; label: string; need: number }
  | {
      insufficient: false
      level: Readiness
      label: string
      tone: (typeof READINESS)[Readiness]['tone']
      range: string | null
    }

// Khoảng điểm "3 đề gần nhất 62–68%" từ danh sách bài mới nhất trước (đề chuẩn đủ 40 câu)
export function recentStandardRange(
  recent: { mode: string; max: number; pct: number; submittedAt?: string | null }[],
  take = 3,
): string | null {
  const pcts = recent
    .filter((a) => a.mode === 'standard' && a.max >= 40)
    .slice(0, take)
    .map((a) => a.pct)
  if (!pcts.length) return null
  const lo = Math.min(...pcts)
  const hi = Math.max(...pcts)
  const span = lo === hi ? `${lo}%` : `${lo}–${hi}%`
  return pcts.length === 1 ? `đề chuẩn gần nhất ${span}` : `${pcts.length} đề gần nhất ${span}`
}

// Mức sẵn sàng để hiện: thiếu dữ liệu là trạng thái trung tính, không gắn "Chưa sẵn sàng" màu đỏ
export function readinessView(r: ReadinessResult, range: string | null = null): ReadinessView {
  if (r.confidence === 'insufficient' || r.standardAttempts < READINESS_MIN_STANDARD) {
    const need = Math.max(1, READINESS_MIN_STANDARD - r.standardAttempts)
    return { insufficient: true, need, label: `Chưa đủ dữ liệu – cần ${need} đề chuẩn` }
  }
  const m = READINESS[r.level]
  return { insufficient: false, level: r.level, label: m.vi, tone: m.tone, range }
}

// Đạt / Chưa đạt chỉ dành cho đề thi chuẩn và đề mẫu (PLAN 2.6, d-istqb-19). Bài luyện thích ứng và chẩn đoán cố ý
// dồn vào điểm yếu nên không mang nhãn trượt màu đỏ; nơi gọi dùng giọng trung tính (màu info).
export const isGradedMode = (mode: string) => mode === 'standard' || mode === 'sample'

export function outcomeLabel(a: {
  mode: string
  passed: boolean
}): { vi: 'Đạt' | 'Chưa đạt'; tone: 'success' | 'danger' } | null {
  if (!isGradedMode(a.mode)) return null
  return a.passed ? { vi: 'Đạt', tone: 'success' } : { vi: 'Chưa đạt', tone: 'danger' }
}

// Một dòng tóm tắt đề cho danh sách xem lại (PLAN 2.6, p-istqb-05): bỏ ký hiệu Markdown, bảng thành "[bảng]",
// gộp khoảng trắng. Văn bản lấy theo ngôn ngữ của bài làm (nơi gọi localize trước).
export function plainText(md: string): string {
  const lines = md.replace(/\r\n?/g, '\n').split('\n')
  const out: string[] = []
  let inTable = false
  let inFence = false
  for (const raw of lines) {
    const line = raw.trim()
    if (line.startsWith('```')) {
      if (!inFence) out.push('[mã]')
      inFence = !inFence
      continue
    }
    if (inFence) continue
    // Hàng bảng: bắt đầu bằng | hoặc có từ hai dấu | (kể cả hàng kẻ |---|---|); cả khối bảng thành một "[bảng]"
    if (line.startsWith('|') || (line.match(/\|/g)?.length ?? 0) >= 2) {
      if (!inTable) out.push('[bảng]')
      inTable = true
      continue
    }
    inTable = false
    if (/^[-*_]{3,}$/.test(line)) continue
    out.push(
      line
        .replace(/^#{1,6}\s+/, '')
        .replace(/^>\s?/, '')
        .replace(/^([-*+]|\d+[.)])\s+/, '')
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/(?<!\w)__(.+?)__(?!\w)/g, '$1')
        .replace(/\*(\S(?:.*?\S)?)\*/g, '$1')
        .replace(/(?<!\w)_(\S(?:.*?\S)?)_(?!\w)/g, '$1')
        .replace(/`([^`]*)`/g, '$1')
        .replace(/~~(.+?)~~/g, '$1'),
    )
  }
  return out.join(' ').replace(/\s+/g, ' ').trim()
}
