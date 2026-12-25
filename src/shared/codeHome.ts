// Trang Hôm nay của chế độ Lập trình (PLAN UX 5.1), chung cho máy tính và điện thoại: một "Việc tiếp theo" chọn
// từ cả Khóa Java và Luyện thi OCP, hai dòng tiến độ, thông tin kỳ thi một dòng. File này chỉ chọn việc và viết
// lời; đường dẫn do tầng giao diện quyết định. Không đọc dữ liệu, không ghi gì.
import { NEXT_STEP_MAX_LINKS, type NextStepPlan } from './nextStep'

/** Hai lộ trình của chế độ Lập trình. */
export type CodeTrack = 'course' | 'cert'

/** Khóa nhớ lộ trình vừa mở (chỉ trên máy, không đồng bộ). Dạng giá trị: `{ track, at }` (at = mili giây). */
export const LAST_TRACK_KEY = 'lq.code.lastTrack.v1'

/** Một dấu vết "đã làm lộ trình này lúc …" (từ dữ liệu đã đồng bộ hoặc từ khóa trên máy). */
export interface TrackMark {
  track: CodeTrack
  /** Thời điểm, ISO hoặc mili giây. */
  at: string | number
}

const ms = (at: string | number) => (typeof at === 'number' ? at : Date.parse(at))

/** Lộ trình làm gần nhất trong các dấu vết; không có dấu vết hợp lệ thì null. Hòa giờ thì OCP (bài thi đi trước). */
export function latestTrack(marks: readonly TrackMark[]): CodeTrack | null {
  let best: { track: CodeTrack; t: number } | null = null
  for (const m of marks) {
    const t = ms(m.at)
    if (!Number.isFinite(t)) continue
    if (!best || t > best.t || (t === best.t && m.track === 'cert')) best = { track: m.track, t }
  }
  return best?.track ?? null
}

/** Đọc giá trị của LAST_TRACK_KEY; hỏng hoặc rỗng là null. */
export function parseTrackMark(raw: string | null): TrackMark | null {
  try {
    const v = JSON.parse(raw ?? 'null') as unknown
    if (!v || typeof v !== 'object') return null
    const { track, at } = v as { track?: unknown; at?: unknown }
    if ((track !== 'course' && track !== 'cert') || typeof at !== 'number') return null
    return { track, at }
  } catch {
    return null
  }
}

/** Bước OCP tiếp theo (cùng dạng `CertNextStep` của module code). */
export type CertStepInput =
  { kind: 'lesson'; title: string } | { kind: 'practice'; title: string; accuracy: number | null } | { kind: 'mock' }

export type CodeNextKind =
  'resume-mock' | 'resume-practice' | 'placement' | 'course' | 'cert-lesson' | 'cert-practice' | 'cert-mock'

export interface CodeNextInput {
  /** Bài thi thử OCP đang dở. */
  mock: { answered: number; total: number; minutesLeft: number } | null
  /** Lượt luyện OCP đang dở; `area` là tên mảng đã chọn (hoặc "Tất cả các mảng"). */
  practice: { area: string; checked: number; total: number } | null
  placementDone: boolean
  /** Bài Khóa Java tiếp theo; null khi đã xong cả khóa. */
  course: { name: string } | null
  /** Đã làm (hoặc đã biết sẵn) ít nhất một bài Khóa Java. */
  courseStarted: boolean
  cert: CertStepInput
  /** Lộ trình vừa làm gần nhất; null là chưa làm gì (Khóa Java đi trước). */
  last: CodeTrack | null
  exam: { questions: number; minutes: number; passPercent: number }
  /** Số câu một lượt luyện. */
  practiceSize: number
}

// Máy tính ưu tiên xếp lớp. Điện thoại đặt xếp lớp trong lộ trình Java.
export function chooseCodeStep<T>(steps: {
  mock: T | null
  practice: T | null
  placement?: T | null
  course: T | null
  cert: T | null
  last: CodeTrack | null
  fallback: T
}): { main: T; other: T | null } {
  const resume = steps.mock ?? steps.practice
  if (resume) return { main: resume, other: steps.course }
  if (steps.placement) return { main: steps.placement, other: steps.cert }
  if (steps.cert && (steps.last === 'cert' || !steps.course)) return { main: steps.cert, other: steps.course }
  return { main: steps.course ?? steps.fallback, other: steps.cert }
}

const minutesLeftText = (m: number) => (m > 0 ? `còn ${m} phút` : 'đã hết giờ, bài sẽ được nộp')

/** Nhãn ngắn của lộ trình còn lại (liên kết phụ). */
export const TRACK_LINK = { course: 'Khóa Java', cert: 'Luyện thi OCP' } as const

function coursePlan(i: CodeNextInput): NextStepPlan<CodeNextKind> | null {
  if (!i.placementDone && !i.courseStarted)
    return {
      kind: 'placement',
      title: 'Làm bài xếp lớp Java',
      detail: 'Đánh dấu phần đã biết để không phải học lại · khoảng 5 phút',
      action: 'Làm bài xếp lớp',
      links: i.course ? [{ kind: 'course', label: 'Học từ bài 1' }] : [],
    }
  if (!i.course) return null
  return {
    kind: 'course',
    title: `Khóa Java: ${i.course.name}`,
    detail: 'Bài ngắn, luyện xếp dòng và tìm lỗi; chạy test trên máy tính',
    action: i.courseStarted ? 'Học tiếp' : 'Bắt đầu',
    links: [],
  }
}

function certPlan(i: CodeNextInput): NextStepPlan<CodeNextKind> {
  const s = i.cert
  if (s.kind === 'lesson')
    return {
      kind: 'cert-lesson',
      title: `Học bài OCP "${s.title}"`,
      detail: 'Đọc xong thì luyện câu hỏi của chủ đề này',
      action: 'Học bài',
      links: [],
    }
  if (s.kind === 'practice') {
    const pass = i.exam.passPercent / 100
    const why =
      s.accuracy !== null && s.accuracy < pass
        ? `Mới đúng ${Math.round(s.accuracy * 100)}%, dưới mức đạt`
        : 'Còn câu chưa làm'
    return {
      kind: 'cert-practice',
      title: `Luyện "${s.title}"`,
      detail: `${why} · ${i.practiceSize} câu`,
      action: 'Luyện',
      links: [],
    }
  }
  return {
    kind: 'cert-mock',
    title: 'Thi thử OCP có tính giờ',
    detail: `${i.exam.questions} câu · ${i.exam.minutes} phút · đạt từ ${i.exam.passPercent}%`,
    action: 'Thi thử',
    links: [],
  }
}

/**
 * Việc tiếp theo của chế độ Lập trình: bài OCP đang dở (thi thử rồi lượt luyện) → lộ trình vừa làm gần nhất
 * (Khóa Java khi chưa làm gì) → lộ trình còn lại. Khóa Java chưa xếp lớp và chưa làm bài nào thì việc là bài
 * xếp lớp, kèm liên kết "Học từ bài 1". Lộ trình còn lại thành một liên kết phụ.
 */
export function codeNextStep(i: CodeNextInput): NextStepPlan<CodeNextKind> {
  const course = coursePlan(i)
  const cert = certPlan(i)
  const courseLink = { kind: 'course' as const, label: TRACK_LINK.course }
  const mock: NextStepPlan<CodeNextKind> | null = i.mock
    ? {
        kind: 'resume-mock',
        title: 'Làm tiếp bài thi thử OCP',
        detail: `Đã trả lời ${i.mock.answered}/${i.mock.total} · ${minutesLeftText(i.mock.minutesLeft)}`,
        action: 'Làm tiếp',
        links: i.course ? [courseLink] : [],
      }
    : null
  const practice: NextStepPlan<CodeNextKind> | null = i.practice
    ? {
        kind: 'resume-practice',
        title: `Làm tiếp lượt luyện: ${i.practice.area}`,
        detail: `Đã kiểm tra ${i.practice.checked}/${i.practice.total} câu`,
        action: 'Làm tiếp',
        links: i.course ? [courseLink] : [],
      }
    : null
  const { main, other: track } = chooseCodeStep({ mock, practice, course, cert, last: i.last, fallback: cert })
  if (main === mock || main === practice) return main
  const other = track === cert ? { kind: cert.kind, label: TRACK_LINK.cert } : track ? courseLink : null
  return { ...main, links: [...main.links, ...(other ? [other] : [])].slice(0, NEXT_STEP_MAX_LINKS) }
}

// ── Hai dòng tiến độ và dòng kỳ thi

/** "3/25 bài · 4/28 khái niệm" hoặc "Chưa bắt đầu · 25 bài" (bài đã biết sẵn tính là xong). */
export function courseProgressText(p: {
  done: number
  known: number
  total: number
  mastered: number
  concepts: number
}): string {
  const finished = p.done + p.known
  if (!finished && !p.mastered) return `Chưa bắt đầu · ${p.total} bài`
  return `${finished}/${p.total} bài · ${p.mastered}/${p.concepts} khái niệm`
}

/** "Đã học 2/11 bài · 50/280 câu đã làm" hoặc "Chưa bắt đầu · 11 bài · 280 câu". */
export function certProgressText(p: { read: number; lessons: number; answered: number; questions: number }): string {
  if (!p.read && !p.answered) return `Chưa bắt đầu · ${p.lessons} bài · ${p.questions} câu`
  return `Đã học ${p.read}/${p.lessons} bài · ${p.answered}/${p.questions} câu đã làm`
}

/** Một dòng thông tin kỳ thi ở cuối trang: "Oracle 1Z0-830 · 50 câu · 120 phút · đạt từ 68%". */
export const examLine = (e: { code: string; questions: number; minutes: number; passPercent: number }): string =>
  `Oracle ${e.code} · ${e.questions} câu · ${e.minutes} phút · đạt từ ${e.passPercent}%`

/**
 * Nguồn bài học và câu hỏi OCP bằng tiếng Việt (PLAN UX 5.4). Chuỗi `source` của java-cert.json là tiếng Anh và giữ
 * nguyên ở nguồn; giao diện tiếng Việt hiện câu này thay cho nó.
 */
export const CERT_SOURCE_VI =
  'Bài học và câu hỏi do ứng dụng tự soạn; mọi câu hỏi có code đã được biên dịch và chạy thử trên JDK 21.'
