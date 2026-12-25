// Trang chủ IELTS máy tính (PLAN UX 5.5; p-en-b-04, d-en-productive-14): chọn "Việc tiếp theo" – bài dở thì Làm tiếp,
// chưa có bài nào thì Bắt đầu bằng một bài Nghe, có rồi thì luyện kỹ năng chưa có band hoặc thấp nhất –, trạng thái từng
// đề thi thử và dòng phụ của bài luyện. Cùng luật và cùng lời tiếng Việt với điện thoại (src/shared/ieltsHome.ts: tên đề,
// thời lượng, dòng phụ lấy thẳng từ đó); máy tính có thêm lời tiếng Anh và bỏ Viết/Nói khỏi gợi ý khi chưa có khóa AI. Không phụ thuộc React để
// test bằng Node. Chỉ đọc bài đang làm trên máy (ielts.run.…, ielts.draft.…, ielts.mock.…), không ghi, không đổi dạng.
import {
  IELTS_SKILL_TIME as SKILL_TIME_VI,
  SKILL_ORDER,
  byTitle,
  chooseIeltsHome,
  draftHasWork,
  latestResume,
  mockStatus as sharedMockStatus,
  type IeltsResume as SharedResume,
  mockName as mockNameVi,
  practiceMeta as practiceMetaVi,
} from '@shared/ieltsHome'
import type { IeltsFormat, IeltsOverview, IeltsSkill } from '../contract'

type T = { en: string; vi: string }

export { SKILL_ORDER, latestResume }
export { homePracticeSkill, nextMockN } from '@shared/ieltsHome'
const SKILL_NAME: Record<IeltsSkill, T> = {
  listening: { en: 'Listening', vi: 'Nghe' },
  reading: { en: 'Reading', vi: 'Đọc' },
  writing: { en: 'Writing', vi: 'Viết' },
  speaking: { en: 'Speaking', vi: 'Nói' },
}

/** Thời lượng một phần; Nói ghi khoảng (cùng lời với điện thoại). */
export const IELTS_SKILL_TIME: Record<IeltsSkill, T> = {
  listening: { en: '30 min', vi: SKILL_TIME_VI.listening },
  reading: { en: '60 min', vi: SKILL_TIME_VI.reading },
  writing: { en: '60 min', vi: SKILL_TIME_VI.writing },
  speaking: { en: '11–14 min', vi: SKILL_TIME_VI.speaking },
}

/** Số câu của một bài Nghe/Đọc (gói đề IELTS: luôn 40 câu, 4 Part hoặc 3 bài đọc). */
export const IELTS_OBJECTIVE_QUESTIONS = 40

/** Tên một đề thi thử, giống nhau ở danh sách, trang đề, màn làm bài và kết quả. */
export const mockName = (n: number): T => ({ en: `Mock test ${n}`, vi: mockNameVi(n) })

const isSkill = (s: string): s is IeltsSkill => (SKILL_ORDER as string[]).includes(s)

/** Bài đang làm đọc từ máy: một phần thi (riêng hoặc trong đề thi thử). */
export interface SavedSection {
  skill: IeltsSkill
  /** Id bài; Writing là "task1+task2" */
  id: string
  mockId: string | null
  /** Thời điểm lưu (mili giây); bản nháp Writing dạng cũ không có thì 0 */
  at: number
}

/**
 * Đọc các bài đang làm trên máy từ danh sách cặp khóa/giá trị của localStorage: `ielts.run.<kỹ năng>.<id>` (đã trả
 * lời, đã nghe, đã nói hoặc làm ít nhất 1 phút) và bản nháp Writing `ielts.draft.<task1+task2>` có chữ (dạng cũ
 * { id task: bài viết }, không có giờ lưu). Giá trị hỏng thì bỏ qua.
 */
export function savedSections(entries: Iterable<[string, string | null]>): SavedSection[] {
  const runs = new Map<string, SavedSection & { work: boolean }>()
  const drafts = new Set<string>()
  for (const [key, raw] of entries) {
    if (!raw) continue
    let x: unknown
    try {
      x = JSON.parse(raw)
    } catch {
      continue
    }
    if (!x || typeof x !== 'object' || Array.isArray(x)) continue
    const o = x as Record<string, unknown>
    const run = /^ielts\.run\.([a-z]+)\.(.+)$/.exec(key)
    if (run) {
      const skill = run[1]!
      if (!isSkill(skill) || o.v !== 1) continue
      const mockId = typeof o.mockId === 'string' && /^m[ag]\d+-[a-z0-9]{4,}$/.test(o.mockId) ? o.mockId : null
      const work = draftHasWork({ answers: o.answers, heard: o.heard, spoken: o.spoken, elapsed: o.elapsed })
      runs.set(`${skill}:${run[2]}`, {
        skill,
        id: run[2]!,
        mockId,
        at: typeof o.savedAt === 'number' && Number.isFinite(o.savedAt) ? o.savedAt : 0,
        work,
      })
      continue
    }
    const draft = /^ielts\.draft\.(.+\+.+)$/.exec(key)
    if (draft && draftHasWork({ texts: o })) drafts.add(draft[1]!)
  }
  const out: SavedSection[] = []
  for (const r of runs.values()) {
    const hasDraft = r.skill === 'writing' && drafts.has(r.id)
    if (r.work || hasDraft) out.push({ skill: r.skill, id: r.id, mockId: r.mockId, at: r.at })
  }
  // Bản nháp Writing không có bài lưu kèm (nháp từ bản trước): làm tiếp như bài luyện lẻ
  for (const id of drafts) if (!runs.has(`writing:${id}`)) out.push({ skill: 'writing', id, mockId: null, at: 0 })
  return out
}

/** Đọc toàn bộ localStorage thành cặp khóa/giá trị của IELTS (không có storage thì rỗng). */
export function readIeltsStorage(): [string, string | null][] {
  const out: [string, string | null][] = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && (k.startsWith('ielts.run.') || k.startsWith('ielts.draft.'))) out.push([k, localStorage.getItem(k)])
    }
  } catch {
    // không có storage
  }
  return out
}

/** Đường làm một phần thi (Writing: id "task1+task2"). */
export function sectionPath(skill: IeltsSkill, id: string, mockId: string | null): string {
  const [first, task2] = skill === 'writing' ? id.split('+') : [id]
  const q = new URLSearchParams()
  if (task2) q.set('task2', task2)
  if (mockId) q.set('mock', mockId)
  const qs = q.toString()
  return `/ielts/test/${skill}/${encodeURIComponent(first ?? id)}${qs ? `?${qs}` : ''}`
}

/** Một việc đang dở: một phần thi đã lưu, hoặc lượt thi thử đã xong vài phần. */
export type IeltsResume = SharedResume & { to: string }

/** Bài luyện của một kỹ năng (Nghe/Đọc theo dạng đề/Nói), sắp theo số trong tên ("Test 2" trước "Test 10"). */
export function practiceList(o: Pick<IeltsOverview, 'practice'>, format: IeltsFormat, skill: IeltsSkill) {
  const list: { id: string; title: string }[] =
    skill === 'listening'
      ? o.practice.listening
      : skill === 'reading'
        ? o.practice.reading.filter((r) => r.format === format)
        : skill === 'speaking'
          ? o.practice.speaking
          : []
  return [...list].sort(byTitle)
}

// Chọn đề chưa làm theo tên, hoặc cặp Task 1 và Task 2 cho phần Viết.
export function practicePath(o: IeltsOverview, skill: IeltsSkill): string | null {
  const done = new Set(o.attempts.filter((a) => a.skill === skill).map((a) => a.testId))
  if (skill === 'writing') {
    const t1 = o.practice.writing.filter((w) => w.task === (o.format === 'academic' ? 'ac1' : 'gt1'))
    const t2 = o.practice.writing.filter((w) => w.task === 'task2')
    if (!t1.length || !t2.length) return null
    const i = Math.max(
      0,
      t1.findIndex((w, k) => !done.has(`${w.id}+${t2[k % t2.length]!.id}`)),
    )
    return `/ielts/test/writing/${t1[i]!.id}?task2=${t2[i % t2.length]!.id}`
  }
  const list = practiceList(o, o.format, skill)
  const t = list.find((x) => !done.has(x.id)) ?? list[0]
  return t ? `/ielts/test/${skill}/${encodeURIComponent(t.id)}` : null
}

const sectionTitle = (o: IeltsOverview, s: SavedSection): string | null => {
  if (s.skill === 'writing') {
    const ids = s.id.split('+')
    if (!ids.every((id) => o.practice.writing.some((w) => w.id === id))) return null
    return ids.length > 1 ? 'Writing Task 1 + Task 2' : 'Writing'
  }
  const list: { id: string; title: string }[] = o.practice[s.skill]
  return list.find((t) => t.id === s.id)?.title ?? null
}

/** Mã lượt thi thử → số đề (cùng dạng parseRunId của lib.ts). */
const runN = (id: string | null): { format: IeltsFormat; n: number } | null => {
  const m = id ? /^m(a|g)(\d+)-/.exec(id) : null
  return m ? { format: m[1] === 'g' ? 'general' : 'academic', n: Number(m[2]) } : null
}

/**
 * Gom việc dở của trang chủ: phần thi đã lưu trên máy và lượt thi thử (dạng đề đang chọn) đã xong 1–3 phần.
 * `currentRun(n)`: id lượt thi thử đang chạy của đề n (ielts.mock.<dạng>.<n>); `mockPath`: đường phần kế tiếp.
 */
export function resumeOf(
  o: IeltsOverview,
  saved: readonly SavedSection[],
  currentRun: (n: number) => string | null,
  mockPath: (n: number, skill: IeltsSkill, runId: string) => string | null,
): IeltsResume | null {
  const list: IeltsResume[] = []
  for (const s of saved) {
    const title = sectionTitle(o, s)
    if (!title) continue
    const run = runN(s.mockId)
    // Phần của một lượt thi thử đã nộp rồi thì không còn dở
    if (s.mockId && o.attempts.some((a) => a.mockId === s.mockId && a.skill === s.skill)) continue
    list.push({
      kind: 'draft',
      skill: s.skill,
      title,
      mockN: run?.n ?? null,
      at: s.at,
      to: sectionPath(s.skill, s.id, s.mockId),
    })
  }
  for (const m of o.mocks) {
    const runId = currentRun(m.n)
    if (!runId) continue
    const mine = o.attempts.filter((a) => a.mockId === runId)
    const next = SKILL_ORDER.find((s) => !mine.some((a) => a.skill === s))
    if (!mine.length || !next) continue
    const to = mockPath(m.n, next, runId)
    if (!to) continue
    list.push({
      kind: 'mock',
      mockN: m.n,
      done: new Set(mine.map((a) => a.skill)).size,
      next,
      at: Math.max(...mine.map((a) => Date.parse(a.createdAt) || 0)),
      to,
    })
  }
  return latestResume(list)
}

export type IeltsHomeKind = 'resume' | 'start' | 'practice'
export type IeltsHomeLink = 'guide' | 'mocks'

export interface IeltsHomePlan {
  kind: IeltsHomeKind
  title: T
  detail: T
  action: T
  links: { kind: IeltsHomeLink; label: T }[]
  /** Kỹ năng của việc luyện (start: Nghe) */
  skill?: IeltsSkill
}

const sk = (s: IeltsSkill) => SKILL_NAME[s]

/**
 * "Việc tiếp theo" của trang chủ IELTS: một việc, một nút chính.
 * Thứ tự: bài dở (Làm tiếp) → chưa có bài nào (Bắt đầu bằng một bài Nghe) → kỹ năng chưa làm → kỹ năng thấp nhất.
 */
export function ieltsHomeNext(o: {
  resume: IeltsResume | null
  hasAttempts: boolean
  latest: Record<IeltsSkill, number | null>
  aiAvailable: boolean
  firstListening: { title: string } | null
}): IeltsHomePlan {
  const r = chooseIeltsHome(o)
  if (r.kind === 'draft') {
    const S = sk(r.skill)
    return {
      kind: 'resume',
      title:
        r.mockN !== null
          ? {
              en: `${mockName(r.mockN).en} · ${S.en} in progress`,
              vi: `${mockName(r.mockN).vi} · phần ${S.vi} đang làm dở`,
            }
          : { en: `${r.title} in progress`, vi: `${r.title} đang làm dở` },
      detail:
        r.mockN !== null
          ? { en: 'Your answers and time are kept on this computer', vi: 'Đáp án và giờ đã làm được giữ trên máy này' }
          : {
              en: `${S.en} · your answers and time are kept on this computer`,
              vi: `${S.vi} · đáp án và giờ đã làm được giữ trên máy này`,
            },
      action: { en: 'Continue', vi: 'Làm tiếp' },
      links: [],
      skill: r.skill,
    }
  }
  if (r.kind === 'mock') {
    const S = sk(r.next)
    return {
      kind: 'resume',
      title: {
        en: `${mockName(r.mockN).en} · ${r.done}/4 sections done`,
        vi: `${mockName(r.mockN).vi} · đã xong ${r.done}/4 phần`,
      },
      detail: {
        en: `Next section: ${S.en} · ${IELTS_SKILL_TIME[r.next].en}`,
        vi: `Phần tiếp theo: ${S.vi} · ${IELTS_SKILL_TIME[r.next].vi}`,
      },
      action: { en: `Continue with ${S.en}`, vi: `Làm tiếp phần ${S.vi}` },
      links: [],
      skill: r.next,
    }
  }
  if (r.kind === 'start')
    return {
      kind: 'start',
      title: { en: 'Take one Listening test to get your first band', vi: 'Làm một bài Nghe để có band đầu tiên' },
      detail: o.firstListening
        ? {
            en: `${o.firstListening.title} · ${IELTS_OBJECTIVE_QUESTIONS} questions · marked on this computer`,
            vi: `${o.firstListening.title} · ${IELTS_OBJECTIVE_QUESTIONS} câu · chấm ngay trên máy`,
          }
        : { en: 'Marked on this computer, no AI needed', vi: 'Chấm ngay trên máy, không cần AI' },
      action: {
        en: `Start Listening · ${IELTS_SKILL_TIME.listening.en}`,
        vi: `Làm bài Nghe · ${IELTS_SKILL_TIME.listening.vi}`,
      },
      links: [
        { kind: 'guide', label: { en: 'How bands work', vi: 'Cách tính band' } },
        { kind: 'mocks', label: { en: 'Full mock tests', vi: 'Đề thi thử đầy đủ' } },
      ],
      skill: 'listening',
    }
  const pick = r.skill
  const S = sk(pick)
  const todo = o.latest[pick] === null
  const local = pick === 'listening' || pick === 'reading'
  return {
    kind: 'practice',
    title: todo
      ? { en: `Try the ${S.en} section`, vi: `Làm thử phần ${S.vi}` }
      : { en: `Practise ${S.en} – your lowest skill`, vi: `Luyện ${S.vi} – kỹ năng thấp nhất` },
    detail: todo
      ? {
          en: `No ${S.en} band yet · ${IELTS_SKILL_TIME[pick].en}, ${local ? 'marked on this computer' : 'banded by AI'}`,
          vi: `Chưa có band ${S.vi} · ${IELTS_SKILL_TIME[pick].vi}, chấm ${local ? 'ngay trên máy' : 'bằng AI'}`,
        }
      : {
          en: `Latest band ${(o.latest[pick] ?? 0).toFixed(1)} · ${IELTS_SKILL_TIME[pick].en}`,
          vi: `Band gần nhất ${(o.latest[pick] ?? 0).toFixed(1)} · ${IELTS_SKILL_TIME[pick].vi}`,
        },
    action: {
      en: `Start ${S.en} · ${IELTS_SKILL_TIME[pick].en}`,
      vi: `Làm bài ${S.vi} · ${IELTS_SKILL_TIME[pick].vi}`,
    },
    links: [{ kind: 'mocks', label: { en: 'Full mock tests', vi: 'Đề thi thử đầy đủ' } }],
    skill: pick,
  }
}

/** Trạng thái một đề thi thử trong danh sách (d-en-productive-14: 7 đề phân biệt được). */
export type MockStatus =
  { kind: 'todo'; label: T } | { kind: 'doing'; label: T } | { kind: 'done'; label: T; band: number }

export function mockStatus(o: { done: number; lastOverall: number | null }): MockStatus {
  const status = sharedMockStatus(o)
  const en =
    status.kind === 'doing'
      ? `In progress ${o.done}/4`
      : status.kind === 'done'
        ? `Band ${status.band.toFixed(1)}`
        : 'Not started'
  return { ...status, label: { en, vi: status.label } }
}

/** Dòng phụ của một bài luyện: số câu · thời lượng (Nói: Part 1–3). */
export function practiceMeta(skill: IeltsSkill): T {
  const time = IELTS_SKILL_TIME[skill]
  if (skill === 'speaking') return { en: `Part 1–3 · ${time.en}`, vi: practiceMetaVi(skill, null) }
  return {
    en: `${IELTS_OBJECTIVE_QUESTIONS} questions · ${time.en}`,
    vi: practiceMetaVi(skill, IELTS_OBJECTIVE_QUESTIONS),
  }
}
