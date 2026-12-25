// Trang chủ IELTS (PLAN UX 5.5; p-en-b-04, d-en-productive-14), chung cho máy tính và điện thoại: chọn "Việc tiếp
// theo" (bài dở thì Làm tiếp; chưa có bài nào thì Bắt đầu bằng một bài Nghe; có rồi thì luyện kỹ năng chưa làm hoặc
// thấp nhất), trạng thái từng đề thi thử, dòng phụ của bài luyện. Chỉ chọn việc và viết lời: không đọc hay ghi dữ liệu,
// không đổi cách chấm band. Đường dẫn do tầng giao diện quyết định.
import type { NextStepPlan } from './nextStep'

export type IeltsHomeSkill = 'listening' | 'reading' | 'writing' | 'speaking'

export const SKILL_ORDER: IeltsHomeSkill[] = ['listening', 'reading', 'writing', 'speaking']
const SKILL_VI: Record<IeltsHomeSkill, string> = { listening: 'Nghe', reading: 'Đọc', writing: 'Viết', speaking: 'Nói' }
/** Thời lượng một phần (phút); Nói ghi khoảng. */
export const IELTS_SKILL_TIME: Record<IeltsHomeSkill, string> = {
  listening: '30 phút',
  reading: '60 phút',
  writing: '60 phút',
  speaking: '11–14 phút',
}

/** Tên một đề thi thử, giống nhau ở danh sách, trang đề và màn làm bài. */
export const mockName = (n: number) => `Đề thi thử ${n}`

/** Mã nháp `kỹ năng:id đề:lượt` (cùng dạng draftId của hai nền tảng); hỏng thì null. */
export function parseDraftId(id: string): { skill: IeltsHomeSkill; testId: string; mock: string | null } | null {
  const first = id.indexOf(':')
  const last = id.lastIndexOf(':')
  if (first <= 0 || last <= first) return null
  const skill = id.slice(0, first) as IeltsHomeSkill
  const testId = id.slice(first + 1, last)
  const mock = id.slice(last + 1)
  if (!SKILL_ORDER.includes(skill) || !testId || !mock) return null
  return { skill, testId, mock: mock === 'solo' ? null : mock }
}

/** Nháp có gì đáng giữ: đã trả lời, đã viết, đã nói, đã nghe một Part hoặc đã làm ít nhất 1 phút. */
export function draftHasWork(d: {
  answers?: unknown
  texts?: unknown
  spoken?: unknown
  heard?: unknown
  elapsed?: unknown
}): boolean {
  const filled = (r: unknown) =>
    !!r && typeof r === 'object' && Object.values(r).some((v) => typeof v === 'string' && v.trim())
  return (
    filled(d.answers) ||
    filled(d.texts) ||
    (Array.isArray(d.spoken) && d.spoken.length > 0) ||
    (Array.isArray(d.heard) && d.heard.length > 0) ||
    (typeof d.elapsed === 'number' && d.elapsed >= 60)
  )
}

/** Một việc đang dở: nháp một phần thi, hoặc lượt thi thử đã xong vài phần. */
export type IeltsResume =
  | {
      kind: 'draft'
      skill: IeltsHomeSkill
      title: string
      /** Số đề nếu nháp thuộc một lượt thi thử. */
      mockN: number | null
      /** Thời điểm lưu (mili giây); nháp từ bản trước không có thì 0. */
      at: number
    }
  | { kind: 'mock'; mockN: number; done: number; next: IeltsHomeSkill; at: number }

/** Việc dở mới nhất; hòa giờ thì nháp (đang làm dở giữa chừng) trước lượt thi thử. */
export function latestResume<T extends IeltsResume>(list: readonly T[]): T | null {
  let best: T | null = null
  for (const r of list) {
    if (!best || r.at > best.at || (r.at === best.at && r.kind === 'draft' && best.kind === 'mock')) best = r
  }
  return best
}

export type IeltsHomeKind = 'resume' | 'start' | 'practice' | 'guide' | 'mocks'

export interface IeltsHomeInput {
  resume: IeltsResume | null
  /** Đã có ít nhất một bài đã nộp. */
  hasAttempts: boolean
  /** Band gần nhất từng kỹ năng (null: chưa làm). */
  latest: Record<IeltsHomeSkill, number | null>
  /** Bài Nghe đầu tiên để bắt đầu (null: gói đề chưa có). */
  firstListening: { title: string; questions: number } | null
}

export function chooseIeltsHome(
  o: Pick<IeltsHomeInput, 'resume' | 'hasAttempts' | 'latest'> & { aiAvailable?: boolean },
) {
  if (o.resume) return o.resume
  if (!o.hasAttempts) return { kind: 'start' as const }
  return { kind: 'practice' as const, skill: homePracticeSkill(o.latest, o.aiAvailable) }
}

/**
 * "Việc tiếp theo" của trang chủ IELTS: một việc, một nút chính.
 * Thứ tự: bài dở (Làm tiếp) → chưa có bài nào (Bắt đầu bằng một bài Nghe) → kỹ năng chưa làm → kỹ năng thấp nhất.
 */
export function ieltsHomeNext(o: IeltsHomeInput): NextStepPlan<IeltsHomeKind> {
  const r = chooseIeltsHome(o)
  if (r.kind === 'draft')
    return {
      kind: 'resume',
      title:
        r.mockN !== null ? `${mockName(r.mockN)} · phần ${SKILL_VI[r.skill]} đang làm dở` : `${r.title} đang làm dở`,
      detail:
        r.mockN !== null
          ? 'Đáp án và giờ đã làm được giữ trên máy này'
          : `${SKILL_VI[r.skill]} · đáp án và giờ đã làm được giữ trên máy này`,
      action: 'Làm tiếp',
      links: [],
    }
  if (r.kind === 'mock')
    return {
      kind: 'resume',
      title: `${mockName(r.mockN)} · đã xong ${r.done}/4 phần`,
      detail: `Phần tiếp theo: ${SKILL_VI[r.next]} · ${IELTS_SKILL_TIME[r.next]}`,
      action: `Làm tiếp phần ${SKILL_VI[r.next]}`,
      links: [],
    }
  if (r.kind === 'start')
    return {
      kind: 'start',
      title: 'Làm một bài Nghe để có band đầu tiên',
      detail: o.firstListening
        ? `${o.firstListening.title} · ${o.firstListening.questions} câu · chấm ngay trên máy`
        : 'Chấm ngay trên máy, không cần AI',
      action: `Làm bài Nghe · ${IELTS_SKILL_TIME.listening}`,
      links: [
        { kind: 'guide', label: 'Cách tính band' },
        { kind: 'mocks', label: 'Đề thi thử đầy đủ' },
      ],
    }
  const pick = r.skill
  const todo = o.latest[pick] === null
  return {
    kind: 'practice',
    title: todo ? `Làm thử phần ${SKILL_VI[pick]}` : `Luyện ${SKILL_VI[pick]} – kỹ năng thấp nhất`,
    detail: todo
      ? `Chưa có band ${SKILL_VI[pick]} · ${IELTS_SKILL_TIME[pick]}, chấm ${pick === 'listening' || pick === 'reading' ? 'ngay trên máy' : 'bằng AI (cần mạng)'}`
      : `Band gần nhất ${(o.latest[pick] ?? 0).toFixed(1)} · ${IELTS_SKILL_TIME[pick]}`,
    action: `Làm bài ${SKILL_VI[pick]} · ${IELTS_SKILL_TIME[pick]}`,
    links: [{ kind: 'mocks', label: 'Đề thi thử đầy đủ' }],
  }
}

/** Kỹ năng mà việc "practice" của ieltsHomeNext muốn mở (cùng luật chọn). */
export function homePracticeSkill(latest: Record<IeltsHomeSkill, number | null>, aiAvailable = true): IeltsHomeSkill {
  return suggestedSkill(latest, practicePool(aiAvailable))
}

// Viết và Nói cần AI để chấm; chưa có khóa AI thì chỉ gợi ý Nghe và Đọc
export const practicePool = (aiAvailable = true) =>
  aiAvailable ? SKILL_ORDER : SKILL_ORDER.filter((s) => s === 'listening' || s === 'reading')

// Khi vừa nộp bài, kỹ năng đó không còn là kỹ năng chưa làm.
export function suggestedSkill(
  latest: Record<IeltsHomeSkill, number | null>,
  pool: readonly IeltsHomeSkill[],
  current?: IeltsHomeSkill,
) {
  const todo = pool.find((s) => latest[s] === null && s !== current)
  const ranked = pool.filter((s) => latest[s] !== null).sort((a, b) => (latest[a] ?? 0) - (latest[b] ?? 0))
  return todo ?? ranked[0] ?? current ?? 'listening'
}

/** Trạng thái một đề thi thử trong danh sách (d-en-productive-14: 7 đề phân biệt được). */
export type MockStatus =
  { kind: 'todo'; label: 'Chưa làm' } | { kind: 'doing'; label: string } | { kind: 'done'; label: string; band: number }

export function mockStatus(o: { done: number; lastOverall: number | null }): MockStatus {
  if (o.done > 0 && o.done < 4) return { kind: 'doing', label: `Đang làm ${o.done}/4 phần` }
  if (o.lastOverall !== null) return { kind: 'done', label: `Band ${o.lastOverall.toFixed(1)}`, band: o.lastOverall }
  return { kind: 'todo', label: 'Chưa làm' }
}

/** Đề nên làm tiếp: đề đang dở có số nhỏ nhất, không thì đề chưa làm đầu tiên; làm hết rồi thì null. */
export function nextMockN(list: readonly { n: number; status: Pick<MockStatus, 'kind'> }[]): number | null {
  const doing = list.find((m) => m.status.kind === 'doing')
  if (doing) return doing.n
  return list.find((m) => m.status.kind === 'todo')?.n ?? null
}

/** Dòng phụ của một bài luyện: số câu · thời lượng (Nói không đếm câu). */
export function practiceMeta(skill: IeltsHomeSkill, questions: number | null): string {
  const time = IELTS_SKILL_TIME[skill]
  if (skill === 'speaking') return `Part 1–3 · ${time}`
  return questions ? `${questions} câu · ${time}` : time
}

/** So tên đề theo số tự nhiên ("Test 2" trước "Test 10"); dùng để sắp danh sách luyện từng phần. */
export const byTitle = (a: { title: string }, b: { title: string }) =>
  a.title.localeCompare(b.title, 'en', { numeric: true, sensitivity: 'base' })
