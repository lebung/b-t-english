// Gia sư AI của mode ISTQB: trả lời dựa trên giáo trình trích, bài học và Glossary mà app có sẵn
import crypto from 'node:crypto'
import { z } from 'zod'
import type { Kernel } from '../../../main/kernel'
import { JSON_ONLY, jsonPrompt } from '../../../main/kernel/ai/prompt'
import { UserError } from '../../../main/kernel/errors'
import type { AnswerBy, GlossaryEntry, QuestionExplanation, QuestionOption } from '../shared/types'
import type { TutorMessage, TutorThreadItem, TutorThreadView } from '../shared/tutor'
import { LESSONS, LO_BY_ID, SYLLABUS } from './content'
import { GLOSSARY } from './glossary'
import { FLATTERY } from './prompts'

// Câu hỏi người học hỏi: câu đã nộp trong bài thi, hoặc câu trong ngân hàng (có keyBy)
export interface ReviewedQuestion {
  lo: string
  stem: string
  options: QuestionOption[]
  correct: string[]
  given: string[]
  syllabusRef: string
  explanation: QuestionExplanation | null
  keyBy?: AnswerBy | null
}

// Mã hội thoại cố định của một câu hỏi (UUID v5 từ id câu), dùng cho hỏi thêm và phản biện
export function questionThread(id: string): string {
  const h = crypto.createHash('sha1').update(`istqb-question:${id}`).digest('hex')
  const variant = ((parseInt(h[16]!, 16) & 0x3) | 0x8).toString(16)
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`
}

const KEY_BY_EN: Record<AnswerBy, string> = {
  source: 'printed in the source',
  ai: 'solved by AI, the source had no key',
  learner: 'chosen by the learner',
}

interface GroundLo {
  id: string
  k: number
  section: string
  text: string
  titleVi: string
  summaryVi: string
  trapsVi: string[]
  bodyVi: string
}
interface GroundTerm {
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

// Schema câu trả lời của gia sư
export const TutorSchema = z.object({
  answerVi: z.string().min(1).max(4000),
  refs: z.array(z.string().regex(/^FL-\d\.\d\.\d$/)).max(6),
  terms: z.array(z.string().max(80)).max(10),
  followUpVi: z.string().max(400),
  outOfScope: z.boolean(),
})
export type TutorOutput = z.infer<typeof TutorSchema>

// Câu trả lời ghép từ tài liệu (không AI); cũng là mock xác định cho test offline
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

// Prompt gia sư: chỉ được trích LO và thuật ngữ đã cung cấp
export const istqbTutorPrompt = jsonPrompt<TutorInput, TutorOutput>({
  id: 'istqb.tutor',
  version: 2,
  temperature: 0.3,
  maxOutputTokens: 2500,
  schema: TutorSchema,
  build: (input) => ({
    system: [
      'You are a strict, precise ISTQB CTFL v4.0.1 tutor for a Vietnamese learner. Answer in Vietnamese, keeping ISTQB',
      'terms in English (with the Vietnamese name in parentheses the first time). Use Markdown (short paragraphs, lists).',
      'Ground every statement in the MATERIAL below: the syllabus Learning Objectives, the B&T lessons and the ISTQB',
      'Glossary definitions. Quote a Glossary definition verbatim when you define a term. If the question is outside',
      'the CTFL v4.0.1 syllabus or the material does not cover it, say so plainly and set outOfScope=true instead of',
      'guessing. When a reviewed question is given, explain its answer key. If the key was solved by AI or chosen by',
      'the learner and the syllabus clearly supports another option, say so plainly and suggest using "Phản biện"',
      '(dispute) on the question; never change the key yourself. No praise, no encouragement formulas, never promise',
      'an exam result.',
      'Fields: answerVi; refs = ids of the Learning Objectives you used (only ids from the material); terms = Glossary',
      'term names you used (only from the material); followUpVi = ONE short question the learner should answer to check',
      'understanding (no answer given); outOfScope.',
      JSON_ONLY,
    ].join('\n'),
    messages: [
      ...input.history.slice(-6).map((m) => ({
        role: m.role === 'user' ? ('user' as const) : ('assistant' as const),
        content: m.text.slice(0, 1500),
      })),
      {
        role: 'user' as const,
        content: [
          'MATERIAL',
          ...input.los.map(
            (l) =>
              `LO ${l.id} (K${l.k}, section ${l.section}): ${l.text}\nLesson "${l.titleVi}": ${l.summaryVi}\n${l.bodyVi.slice(0, 1800)}\nTraps: ${l.trapsVi.join(' | ')}`,
          ),
          ...input.terms.map((t) => `TERM ${t.name} (${t.termVi}): ${t.definition} | B&T: ${t.explainVi}`),
          ...(input.reviewed
            ? [
                `REVIEWED QUESTION (${input.reviewed.lo}, section ${input.reviewed.syllabusRef}): ${input.reviewed.stem}`,
                ...input.reviewed.options.map((o) => `${o.key}) ${o.text}`),
                `Answer key: ${input.reviewed.correct.join(', ') || '(none yet)'}${input.reviewed.keyBy ? ` (${KEY_BY_EN[input.reviewed.keyBy]})` : ''}${input.reviewed.keyBy === undefined ? `; learner chose: ${input.reviewed.given.join(', ') || '(blank)'}` : ''}`,
              ]
            : []),
          '',
          `LEARNER QUESTION: ${input.question}`,
        ].join('\n'),
      },
    ],
  }),
  check: (input, out) => {
    const los = new Set(input.los.map((l) => l.id))
    for (const r of out.refs) if (!los.has(r)) return `cites ${r}, which is not in the material`
    const terms = new Set(input.terms.map((t) => t.name.toLowerCase()))
    for (const t of out.terms) if (!terms.has(t.toLowerCase())) return `uses term ${t}, which is not in the material`
    if (FLATTERY.test(out.answerVi)) return 'praise or a promised result'
    if (input.reviewed && !input.reviewed.correct.every((c) => out.answerVi.toLowerCase().includes(c)))
      return 'the answer must name the key of the reviewed question'
    return null
  },
  mock: (input) => groundedAnswer(input),
})

// Truy xuất
const STOP = new Set(
  'the and for with that this what which when how why are is was can does from into about test testing của và là các những một cho với khi thì được không này đó gì nào như thế nào hãy giải thích trong về'.split(
    ' ',
  ),
)
// Tách văn bản thành các từ để so độ trùng
const words = (s: string) =>
  s
    .toLowerCase()
    .split(/[^\p{L}\p{N}-]+/u)
    .filter((w) => w.length >= 3 && !STOP.has(w))

const LO_GROUND = new Map<string, GroundLo>(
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

// Dạng thuật ngữ đưa vào prompt làm tài liệu nền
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

// Dịch vụ
interface MessageRow {
  id: number
  thread: string
  role: 'user' | 'tutor'
  text: string
  lo: string | null
  refs: string
  terms: string
  follow_up: string | null
  source: 'ai' | 'rules'
  provider: string | null
  model: string | null
  created_at: string
}
// Chuyển dòng DB thành tin nhắn gia sư
const toMessage = (r: MessageRow): TutorMessage => ({
  id: r.id,
  role: r.role,
  text: r.text,
  lo: r.lo,
  refs: JSON.parse(r.refs) as string[],
  terms: JSON.parse(r.terms) as string[],
  followUp: r.follow_up,
  source: r.source,
  provider: r.provider,
  model: r.model,
  createdAt: r.created_at,
})

// Dịch vụ gia sư: lưu hội thoại và trả lời dựa trên tài liệu có sẵn
export class TutorService {
  constructor(
    private readonly k: Kernel,
    private readonly questionOf: (attemptId: string, index: number) => ReviewedQuestion,
    private readonly bankQuestionOf: (id: string, version: number) => ReviewedQuestion = () => {
      throw new UserError('not_found', 'Không tìm thấy câu hỏi này.')
    },
  ) {}

  // Ghi một tin nhắn vào hội thoại
  private insert(m: Omit<MessageRow, 'id'> & { context?: unknown }) {
    this.k.db.run(
      `INSERT INTO istqb_tutor_messages(thread, role, text, lo, refs, terms, follow_up, source, provider, model, context, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        m.thread,
        m.role,
        m.text,
        m.lo,
        m.refs,
        m.terms,
        m.follow_up,
        m.source,
        m.provider,
        m.model,
        m.context === undefined ? null : JSON.stringify(m.context),
        m.created_at,
      ],
    )
  }

  // Một hội thoại với các tin nhắn
  thread(thread: string): TutorThreadView {
    const rows = this.k.db.all<MessageRow>('SELECT * FROM istqb_tutor_messages WHERE thread = ? ORDER BY id', [thread])
    if (!rows.length) throw new UserError('not_found', 'Không tìm thấy cuộc trò chuyện này.')
    return { thread, title: rows[0]!.text.slice(0, 80), messages: rows.map(toMessage) }
  }

  // Danh sách hội thoại gần đây
  threads(): TutorThreadItem[] {
    return this.k.db
      .all<{ thread: string; title: string; messages: number; updated: string }>(
        `SELECT thread,
                (SELECT text FROM istqb_tutor_messages f WHERE f.thread = m.thread ORDER BY id LIMIT 1) AS title,
                COUNT(*) AS messages, MAX(created_at) AS updated
         FROM istqb_tutor_messages m GROUP BY thread ORDER BY MAX(id) DESC LIMIT 30`,
      )
      .map((r) => ({
        thread: r.thread,
        title: r.title.slice(0, 80),
        messages: Number(r.messages),
        updatedAt: r.updated,
      }))
  }

  // Ghi lượt phản biện (lời người học và phán xử của AI) vào hội thoại của câu
  logDispute(input: {
    questionId: string
    version: number
    lo: string
    text: string
    reply: string
    provider: string
    model: string
  }): TutorThreadView {
    const thread = questionThread(input.questionId)
    const at = this.k.now().toISOString()
    this.insert({
      thread,
      role: 'user',
      text: input.text,
      lo: input.lo,
      refs: '[]',
      terms: '[]',
      follow_up: null,
      source: 'rules',
      provider: null,
      model: null,
      context: { questionId: input.questionId, version: input.version, dispute: true },
      created_at: at,
    })
    this.insert({
      thread,
      role: 'tutor',
      text: input.reply,
      lo: input.lo,
      refs: '[]',
      terms: '[]',
      follow_up: null,
      source: input.provider === 'mock' ? 'rules' : 'ai',
      provider: input.provider,
      model: input.model,
      created_at: at,
    })
    return this.thread(thread)
  }

  async ask(input: {
    thread?: string
    text: string
    lo?: string
    attemptId?: string
    index?: number
    questionId?: string
    version?: number
  }): Promise<TutorThreadView> {
    const text = input.text.trim()
    if (!text) throw new UserError('empty', 'Hãy nhập câu hỏi.')
    const bank = input.questionId !== undefined && input.version !== undefined
    // Câu trong ngân hàng có một hội thoại riêng, nối tiếp qua các lần hỏi và phản biện
    const thread = input.thread ?? (bank ? questionThread(input.questionId!) : crypto.randomUUID())
    const history =
      input.thread || bank
        ? this.k.db
            .all<{ role: 'user' | 'tutor'; text: string }>(
              'SELECT role, text FROM istqb_tutor_messages WHERE thread = ? ORDER BY id DESC LIMIT 6',
              [thread],
            )
            .reverse()
        : []
    const reviewed = bank
      ? this.bankQuestionOf(input.questionId!, input.version!)
      : input.attemptId !== undefined && input.index !== undefined
        ? this.questionOf(input.attemptId, input.index)
        : null
    const context = [text, reviewed?.stem ?? '', ...(reviewed?.options.map((o) => o.text) ?? [])].join(' ')
    const terms = termsIn(context).slice(0, 6)
    const loIds = [
      ...new Set([...(input.lo ? [input.lo] : []), ...(reviewed ? [reviewed.lo] : []), ...losFor(text, terms)]),
    ]
      .filter((id) => LO_BY_ID.has(id))
      .slice(0, 3)
    // Thuật ngữ của chương bài học giúp khi câu hỏi không nêu thuật ngữ nào
    if (!terms.length && loIds[0]) {
      const ch = LO_BY_ID.get(loIds[0])!.chapter
      const loText = LO_BY_ID.get(loIds[0])!.text.toLowerCase()
      terms.push(
        ...GLOSSARY.terms.filter((t) => t.chapters.includes(ch) && loText.includes(t.name.toLowerCase())).slice(0, 3),
      )
    }
    const tutorInput: TutorInput = {
      question: text,
      los: loIds.map((id) => LO_GROUND.get(id)!),
      terms: terms.map(ground),
      reviewed,
      history,
    }
    const now = () => this.k.now().toISOString()
    this.insert({
      thread,
      role: 'user',
      text,
      lo: input.lo ?? reviewed?.lo ?? null,
      refs: '[]',
      terms: '[]',
      follow_up: null,
      source: 'rules',
      provider: null,
      model: null,
      context: bank
        ? { questionId: input.questionId, version: input.version }
        : input.attemptId
          ? { attemptId: input.attemptId, index: input.index }
          : undefined,
      created_at: now(),
    })
    let out: TutorOutput
    let source: 'ai' | 'rules' = 'ai'
    let provider: string | null = null
    let model: string | null = null
    try {
      const res = await this.k.ai.run(istqbTutorPrompt, tutorInput)
      out = res.data
      provider = res.provider
      model = res.model
      if (provider === 'mock') source = 'rules'
    } catch (err) {
      this.k.log.warn(`istqb tutor: AI unavailable, answered from the material (${String(err).slice(0, 200)})`)
      out = groundedAnswer(tutorInput)
      source = 'rules'
    }
    this.insert({
      thread,
      role: 'tutor',
      text: out.answerVi,
      lo: loIds[0] ?? null,
      refs: JSON.stringify(out.refs),
      terms: JSON.stringify(out.terms),
      follow_up: out.followUpVi || null,
      source,
      provider,
      model,
      created_at: now(),
    })
    return this.thread(thread)
  }
}
