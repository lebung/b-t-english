// Mode Code trên điện thoại: luyện thi chứng chỉ Java 1Z0-830 giống desktop (src/modules/code/main/cert.ts)
// Kết quả ghi thành dòng lesson_attempts (module code-cert) cùng định dạng, nên desktop và điện thoại thấy chung tiến độ
import { localDateKey } from '@core/dates'
import { shuffled } from '@core/shuffle'
import bankJson from '@modules/code/content/java-cert.json'
import {
  CERT_AREAS,
  CERT_EXAM,
  type CertAreaCard,
  type CertAreaId,
  type CertBank,
  type CertMockCard,
  type CertQuestion,
} from '@modules/code/shared/cert'
import { z } from 'zod'
import { askAi, type Invoker } from './ai'
import type { PushRow, SyncCache } from './sync'

export const CERT_MODULE = 'code-cert'
export const CERT_XP = { lesson: 20, firstCorrect: 2, mockPerCorrect: 1, mockPassed: 30 }

export const BANK = bankJson as unknown as CertBank
export const BY_ID = new Map(BANK.questions.map((q) => [q.id, q]))

export interface CertRow {
  key: string
  content_ref: string
  details: Record<string, unknown>
  duration_sec: number
  created_at: string
}

const parse = (v: unknown): Record<string, unknown> => {
  if (v && typeof v === 'object') return v as Record<string, unknown>
  if (typeof v !== 'string' || !v) return {}
  try {
    const x = JSON.parse(v) as unknown
    return x && typeof x === 'object' ? (x as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

export const sameIdx = (a: number[], b: number[]) =>
  a.length === b.length && [...a].sort().join() === [...b].sort().join()

// Các dòng lịch sử chứng chỉ (desktop và điện thoại) theo thời gian
export function certRows(cache: SyncCache | null): CertRow[] {
  const out: CertRow[] = []
  for (const [key, r] of Object.entries(cache?.rows.lesson_attempts ?? {})) {
    if (r.deleted || r.data.module !== CERT_MODULE) continue
    out.push({
      key,
      content_ref: String(r.data.content_ref ?? ''),
      details: parse(r.data.details),
      duration_sec: Number(r.data.duration_sec ?? 0) || 0,
      created_at: String(r.data.created_at ?? ''),
    })
  }
  return out.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.key.localeCompare(b.key))
}

export interface CertState {
  read: Set<string>
  latest: Map<string, boolean>
  everCorrect: Set<string>
  mocks: CertRow[]
  xp: number
}

// Bài đã đọc, kết quả mới nhất mỗi câu, câu từng đúng, các bài thi thử (như desktop CertService.state)
export function certState(rows: CertRow[]): CertState {
  const read = new Set<string>()
  const latest = new Map<string, boolean>()
  const everCorrect = new Set<string>()
  const mocks: CertRow[] = []
  let xp = 0
  for (const r of rows) {
    const d = r.details as { xp?: number; correct?: boolean; results?: Record<string, boolean> }
    xp += Number(d.xp ?? 0) || 0
    if (r.content_ref.startsWith('lesson:')) read.add(r.content_ref.slice(7))
    else if (r.content_ref.startsWith('q:')) {
      const id = r.content_ref.slice(2)
      latest.set(id, !!d.correct)
      if (d.correct) everCorrect.add(id)
    } else if (r.content_ref.startsWith('mock:')) {
      mocks.push(r)
      for (const [id, ok] of Object.entries(d.results ?? {})) {
        latest.set(id, ok)
        if (ok) everCorrect.add(id)
      }
    }
  }
  return { read, latest, everCorrect, mocks, xp }
}

// Thẻ từng mảng và danh sách bài thi thử (mới nhất trước)
export function certOverview(s: CertState): { areas: CertAreaCard[]; mocks: (CertMockCard & { key: string })[] } {
  const areas: CertAreaCard[] = CERT_AREAS.map((a) => {
    const qs = BANK.questions.filter((q) => q.area === a.id)
    const answered = qs.filter((q) => s.latest.has(q.id))
    const correct = answered.filter((q) => s.latest.get(q.id)).length
    return {
      id: a.id,
      title: a.title,
      titleEn: a.titleEn,
      questions: qs.length,
      lessonRead: s.read.has(a.id),
      answered: answered.length,
      correct,
      accuracy: answered.length ? correct / answered.length : null,
    }
  })
  const mocks = s.mocks
    .map((r, i) => {
      const d = r.details as { percent?: number; passed?: boolean; correct?: number; total?: number }
      return {
        key: r.key,
        attemptId: i + 1,
        percent: Number(d.percent ?? 0),
        passed: !!d.passed,
        correct: Number(d.correct ?? 0),
        total: Number(d.total ?? 0),
        seconds: r.duration_sec,
        createdAt: r.created_at,
      }
    })
    .reverse()
  return { areas, mocks }
}

// Câu luyện: chưa làm trước, rồi câu sai lần trước, rồi phần còn lại (mỗi nhóm xáo trộn)
export function pickPractice(
  s: CertState,
  areaId: CertAreaId | null,
  count: number,
  rng: () => number = Math.random,
): CertQuestion[] {
  const pool = BANK.questions.filter((q) => !areaId || q.area === areaId)
  const fresh = pool.filter((q) => !s.latest.has(q.id))
  const wrong = pool.filter((q) => s.latest.get(q.id) === false)
  const right = pool.filter((q) => s.latest.get(q.id) === true)
  return [...shuffled(fresh, rng), ...shuffled(wrong, rng), ...shuffled(right, rng)].slice(
    0,
    Math.max(1, Math.min(50, count)),
  )
}

// Thi thử 50 câu chia theo mảng như đề thật; mảng thiếu câu thì bù từ mảng khác
export function pickMock(rng: () => number = Math.random): CertQuestion[] {
  const picked: CertQuestion[] = []
  for (const a of CERT_AREAS) {
    const pool = shuffled(
      BANK.questions.filter((q) => q.area === a.id),
      rng,
    )
    picked.push(...pool.slice(0, a.mock))
  }
  if (picked.length < CERT_EXAM.questions) {
    const rest = shuffled(
      BANK.questions.filter((q) => !picked.includes(q)),
      rng,
    )
    picked.push(...rest.slice(0, CERT_EXAM.questions - picked.length))
  }
  return shuffled(picked, rng)
}

const pushRow = (tbl: string, data: Record<string, unknown>, at: string, uuid: () => string): PushRow => ({
  tbl,
  row_key: `web:${uuid()}`,
  data,
  deleted: false,
  client_updated_at: at,
})

function attemptRow(
  ref: string,
  title: string,
  score: number | null,
  seconds: number,
  details: object,
  now: Date,
  uuid: () => string,
): PushRow {
  const at = now.toISOString()
  return pushRow(
    'lesson_attempts',
    {
      module: CERT_MODULE,
      content_ref: ref,
      title: title.slice(0, 200),
      score,
      duration_sec: Math.max(0, Math.round(seconds)),
      details: JSON.stringify(details),
      created_at: at,
    },
    at,
    uuid,
  )
}

// Ngày này tính vào streak chung (không có XP tiếng Anh)
function activityRow(title: string, ref: string, seconds: number, now: Date, uuid: () => string): PushRow {
  const at = now.toISOString()
  return pushRow(
    'activity_log',
    {
      module: 'code',
      action: 'code_cert',
      title: title.slice(0, 200),
      ref,
      skill: null,
      minutes: Math.max(1, Math.min(180, Math.round(seconds / 60) || 5)),
      xp: 0,
      date: localDateKey(now),
      created_at: at,
      score: 1,
      source: 'web',
    },
    at,
    uuid,
  )
}

// Đánh dấu đã đọc bài của một mảng (XP một lần)
export function markReadRows(
  s: CertState,
  areaId: CertAreaId,
  seconds: number,
  now: Date,
  uuid: () => string,
): PushRow[] {
  const a = CERT_AREAS.find((x) => x.id === areaId)
  if (!a || s.read.has(a.id)) return []
  return [
    attemptRow(`lesson:${a.id}`, `OCP: ${a.titleEn}`, null, seconds, { xp: CERT_XP.lesson }, now, uuid),
    activityRow(`Java OCP: ${a.titleEn}`, `lesson:${a.id}`, seconds, now, uuid),
  ]
}

// Chấm một câu luyện và tạo dòng kết quả
export function checkRows(
  s: CertState,
  q: CertQuestion,
  given: number[],
  now: Date,
  uuid: () => string,
): { correct: boolean; given: number[]; xp: number; rows: PushRow[] } {
  const clean = [...new Set(given)].filter((i) => i >= 0 && i < q.options.length)
  const correct = sameIdx(clean, q.answers)
  const xp = correct && !s.everCorrect.has(q.id) ? CERT_XP.firstCorrect : 0
  return {
    correct,
    given: clean,
    xp,
    rows: [
      attemptRow(`q:${q.id}`, `OCP: ${q.objective}`, correct ? 1 : 0, 0, { correct, given: clean, xp }, now, uuid),
    ],
  }
}

export interface MockOutcome {
  correct: number
  total: number
  percent: number
  passed: boolean
  xp: number
  results: Record<string, boolean>
  given: Record<string, number[]>
  rows: PushRow[]
}

// Chấm bài thi thử, tạo dòng kết quả và nhật ký hoạt động
export function submitMockRows(
  mockId: string,
  qs: CertQuestion[],
  answers: Record<string, number[]>,
  seconds: number,
  now: Date,
  uuid: () => string,
): MockOutcome {
  const results: Record<string, boolean> = {}
  const given: Record<string, number[]> = {}
  for (const q of qs) {
    const g = [...new Set(answers[q.id] ?? [])].filter((i) => i >= 0 && i < q.options.length)
    given[q.id] = g
    results[q.id] = sameIdx(g, q.answers)
  }
  const correct = Object.values(results).filter(Boolean).length
  const total = qs.length
  const percent = total ? Math.round((correct / total) * 100) : 0
  const passed = percent >= CERT_EXAM.passPercent
  const xp = correct * CERT_XP.mockPerCorrect + (passed ? CERT_XP.mockPassed : 0)
  return {
    correct,
    total,
    percent,
    passed,
    xp,
    results,
    given,
    rows: [
      attemptRow(
        `mock:${mockId}`,
        `OCP mock exam ${CERT_EXAM.code}`,
        total ? correct / total : 0,
        seconds,
        { mockId, ids: qs.map((q) => q.id), given, results, correct, total, percent, passed, xp },
        now,
        uuid,
      ),
      activityRow(`Java OCP mock: ${percent}%`, `mock:${mockId}`, seconds, now, uuid),
    ],
  }
}

export const letter = (i: number) => String.fromCharCode(65 + i)

/** Số câu tối thiểu để đạt (68% của 50 câu = 34). */
export const passNeed = (total: number) => Math.ceil((CERT_EXAM.passPercent / 100) * total)

/** Một câu nhận xét: vượt hay còn thiếu bao nhiêu câu so với ngưỡng đạt (cùng giọng với ISTQB). */
export function mockSummary(correct: number, total: number, passed: boolean): string {
  const need = passNeed(total)
  const diff = correct - need
  if (passed)
    return diff > 0 ? `Vượt ngưỡng đạt (${need}/${total}) ${diff} câu.` : `Vừa chạm ngưỡng đạt (${need}/${total}).`
  return `Còn thiếu ${Math.max(1, -diff)} câu để đạt (cần ${need}/${total}).`
}

// Gia sư AI giải thích câu đã làm sai ('code.certExplain', như desktop CertService.explain)
export const CertExplanationSchema = z.object({ explanationVi: z.string().min(1), hint: z.string().min(1) })
export type CertExplanation = z.infer<typeof CertExplanationSchema>

export interface CertExplainInput {
  objective: string
  question: string
  code: string | null
  options: string[]
  given: string
  explanation: string
}

// Đầu vào có cấu trúc: lựa chọn "A. nội dung", đáp án đúng đánh dấu "(đúng)"
export function certExplainInput(q: CertQuestion, given: number[]): CertExplainInput {
  const picked = [...new Set(given)].filter((i) => i >= 0 && i < q.options.length).sort((a, b) => a - b)
  return {
    objective: q.objective,
    question: q.question,
    code: q.code ?? null,
    options: q.options.map((o, i) => `${letter(i)}. ${o.text}${q.answers.includes(i) ? ' (đúng)' : ''}`),
    given: picked.length ? picked.map(letter).join(', ') : '(không chọn)',
    explanation: q.explanation,
  }
}

export const askCertTutor = (client: Invoker, q: CertQuestion, given: number[]) =>
  askAi(client, 'code.certExplain', certExplainInput(q, given), CertExplanationSchema)

// ── Bài làm dở chỉ lưu trên máy (PLAN UX 5.2). Không đổi tên khóa hay dạng giá trị đã có.

/** Bài thi thử đang làm (khóa lq.cert.run.<user>), dạng giữ nguyên từ các bản trước. */
export interface MockRun {
  mockId: string
  ids: string[]
  answers: Record<string, number[]>
  marked: string[]
  startedAt: string
  durationSec: number
}

/** Đọc bài thi thử đang làm; dạng cũ đọc nguyên như trước, hỏng hoặc rỗng là null. */
export function parseMockRun(raw: string | null): MockRun | null {
  try {
    const r = JSON.parse(raw ?? 'null') as MockRun | null
    return r && Array.isArray(r.ids) && r.ids.length ? r : null
  } catch {
    return null
  }
}

/** Lượt luyện theo mảng đang làm (khóa mới lq.cert.practice.<user>, chỉ trên máy, không đồng bộ). */
export interface PracticeRun {
  id: string
  /** Mảng đã chọn; '' là tất cả các mảng. */
  area: CertAreaId | ''
  ids: string[]
  answers: Record<string, number[]>
  /** Câu đã kiểm tra: đúng hay sai. */
  results: Record<string, boolean>
  marked: string[]
  xp: number
  index: number
  durationSec: number
  startedAt: string
  /** Đã kết thúc lượt: trang tổng kết đọc lại từ đây. */
  finishedAt?: string
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

/** Đọc lượt luyện đang làm; trường thiếu lấy mặc định, hỏng hoặc rỗng là null. */
export function parsePracticeRun(raw: string | null): PracticeRun | null {
  try {
    const r = JSON.parse(raw ?? 'null') as unknown
    if (!isObj(r) || !Array.isArray(r.ids)) return null
    const ids = r.ids.filter((x): x is string => typeof x === 'string')
    if (!ids.length) return null
    return {
      id: typeof r.id === 'string' ? r.id : 'practice',
      area: CERT_AREAS.some((a) => a.id === r.area) ? (r.area as CertAreaId) : '',
      ids,
      answers: isObj(r.answers) ? (r.answers as Record<string, number[]>) : {},
      results: isObj(r.results) ? (r.results as Record<string, boolean>) : {},
      marked: Array.isArray(r.marked) ? r.marked.filter((x): x is string => typeof x === 'string') : [],
      xp: typeof r.xp === 'number' ? r.xp : 0,
      index: typeof r.index === 'number' ? Math.min(Math.max(0, Math.floor(r.index)), ids.length - 1) : 0,
      durationSec: typeof r.durationSec === 'number' ? r.durationSec : 0,
      startedAt: typeof r.startedAt === 'string' ? r.startedAt : new Date(0).toISOString(),
      ...(typeof r.finishedAt === 'string' ? { finishedAt: r.finishedAt } : {}),
    }
  } catch {
    return null
  }
}
