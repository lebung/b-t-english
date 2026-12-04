// Gia sư ISTQB trên điện thoại: tìm tài liệu nền (LO, bài học, Glossary) như desktop main/tutor.ts,
// hội thoại lưu ở bảng istqb_tutor_messages (dùng chung với desktop), AI lỗi thì trả lời ghép từ tài liệu
import { z } from 'zod'
import { LESSONS, LO_BY_ID, SYLLABUS } from '@modules/istqb/main/content'
import type { AnswerBy, GlossaryEntry, QuestionExplanation, QuestionOption } from '@modules/istqb/shared/types'
import { GLOSSARY } from '../glossary'
import { jsonCol } from '../progress'
import type { PushRow, SyncCache } from '../sync'
import type { Ask, Clock, Writes } from './types'
import { emptyWrites } from './types'

export const TUTOR_TABLE = 'istqb_tutor_messages'

// SHA-1 đồng bộ (đủ cho mã hội thoại, không dùng cho bảo mật)
function sha1Hex(text: string): string {
  const bytes = new TextEncoder().encode(text)
  const len = bytes.length
  const words = new Uint32Array((((len + 8) >> 6) + 1) * 16)
  for (let i = 0; i < len; i++) words[i >> 2]! |= bytes[i]! << (24 - (i % 4) * 8)
  words[len >> 2]! |= 0x80 << (24 - (len % 4) * 8)
  words[words.length - 1] = len * 8
  let h0 = 0x67452301
  let h1 = 0xefcdab89
  let h2 = 0x98badcfe
  let h3 = 0x10325476
  let h4 = 0xc3d2e1f0
  const w = new Uint32Array(80)
  const rotl = (x: number, n: number) => (x << n) | (x >>> (32 - n))
  for (let off = 0; off < words.length; off += 16) {
    for (let t = 0; t < 16; t++) w[t] = words[off + t]!
    for (let t = 16; t < 80; t++) w[t] = rotl(w[t - 3]! ^ w[t - 8]! ^ w[t - 14]! ^ w[t - 16]!, 1)
    let a = h0
    let b = h1
    let c = h2
    let d = h3
    let e = h4
    for (let t = 0; t < 80; t++) {
      const f = t < 20 ? (b & c) | (~b & d) : t < 40 ? b ^ c ^ d : t < 60 ? (b & c) | (b & d) | (c & d) : b ^ c ^ d
      const k = t < 20 ? 0x5a827999 : t < 40 ? 0x6ed9eba1 : t < 60 ? 0x8f1bbcdc : 0xca62c1d6
      const tmp = (rotl(a, 5) + f + e + k + w[t]!) >>> 0
      e = d
      d = c
      c = rotl(b, 30) >>> 0
      b = a
      a = tmp
    }
    h0 = (h0 + a) >>> 0
    h1 = (h1 + b) >>> 0
    h2 = (h2 + c) >>> 0
    h3 = (h3 + d) >>> 0
    h4 = (h4 + e) >>> 0
  }
  return [h0, h1, h2, h3, h4].map((x) => x.toString(16).padStart(8, '0')).join('')
}

// Mã hội thoại cố định của một câu hỏi (UUID v5 từ id câu), trùng với desktop questionThread
export function questionThread(id: string): string {
  const h = sha1Hex(`istqb-question:${id}`)
  const variant = ((parseInt(h[16]!, 16) & 0x3) | 0x8).toString(16)
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`
}

// Câu người học hỏi: câu đã nộp trong bài (kind attempt) hoặc câu trong ngân hàng (kind bank, có keyBy)
export interface ReviewedQuestion {
  kind: 'attempt' | 'bank'
  lo: string
  stem: string
  options: QuestionOption[]
  correct: string[]
  given: string[]
  syllabusRef: string
  explanation: QuestionExplanation | null
  keyBy: AnswerBy | null
}

export interface GroundLo {
  id: string
  k: number
  section: string
  text: string
  titleVi: string
  summaryVi: string
  trapsVi: string[]
  bodyVi: string
}
export interface GroundTerm {
  name: string
  termVi: string
  definition: string
  explainVi: string
}
export interface TutorInput {
  question: string
  los: GroundLo[]
  terms: GroundTerm[]
  reviewed: ReviewedQuestion | null
  history: { role: 'user' | 'tutor'; text: string }[]
}

export const TutorOutSchema = z.object({
  answerVi: z.string().min(1),
  refs: z.array(z.string()),
  terms: z.array(z.string()),
  followUpVi: z.string(),
  outOfScope: z.boolean(),
  provider: z.string().optional(),
  model: z.string().optional(),
})
export type TutorOutput = z.infer<typeof TutorOutSchema>

// Câu trả lời ghép từ tài liệu (không AI), như desktop groundedAnswer
export function groundedAnswer(input: TutorInput): TutorOutput {
  const parts: string[] = []
  const r = input.reviewed
  if (r) {
    const key = r.correct.map((c) => c.toUpperCase()).join(', ')
    parts.push(
      `**Câu bạn hỏi** (${r.lo}, syllabus mục ${r.syllabusRef}): đáp án đúng là **${key}**` +
        (r.given.length ? `; bạn đã chọn ${r.given.map((g) => g.toUpperCase()).join(', ')}.` : '; bạn đã bỏ trống.'),
    )
    if (r.explanation) {
      parts.push(`${r.explanation.conceptVi}\n\n${r.explanation.explanationVi}`)
      for (const g of r.given.filter((x) => !r.correct.includes(x)))
        if (r.explanation.optionsVi[g]) parts.push(`Phương án ${g.toUpperCase()}: ${r.explanation.optionsVi[g]}`)
    }
  }
  for (const l of input.los.slice(0, 2)) {
    parts.push(
      `**${l.id} (K${l.k}, syllabus mục ${l.section}) – ${l.titleVi}**\n\n${l.summaryVi}` +
        (l.trapsVi.length ? `\n\nBẫy hay gặp trong đề:\n${l.trapsVi.map((t) => `- ${t}`).join('\n')}` : ''),
    )
  }
  for (const t of input.terms.slice(0, 4))
    parts.push(`**${t.name}** (${t.termVi}): ${t.explainVi}\n\n> ISTQB Glossary: "${t.definition}"`)
  const found = parts.length > 0
  if (!found)
    parts.push(
      'Mình chưa tìm thấy nội dung khớp trong syllabus CTFL v4.0.1 và bảng thuật ngữ. Hãy hỏi cụ thể hơn: nêu tên ' +
        'thuật ngữ (ví dụ "boundary value analysis"), mã LO (ví dụ FL-4.2.2) hoặc mở một bài học rồi hỏi từ đó.',
    )
  const lo = input.los[0]
  return {
    answerVi: parts.join('\n\n'),
    refs: input.los.slice(0, 2).map((l) => l.id),
    terms: input.terms.slice(0, 4).map((t) => t.name),
    followUpVi: lo
      ? `Tự kiểm tra: không nhìn lại, hãy giải thích bằng lời của bạn "${lo.text}" và cho một ví dụ thực tế.`
      : '',
    outOfScope: !found,
  }
}

// Truy xuất (như desktop)
const STOP = new Set(
  'the and for with that this what which when how why are is was can does from into about test testing của và là các những một cho với khi thì được không này đó gì nào như thế nào hãy giải thích trong về'.split(
    ' ',
  ),
)
const words = (s: string) =>
  s
    .toLowerCase()
    .split(/[^\p{L}\p{N}-]+/u)
    .filter((w) => w.length >= 3 && !STOP.has(w))

export const LO_GROUND = new Map<string, GroundLo>(
  SYLLABUS.los.map((l) => {
    const lesson = LESSONS[l.id]
    return [
      l.id,
      {
        id: l.id,
        k: l.k,
        section: l.section,
        text: l.text,
        titleVi: lesson?.titleVi ?? l.text,
        summaryVi: lesson?.summaryVi ?? '',
        trapsVi: lesson?.trapsVi ?? [],
        bodyVi: lesson?.bodyVi ?? '',
      },
    ]
  }),
)
const LO_INDEX = SYLLABUS.los.map((l) => {
  const g = LO_GROUND.get(l.id)!
  return { id: l.id, words: new Set(words(`${l.text} ${g.titleVi} ${g.summaryVi}`)) }
})

const ground = (t: GlossaryEntry): GroundTerm => ({
  name: t.name,
  termVi: t.termVi,
  definition: t.definition,
  explainVi: t.explainVi,
})

// Thuật ngữ được nêu trong văn bản (tên Anh, viết tắt hoặc tên Việt), tên dài trước
export function termsIn(text: string): GlossaryEntry[] {
  const low = ` ${text.toLowerCase()} `
  const hit = (s: string) =>
    s.length >= 3 && new RegExp(`[^\\p{L}]${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^\\p{L}]`, 'u').test(low)
  return GLOSSARY.terms
    .filter(
      (t) =>
        hit(t.name.toLowerCase()) ||
        (t.abbreviation && hit(t.abbreviation.toLowerCase())) ||
        hit(t.termVi.toLowerCase()),
    )
    .sort((a, b) => b.name.length - a.name.length)
}

// LO mà câu hỏi nói tới: id/mục được nêu trước, rồi theo độ trùng từ
export function losFor(text: string, terms: GlossaryEntry[]): string[] {
  const named = [...text.matchAll(/(?:FL-)?(\d\.\d\.\d)\b/g)].map((m) => `FL-${m[1]}`).filter((id) => LO_BY_ID.has(id))
  if (named.length) return [...new Set(named)].slice(0, 3)
  const q = new Set([...words(text), ...terms.flatMap((t) => words(t.name))])
  if (!q.size) return []
  return LO_INDEX.map((l) => ({ id: l.id, score: [...q].filter((w) => l.words.has(w)).length }))
    .filter((x) => x.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map((x) => x.id)
}

// Dựng đầu vào gia sư từ câu hỏi, LO đang xem và câu đang xem lại (như desktop TutorService.ask)
export function buildTutorInput(input: {
  text: string
  lo?: string | null
  reviewed: ReviewedQuestion | null
  history: { role: 'user' | 'tutor'; text: string }[]
}): TutorInput {
  const reviewed = input.reviewed
  const context = [input.text, reviewed?.stem ?? '', ...(reviewed?.options.map((o) => o.text) ?? [])].join(' ')
  const terms = termsIn(context).slice(0, 6)
  const loIds = [
    ...new Set([...(input.lo ? [input.lo] : []), ...(reviewed ? [reviewed.lo] : []), ...losFor(input.text, terms)]),
  ]
    .filter((id) => LO_BY_ID.has(id))
    .slice(0, 3)
  // Thuật ngữ của chương bài học giúp khi câu hỏi không nêu thuật ngữ nào
  if (!terms.length && loIds[0]) {
    const info = LO_BY_ID.get(loIds[0])!
    const loText = info.text.toLowerCase()
    terms.push(
      ...GLOSSARY.terms
        .filter((t) => t.chapters.includes(info.chapter) && loText.includes(t.name.toLowerCase()))
        .slice(0, 3),
    )
  }
  return {
    question: input.text,
    los: loIds.map((id) => LO_GROUND.get(id)!),
    terms: terms.map(ground),
    reviewed,
    history: input.history.slice(-6),
  }
}

// Đầu vào gửi máy chủ: cắt gọn tài liệu nền, bỏ giải thích (máy chủ không cần)
export function tutorRequest(t: TutorInput) {
  return {
    question: t.question.slice(0, 1000),
    los: t.los.map((l) => ({
      ...l,
      summaryVi: l.summaryVi.slice(0, 1500),
      trapsVi: l.trapsVi.slice(0, 8).map((x) => x.slice(0, 400)),
      bodyVi: l.bodyVi.slice(0, 1800),
    })),
    terms: t.terms.map((x) => ({
      name: x.name.slice(0, 120),
      termVi: x.termVi.slice(0, 200),
      definition: x.definition.slice(0, 1500),
      explainVi: x.explainVi.slice(0, 1500),
    })),
    reviewed: t.reviewed
      ? {
          kind: t.reviewed.kind,
          lo: t.reviewed.lo,
          stem: t.reviewed.stem.slice(0, 4000),
          options: t.reviewed.options.map((o) => ({ key: o.key, text: o.text.slice(0, 1000) })),
          correct: t.reviewed.correct,
          given: t.reviewed.given,
          syllabusRef: t.reviewed.syllabusRef.slice(0, 12),
          keyBy: t.reviewed.keyBy,
        }
      : null,
    history: t.history.map((m) => ({ role: m.role, text: m.text.slice(0, 1500) })),
  }
}

// Tin nhắn hội thoại (từ bảng đồng bộ hoặc kho riêng trên máy)
export interface TutorMsg {
  key: string
  thread: string
  role: 'user' | 'tutor'
  text: string
  lo: string | null
  refs: string[]
  terms: string[]
  followUp: string | null
  source: 'ai' | 'rules'
  provider: string | null
  model: string | null
  context: Record<string, unknown> | null
  createdAt: string
}

/** Dữ liệu dòng như cột SQLite của desktop (refs, terms, context là chuỗi JSON). */
export type TutorRowData = Record<string, unknown>

export function toMsg(key: string, d: Record<string, unknown>): TutorMsg | null {
  if (typeof d.thread !== 'string' || typeof d.text !== 'string') return null
  return {
    key,
    thread: d.thread,
    role: d.role === 'user' ? 'user' : 'tutor',
    text: d.text,
    lo: typeof d.lo === 'string' ? d.lo : null,
    refs: jsonCol<unknown[]>(d.refs, []).filter((x): x is string => typeof x === 'string'),
    terms: jsonCol<unknown[]>(d.terms, []).filter((x): x is string => typeof x === 'string'),
    followUp: typeof d.follow_up === 'string' && d.follow_up ? d.follow_up : null,
    source: d.source === 'ai' ? 'ai' : 'rules',
    provider: typeof d.provider === 'string' ? d.provider : null,
    model: typeof d.model === 'string' ? d.model : null,
    context: jsonCol<Record<string, unknown> | null>(d.context, null),
    createdAt: String(d.created_at ?? ''),
  }
}

// Thứ tự tin nhắn: theo thời điểm, cùng lúc thì lời người học trước
const byTime = (a: TutorMsg, b: TutorMsg) =>
  a.createdAt.localeCompare(b.createdAt) ||
  (a.role === b.role ? 0 : a.role === 'user' ? -1 : 1) ||
  a.key.localeCompare(b.key, 'en', { numeric: true })

// Mọi tin nhắn: bảng đồng bộ + tin nhắn riêng trên máy (câu nhập riêng)
export function allMessages(cache: SyncCache | null, local: { key: string; data: TutorRowData }[] = []): TutorMsg[] {
  const out: TutorMsg[] = []
  for (const [key, r] of Object.entries(cache?.rows[TUTOR_TABLE] ?? {})) {
    if (r.deleted) continue
    const m = toMsg(key, r.data)
    if (m) out.push(m)
  }
  for (const l of local) {
    const m = toMsg(l.key, l.data)
    if (m) out.push(m)
  }
  return out.sort(byTime)
}

export const threadMessages = (all: TutorMsg[], thread: string) => all.filter((m) => m.thread === thread)

export interface ThreadItem {
  thread: string
  title: string
  messages: number
  updatedAt: string
}

// Hội thoại gần đây, mới nhất trước (tối đa 30 như desktop)
export function threadList(all: TutorMsg[], limit = 30): ThreadItem[] {
  const map = new Map<string, ThreadItem>()
  for (const m of all) {
    const t = map.get(m.thread)
    if (!t) map.set(m.thread, { thread: m.thread, title: m.text.slice(0, 80), messages: 1, updatedAt: m.createdAt })
    else {
      t.messages++
      if (m.createdAt > t.updatedAt) t.updatedAt = m.createdAt
    }
  }
  return [...map.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, limit)
}

// Một dòng tin nhắn đúng cột desktop
export function tutorRow(
  m: {
    thread: string
    role: 'user' | 'tutor'
    text: string
    lo: string | null
    refs?: string[]
    terms?: string[]
    followUp?: string | null
    source: 'ai' | 'rules'
    provider?: string | null
    model?: string | null
    context?: unknown
  },
  at: Date,
  key: string,
): PushRow {
  const iso = at.toISOString()
  return {
    tbl: TUTOR_TABLE,
    row_key: key,
    data: {
      thread: m.thread,
      role: m.role,
      text: m.text,
      lo: m.lo,
      refs: JSON.stringify(m.refs ?? []),
      terms: JSON.stringify(m.terms ?? []),
      follow_up: m.followUp ?? null,
      source: m.source,
      provider: m.provider ?? null,
      model: m.model ?? null,
      context: m.context === undefined ? null : JSON.stringify(m.context),
      created_at: iso,
    },
    deleted: false,
    client_updated_at: iso,
  }
}

export interface AskTutorInput {
  text: string
  /** Hội thoại đang mở (nối tiếp); không có thì mở mới, câu ngân hàng dùng hội thoại riêng của câu. */
  thread?: string | null
  lo?: string | null
  reviewed: ReviewedQuestion | null
  /** Ngữ cảnh lưu kèm lời người học, ví dụ {attemptId, index} hoặc {questionId, version}. */
  context?: Record<string, unknown>
  /** Câu bank: id câu (mã hội thoại cố định). */
  questionId?: string
  /** Hội thoại về câu nhập riêng: lưu trên máy, không đồng bộ. */
  private?: boolean
  messages: TutorMsg[]
}

export interface AskTutorResult extends Writes {
  thread: string
  /** Lỗi AI (nếu có) – câu trả lời khi đó ghép từ tài liệu. */
  aiError: unknown
}

// Hỏi gia sư: AI trả lời theo tài liệu; AI lỗi thì ghép câu trả lời từ tài liệu (như desktop)
export async function askTutor(
  ask: Ask,
  input: AskTutorInput,
  clock: Clock,
  newKey: () => string,
  uuid: () => string,
): Promise<AskTutorResult> {
  const text = input.text.trim()
  if (!text) throw new Error('Hãy nhập câu hỏi.')
  const thread = input.thread ?? (input.questionId ? questionThread(input.questionId) : uuid())
  const history = threadMessages(input.messages, thread)
    .slice(-6)
    .map((m) => ({ role: m.role, text: m.text }))
  const tutorInput = buildTutorInput({ text, lo: input.lo, reviewed: input.reviewed, history })
  const userRow = tutorRow(
    {
      thread,
      role: 'user',
      text,
      lo: input.lo ?? input.reviewed?.lo ?? null,
      source: 'rules',
      context: input.context,
    },
    clock(),
    newKey(),
  )
  let out: TutorOutput
  let source: 'ai' | 'rules' = 'ai'
  let aiError: unknown = null
  try {
    out = await ask('istqb.tutor', tutorRequest(tutorInput), TutorOutSchema)
  } catch (e) {
    aiError = e
    out = groundedAnswer(tutorInput)
    source = 'rules'
  }
  const tutor = tutorRow(
    {
      thread,
      role: 'tutor',
      text: out.answerVi,
      lo: tutorInput.los[0]?.id ?? null,
      refs: out.refs,
      terms: out.terms,
      followUp: out.followUpVi || null,
      source,
      provider: source === 'ai' ? (out.provider ?? 'gemini') : null,
      model: source === 'ai' ? (out.model ?? null) : null,
    },
    clock(),
    newKey(),
  )
  const w = emptyWrites()
  if (input.private) w.localTutor.push(userRow, tutor)
  else w.rows.push(userRow, tutor)
  return { ...w, thread, aiError }
}

// Câu hỏi gợi ý (như desktop)
export const SUGGESTIONS = [
  'Phân biệt error, defect và failure, cho ví dụ',
  'Boundary value analysis 2 giá trị và 3 giá trị khác nhau thế nào?',
  'Khi nào dùng decision table testing thay cho state transition testing?',
  'Test level và test type khác nhau ra sao?',
  'Giải thích 7 nguyên tắc kiểm thử, nguyên tắc nào hay bị hỏi mẹo?',
]
export const loSuggestions = (lo: string) => [`Giải thích ${lo} và cho ví dụ`, `Đề thi hay hỏi mẹo gì ở ${lo}?`]
