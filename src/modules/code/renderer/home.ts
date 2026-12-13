// Chọn "Việc tiếp theo" cho trang Hôm nay của chế độ Lập trình (PLAN 5.1): một thẻ chọn việc từ cả Khóa Java
// và Luyện thi OCP. Thứ tự: bài OCP đang dở (thi thử rồi lượt luyện) → chưa xếp lớp → lộ trình vừa làm gần nhất
// → lộ trình còn lại. Lộ trình vừa làm gần nhất nhớ trên máy (localStorage), không đồng bộ, không đổi schema.
// Không phụ thuộc React để test được bằng Node.
import { LAST_TRACK_KEY, type CodeTrack } from '@shared/codeHome'
import type { CertAreaId, CertNextStep } from '../shared/cert'

// Khóa và hai lộ trình dùng chung với điện thoại (src/shared/codeHome.ts); mỗi máy lưu riêng, cùng dạng giá trị.
export { LAST_TRACK_KEY, type CodeTrack }

/** Ghi nhớ lộ trình vừa mở (bài tập Java hay một màn OCP). Lỗi lưu trữ thì bỏ qua. */
export function noteTrack(track: CodeTrack, now = Date.now()) {
  try {
    localStorage.setItem(LAST_TRACK_KEY, JSON.stringify({ track, at: now }))
  } catch {
    // Không lưu được: trang Hôm nay dùng thứ tự mặc định
  }
}

/** Lộ trình vừa làm gần nhất; chưa có hoặc giá trị hỏng thì null. */
export function loadLastTrack(): CodeTrack | null {
  try {
    const raw = localStorage.getItem(LAST_TRACK_KEY)
    const v = raw ? (JSON.parse(raw) as unknown) : null
    const t = typeof v === 'object' && v !== null ? (v as { track?: unknown }).track : null
    return t === 'course' || t === 'cert' ? t : null
  } catch {
    return null
  }
}

/** Việc tiếp theo đã chọn; trang tự viết chữ theo loại việc. */
export type CodeStep =
  | { kind: 'resume'; what: 'mock'; answered: number; total: number; minutesLeft: number }
  | { kind: 'resume'; what: 'practice'; area: CertAreaId | 'all'; checked: number; total: number }
  | { kind: 'setup'; what: 'placement' }
  | { kind: 'plan'; what: 'course'; slug: string; name: string; started: boolean }
  | { kind: 'plan'; what: 'cert'; step: CertNextStep }

export interface CodeStepInput {
  /** Bài thi thử đang dở */
  mock?: { answered: number; total: number; minutesLeft: number } | null
  /** Lượt luyện OCP đang dở */
  practice?: { area: CertAreaId | 'all'; checked: number; total: number } | null
  placementDone: boolean
  /** Bài Khóa Java tiếp theo (null khi đã xong cả khóa) */
  course: { slug: string; name: string } | null
  /** Đã làm hoặc đánh dấu biết ít nhất một bài Khóa Java */
  courseStarted: boolean
  /** Bước OCP tiếp theo (null khi chưa tải được tổng quan OCP) */
  cert: CertNextStep | null
  last: CodeTrack | null
}

/** Việc chính và lộ trình còn lại (làm gợi ý phụ). */
export function pickCodeStep(i: CodeStepInput): { main: CodeStep; other: CodeStep | null } {
  const courseStep: CodeStep | null = i.course
    ? { kind: 'plan', what: 'course', slug: i.course.slug, name: i.course.name, started: i.courseStarted }
    : null
  const certStep: CodeStep | null = i.cert ? { kind: 'plan', what: 'cert', step: i.cert } : null
  // Mặc định Khóa Java đi trước (trang chính của chế độ); vừa làm OCP thì OCP đi trước
  const [first, second] = i.last === 'cert' ? [certStep, courseStep] : [courseStep, certStep]
  const plan = first ?? second
  const otherPlan = first ? second : null
  // Bài dở đều thuộc OCP: lối phụ là Khóa Java
  if (i.mock) return { main: { kind: 'resume', what: 'mock', ...i.mock }, other: courseStep }
  if (i.practice) return { main: { kind: 'resume', what: 'practice', ...i.practice }, other: courseStep }
  // Chưa xếp lớp: một quyết định (xếp lớp hay "Tôi mới bắt đầu"); OCP vẫn là lối phụ cho người chỉ luyện thi
  if (!i.placementDone) return { main: { kind: 'setup', what: 'placement' }, other: certStep }
  if (plan) return { main: plan, other: otherPlan }
  return { main: { kind: 'plan', what: 'cert', step: { kind: 'mock' } }, other: null }
}
