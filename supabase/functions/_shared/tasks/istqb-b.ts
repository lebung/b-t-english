// Việc AI cho điện thoại – nhóm istqb-b: gia sư, giải thích sâu, rà soát/sinh/nhập/giải câu hỏi, phản biện đáp án.
// Prompt chép từ desktop (src/modules/istqb/main/prompts.ts, tutor.ts) và giữ nguyên dạng JSON trả về,
// để điện thoại lưu được đúng dòng như desktop. Tài liệu nền (LO, bài học, thuật ngữ) do client gửi kèm đã giới hạn độ dài.
import { generateJson, InvalidOutput, isObj, objList, str, strList, type AiModel } from '../gemini.ts'
import { fromBase64 } from './stt.ts'
import { BadInput, inEnum, inNum, inObj, inStr, inStrList, task, type AiTask } from './types.ts'

const JSON_ONLY =
  'Respond with a single valid JSON object only – no markdown fences, no commentary. Use exactly the fields described.'

// Từ khen ngợi hoặc hứa kết quả (như desktop FLATTERY)
export const FLATTERY =
  /(tuyệt vời|xuất sắc|hoàn hảo|rất giỏi|giỏi lắm|làm tốt lắm|(?<!không )chắc chắn (sẽ )?(đỗ|đậu|đạt)|(?<!không )đảm bảo (đỗ|đậu|đạt)|không thể trượt|guarantee|you will pass|excellent|amazing|perfect)/i

// Văn phong đề thật và thuật ngữ tiếng Việt chính thức (bản sao của src/modules/istqb/shared/style.ts; Deno không import src/)
export const EXAM_STYLE_RULES = [
  'Write like the official ISTQB CTFL v4.0 sample exams:',
  '- Stems such as "Which of the following …", "Which statement BEST describes …", "Which of the following is NOT …",',
  '  "… is MOST likely …", "Based ONLY on the …". Qualifiers in capitals (NOT, LEAST, BEST, MOST, MAINLY, ONLY, TWO).',
  '- All options similar in length, grammatical form and specificity. The correct option must NOT stand out as the',
  '  longest, most detailed or most carefully hedged one; make distractors equally specific instead.',
  '- Distractors: a true statement about a different concept, a reversed relationship, the right activity at the wrong',
  '  level or phase, an over-generalisation. Never wrong only because of an absolute word (always/never/only).',
  '- No "all/none of the above", no trick questions, options mostly 4–20 words.',
].join('\n')
export const VI_TERMS_RULE = [
  'Vietnamese text uses the official Vietnamese CTFL v4.0.1 terms: the Vietnamese term first, the English term in',
  'parentheses at most on first use – lỗi (defect), sự cố (failure), sai sót (error), gỡ lỗi (debugging), rà soát (review),',
  'kiểm thử tĩnh/động, cơ sở kiểm thử (test basis), khía cạnh kiểm thử (test condition), hạng mục bao phủ (coverage item),',
  'phân vùng tương đương, phân tích giá trị biên, kiểm thử dựa trên bảng quyết định, kiểm thử dựa vào chuyển đổi trạng',
  'thái, bao phủ câu lệnh, độ bao phủ nhánh, kiểm thử xác nhận, kiểm thử hồi quy, tiêu chí bắt đầu/kết thúc, mức rủi ro.',
  'Keep "test case", "tester", "user story", "checklist" in English. Never write "khiếm khuyết" or "thất bại" for',
  'defect/failure.',
].join('\n')
export function lengthGiveaway(options: { key: string; text: string }[], answer: string[]): boolean {
  if (answer.length !== 1 || options.length < 3) return false
  const key = options.find((o) => o.key === answer[0])
  if (!key) return false
  const others = Math.max(...options.filter((o) => o !== key).map((o) => o.text.trim().length))
  return key.text.trim().length > others * 1.3 && key.text.trim().length - others >= 15
}
export function lowercaseNegative(stem: string): boolean {
  const ask = stem.split(/\n/).find((l) => /\?\s*$/.test(l.trim())) ?? stem
  return /\bwhich\b[^?]*\b(not|least|except)\b[^?]*\?/i.test(ask) && !/\b(NOT|LEAST|EXCEPT)\b/.test(ask)
}

export const MISCONCEPTIONS = [
  'definition_confusion',
  'concept_confusion',
  'wording_misread',
  'negative_keyword_missed',
  'scenario_misread',
  'technique_misapplied',
  'calculation_error',
  'logic_error',
] as const

export const QUALITY_STAGES = [
  'lo_alignment',
  'k_level',
  'syllabus_scope',
  'single_best_answer',
  'ambiguity',
  'distractor_quality',
  'terminology',
  'language_clarity',
  'negative_wording',
  'scenario_completeness',
] as const

const DIFFICULTIES = ['easy', 'medium', 'hard'] as const
type Difficulty = (typeof DIFFICULTIES)[number]
const KEY = /^[a-e]$/
const LO_ID = /^FL-\d\.\d\.\d$/

/** Ảnh câu hỏi tối đa 4 MB sau giải mã (client thu nhỏ trước khi gửi). */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif']

// Tên model để lưu kèm kết quả như desktop (provider/model)
const modelOf = (ai: AiModel) => {
  const m = (ai as { model?: unknown }).model
  return typeof m === 'string' && m ? m : 'gemini'
}
const meta = (ai: AiModel) => ({ provider: 'gemini', model: modelOf(ai) })
const same = (a: string[], b: string[]) => a.length === b.length && a.every((k) => b.includes(k))

// Đầu vào chung
interface Option {
  key: string
  text: string
}
interface LoInfo {
  id: string
  k: number
  text: string
}

// Danh sách phương án a–e, khoá không trùng
function inOptions(v: unknown, min = 2, max = 5): Option[] {
  const list = (Array.isArray(v) ? v : []).map((o) => {
    const x = inObj(o)
    const key = String(x.key ?? '')
      .trim()
      .toLowerCase()
    if (!KEY.test(key)) throw new BadInput('Phương án không hợp lệ.')
    return { key, text: inStr(x.text, 'nội dung phương án', 1000) }
  })
  if (list.length < min || list.length > max) throw new BadInput('Số phương án không hợp lệ.')
  if (new Set(list.map((o) => o.key)).size !== list.length) throw new BadInput('Phương án bị trùng.')
  return list
}

// Danh sách khoá đáp án nằm trong các phương án
function inKeys(v: unknown, options: Option[], max = 2): string[] {
  const keys = [...new Set(inStrList(v, 5, 2).map((k) => k.toLowerCase()))].sort()
  if (keys.length > max || keys.some((k) => !options.some((o) => o.key === k)))
    throw new BadInput('Đáp án không nằm trong các phương án.')
  return keys
}

function inLo(v: unknown): LoInfo {
  const x = inObj(v)
  const id = inStr(x.id, 'mã LO', 12)
  if (!LO_ID.test(id)) throw new BadInput('Mã Learning Objective không hợp lệ.')
  return { id, k: inNum(x.k, 1, 3, 2), text: inStr(x.text, 'nội dung LO', 400, true) }
}

const inSection = (v: unknown) => inStr(v, 'mục syllabus', 12, true)

// Câu hỏi đưa cho AI (đề, phương án, LO)
interface QuestionInput {
  stem: string
  options: Option[]
  select: number
  lo: LoInfo
  syllabusRef: string
}
function inQuestion(raw: Record<string, unknown>): QuestionInput {
  const options = inOptions(raw.options)
  return {
    stem: inStr(raw.stem, 'đề câu hỏi', 4000),
    options,
    select: inNum(raw.select, 1, 2, 1),
    lo: inLo(raw.lo),
    syllabusRef: inSection(raw.syllabusRef),
  }
}

const questionLines = (q: { stem: string; options: Option[]; lo: LoInfo; syllabusRef: string }) => [
  `LO ${q.lo.id} (K${q.lo.k}): ${q.lo.text}`,
  `Syllabus section: ${q.syllabusRef}`,
  '',
  q.stem,
  ...q.options.map((o) => `${o.key}) ${o.text}`),
]

// Kiểm tra đầu ra
const keysOf = (v: unknown, max: number) =>
  strList(v, max, 4)
    .map((k) => k.toLowerCase())
    .filter((k) => KEY.test(k))
const optionsOut = (v: unknown, min: number, max: number): Option[] => {
  const list = objList(v, 6).map((o) => ({
    key: str(o.key, 2).toLowerCase(),
    text: str(o.text, 600),
  }))
  if (list.length < min || list.length > max) throw new InvalidOutput(`options must have ${min}-${max} items.`)
  if (list.some((o) => !KEY.test(o.key) || !o.text)) throw new InvalidOutput('Each option needs a key a-e and text.')
  if (new Set(list.map((o) => o.key)).size !== list.length) throw new InvalidOutput('Duplicate option keys.')
  return list
}
const recordOut = (v: unknown, maxLen: number): Record<string, string> => {
  const out: Record<string, string> = {}
  if (!isObj(v)) return out
  for (const [k, x] of Object.entries(v)) {
    const key = k.trim().toLowerCase()
    const s = str(x, maxLen)
    if (KEY.test(key) && s) out[key] = s
  }
  return out
}
const miscOut = (v: unknown): Record<string, (typeof MISCONCEPTIONS)[number]> => {
  const out: Record<string, (typeof MISCONCEPTIONS)[number]> = {}
  if (!isObj(v)) return out
  for (const [k, x] of Object.entries(v)) {
    const key = k.trim().toLowerCase()
    if (KEY.test(key) && (MISCONCEPTIONS as readonly string[]).includes(String(x)))
      out[key] = x as (typeof MISCONCEPTIONS)[number]
  }
  return out
}
// Lời giải thích từng phương án phải khớp đáp án (bắt đầu "Đúng:" với đáp án đúng)
function checkOptionsVi(options: Option[], answer: string[], optionsVi: Record<string, string>) {
  for (const o of options) {
    const vi = optionsVi[o.key]
    if (!vi) throw new InvalidOutput(`Option ${o.key} is not explained.`)
    if (/^\s*đúng/i.test(vi) !== answer.includes(o.key))
      throw new InvalidOutput(`The explanation of option ${o.key} contradicts the key.`)
  }
}

// Gia sư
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
type KeyBy = 'source' | 'ai' | 'learner'
export interface TutorTaskInput {
  question: string
  los: GroundLo[]
  terms: GroundTerm[]
  reviewed: {
    kind: 'attempt' | 'bank'
    lo: string
    stem: string
    options: Option[]
    correct: string[]
    given: string[]
    syllabusRef: string
    keyBy: KeyBy | null
  } | null
  history: { role: 'user' | 'tutor'; text: string }[]
}

const KEY_BY_EN: Record<KeyBy, string> = {
  source: 'printed in the source',
  ai: 'solved by AI, the source had no key',
  learner: 'chosen by the learner',
}

export function parseTutorInput(raw: unknown): TutorTaskInput {
  const b = inObj(raw)
  const los = (Array.isArray(b.los) ? b.los : []).slice(0, 3).map((x) => {
    const l = inObj(x)
    const id = inStr(l.id, 'mã LO', 12)
    if (!LO_ID.test(id)) throw new BadInput('Mã Learning Objective không hợp lệ.')
    return {
      id,
      k: inNum(l.k, 1, 3, 2),
      section: inSection(l.section),
      text: inStr(l.text, 'nội dung LO', 400, true),
      titleVi: inStr(l.titleVi, 'tên bài', 300, true),
      summaryVi: inStr(l.summaryVi, 'tóm tắt', 1500, true),
      trapsVi: inStrList(l.trapsVi, 8, 400),
      bodyVi: String(l.bodyVi ?? '').slice(0, 1800),
    }
  })
  const terms = (Array.isArray(b.terms) ? b.terms : []).slice(0, 6).map((x) => {
    const t = inObj(x)
    return {
      name: inStr(t.name, 'thuật ngữ', 120),
      termVi: inStr(t.termVi, 'tên Việt', 200, true),
      definition: inStr(t.definition, 'định nghĩa', 1500, true),
      explainVi: inStr(t.explainVi, 'giải thích', 1500, true),
    }
  })
  let reviewed: TutorTaskInput['reviewed'] = null
  if (b.reviewed) {
    const r = inObj(b.reviewed)
    const options = inOptions(r.options)
    reviewed = {
      kind: r.kind === 'bank' ? 'bank' : 'attempt',
      lo: inStr(r.lo, 'mã LO', 12),
      stem: inStr(r.stem, 'đề câu hỏi', 4000),
      options,
      correct: inKeys(r.correct, options),
      given: inKeys(r.given, options),
      syllabusRef: inSection(r.syllabusRef),
      keyBy: r.keyBy === 'source' || r.keyBy === 'ai' || r.keyBy === 'learner' ? r.keyBy : null,
    }
  }
  const history = (Array.isArray(b.history) ? b.history : []).slice(-6).map((x) => {
    const m = inObj(x)
    return {
      role: m.role === 'user' ? ('user' as const) : ('tutor' as const),
      text: String(m.text ?? '').slice(0, 1500),
    }
  })
  return { question: inStr(b.question, 'câu hỏi', 1000), los, terms, reviewed, history }
}

export interface TutorOut {
  answerVi: string
  refs: string[]
  terms: string[]
  followUpVi: string
  outOfScope: boolean
}

const tutorTask = task<TutorTaskInput, TutorOut & { provider: string; model: string }>({
  parse: parseTutorInput,
  run: async ({ ai }, input) => {
    const r = input.reviewed
    const out = await generateJson(
      ai,
      {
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
          ...input.history.map((m) => ({
            role: m.role === 'user' ? ('user' as const) : ('assistant' as const),
            content: m.text,
          })),
          {
            role: 'user' as const,
            content: [
              'MATERIAL',
              ...input.los.map(
                (l) =>
                  `LO ${l.id} (K${l.k}, section ${l.section}): ${l.text}\nLesson "${l.titleVi}": ${l.summaryVi}\n${l.bodyVi}\nTraps: ${l.trapsVi.join(' | ')}`,
              ),
              ...input.terms.map((t) => `TERM ${t.name} (${t.termVi}): ${t.definition} | B&T: ${t.explainVi}`),
              ...(r
                ? [
                    `REVIEWED QUESTION (${r.lo}, section ${r.syllabusRef}): ${r.stem}`,
                    ...r.options.map((o) => `${o.key}) ${o.text}`),
                    `Answer key: ${r.correct.join(', ') || '(none yet)'}${r.keyBy ? ` (${KEY_BY_EN[r.keyBy]})` : ''}${r.kind === 'attempt' ? `; learner chose: ${r.given.join(', ') || '(blank)'}` : ''}`,
                  ]
                : []),
              '',
              `LEARNER QUESTION: ${input.question}`,
            ].join('\n'),
          },
        ],
        temperature: 0.3,
        maxOutputTokens: 2500,
      },
      (raw): TutorOut => {
        if (!isObj(raw)) throw new InvalidOutput('Expected a JSON object.')
        const answerVi = str(raw.answerVi, 4000, { required: 'answerVi' })
        // Mã LO / thuật ngữ ngoài tài liệu: bỏ khỏi trích dẫn thay vì vứt cả câu trả lời
        const los = new Set(input.los.map((l) => l.id))
        const names = new Set(input.terms.map((t) => t.name.toLowerCase()))
        if (FLATTERY.test(answerVi)) throw new InvalidOutput('No praise and no promised exam result.')
        if (r && !r.correct.every((c) => answerVi.toLowerCase().includes(c)))
          throw new InvalidOutput('The answer must name the key of the reviewed question.')
        return {
          answerVi,
          refs: strList(raw.refs, 6, 12).filter((x) => los.has(x)),
          terms: strList(raw.terms, 10, 80).filter((x) => names.has(x.toLowerCase())),
          followUpVi: str(raw.followUpVi, 400),
          outOfScope: raw.outOfScope === true,
        }
      },
    )
    return { ...out, ...meta(ai) }
  },
})

// Giải thích sâu kèm câu kiểm tra mới
export interface ExplainOut {
  conceptVi: string
  whyCorrectVi: string
  optionsVi: Record<string, string>
  misconceptionVi: string
  syllabusRef: string
  exampleVi: string
  check: { stem: string; options: Option[]; answer: string[]; explanationVi: string }
}
interface ExplainInput {
  stem: string
  options: Option[]
  answer: string[]
  given: string[]
  lo: LoInfo
  syllabusRef: string
}

const explainTask = task<ExplainInput, ExplainOut & { provider: string; model: string }>({
  parse: (raw) => {
    const b = inObj(raw)
    const options = inOptions(b.options)
    const answer = inKeys(b.answer, options)
    if (!answer.length) throw new BadInput('Câu này chưa có đáp án.')
    return {
      stem: inStr(b.stem, 'đề câu hỏi', 4000),
      options,
      answer,
      given: inKeys(b.given, options),
      lo: inLo(b.lo),
      syllabusRef: inSection(b.syllabusRef),
    }
  },
  run: async ({ ai }, input) => {
    const out = await generateJson(
      ai,
      {
        system: [
          'Explain an ISTQB CTFL v4.0.1 question to a Vietnamese learner (Vietnamese, English ISTQB terms in parentheses).',
          'The answer key given is authoritative: never argue for another option. If you believe the key is wrong, still',
          'explain the key and say so in misconceptionVi starting with "CẦN KIỂM TRA:".',
          'Fields: conceptVi (concept tested), whyCorrectVi, optionsVi (EVERY option, starting "Đúng:" or "Sai:" + reason),',
          "misconceptionVi (the likely misunderstanding behind the learner's choice), syllabusRef, exampleVi (a short real",
          'example), check: ONE NEW question (4 options, one correct) on the same concept with a different scenario, to',
          'verify understanding; never reuse the original wording.',
          JSON_ONLY,
        ].join('\n'),
        messages: [
          {
            role: 'user',
            content: [
              `LO ${input.lo.id} (K${input.lo.k}): ${input.lo.text}`,
              `Syllabus section: ${input.syllabusRef}`,
              input.stem,
              ...input.options.map((o) => `${o.key}) ${o.text}`),
              `Answer key: ${input.answer.join(', ')}`,
              `Learner chose: ${input.given.join(', ') || '(no answer)'}`,
            ].join('\n'),
          },
        ],
        temperature: 0.3,
        maxOutputTokens: 3000,
      },
      (raw): ExplainOut => {
        if (!isObj(raw)) throw new InvalidOutput('Expected a JSON object.')
        const optionsVi = recordOut(raw.optionsVi, 500)
        checkOptionsVi(input.options, input.answer, optionsVi)
        const c = isObj(raw.check) ? raw.check : {}
        const check = {
          stem: str(c.stem, 1500, { required: 'check.stem' }),
          options: optionsOut(c.options, 4, 4),
          answer: keysOf(c.answer, 1),
          explanationVi: str(c.explanationVi, 800, { required: 'check.explanationVi' }),
        }
        if (check.stem.length < 10) throw new InvalidOutput('check.stem is too short.')
        if (check.answer.length !== 1 || !check.options.some((o) => o.key === check.answer[0]))
          throw new InvalidOutput('The verification answer must be exactly one of its options.')
        if (check.stem.trim() === input.stem.trim())
          throw new InvalidOutput('The verification question repeats the original.')
        const whyCorrectVi = str(raw.whyCorrectVi, 1200, { required: 'whyCorrectVi' })
        if (FLATTERY.test(whyCorrectVi)) throw new InvalidOutput('No praise in explanations.')
        return {
          conceptVi: str(raw.conceptVi, 500, { required: 'conceptVi' }),
          whyCorrectVi,
          optionsVi,
          misconceptionVi: str(raw.misconceptionVi, 600, { required: 'misconceptionVi' }),
          syllabusRef: str(raw.syllabusRef, 12, { fallback: input.syllabusRef }),
          exampleVi: str(raw.exampleVi, 800, { required: 'exampleVi' }),
          check,
        }
      },
    )
    return { ...out, ...meta(ai) }
  },
})

// Rà soát chất lượng (+ viết giải thích khi cần)
export interface ReviewOut {
  independentAnswer: string[]
  reasoning: string
  stages: { stage: (typeof QUALITY_STAGES)[number]; ok: boolean; note: string }[]
  difficulty: Difficulty
  difficultyReasonVi: string
}
export interface AnnotationOut {
  conceptVi: string
  explanationVi: string
  optionsVi: Record<string, string>
  misconceptions: Record<string, (typeof MISCONCEPTIONS)[number]>
  exampleVi: string
}

async function runReview(ai: AiModel, q: QuestionInput): Promise<ReviewOut> {
  return generateJson(
    ai,
    {
      system: [
        'You are a strict ISTQB CTFL v4.0.1 exam item reviewer. You do NOT see the answer key.',
        `First answer the question yourself (independentAnswer: exactly ${q.select} option key(s)) using only the`,
        'CTFL v4.0.1 syllabus, and explain in "reasoning" (English).',
        'Then judge each of these 10 stages (ok=false with a short note in Vietnamese when there is a problem):',
        'lo_alignment (tests the stated LO), k_level (cognitive level matches the LO), syllabus_scope (answer follows',
        'from the syllabus, no outside knowledge), single_best_answer (exactly the stated number of correct options),',
        'ambiguity, distractor_quality (plausible, no giveaways: the correct option must not be clearly the longest, most',
        'detailed or only hedged one, and distractors must not be wrong only because of an absolute word), terminology',
        '(ISTQB terms used correctly),',
        'language_clarity, negative_wording (NOT in capitals and justified, or no negative), scenario_completeness',
        '(scenario gives every fact needed).',
        'Finally estimate the difficulty for a typical CTFL candidate (easy | medium | hard) and give the reason in',
        'difficultyReasonVi (Vietnamese, one sentence: K-level, number of steps, how close the distractors are).',
        JSON_ONLY,
      ].join('\n'),
      messages: [{ role: 'user', content: questionLines(q).join('\n') }],
      temperature: 0,
      maxOutputTokens: 2500,
    },
    (raw): ReviewOut => {
      if (!isObj(raw)) throw new InvalidOutput('Expected a JSON object.')
      const independentAnswer = [...new Set(keysOf(raw.independentAnswer, 2))].sort()
      if (independentAnswer.length !== q.select)
        throw new InvalidOutput('The independent answer has the wrong number of keys.')
      if (independentAnswer.some((k) => !q.options.some((o) => o.key === k)))
        throw new InvalidOutput('The independent answer is not an option.')
      const stages = objList(raw.stages, 20)
        .map((s) => ({
          stage: str(s.stage, 40) as ReviewOut['stages'][number]['stage'],
          ok: s.ok === true,
          note: str(s.note, 400),
        }))
        .filter((s) => (QUALITY_STAGES as readonly string[]).includes(s.stage))
      if (stages.length !== QUALITY_STAGES.length || new Set(stages.map((s) => s.stage)).size !== QUALITY_STAGES.length)
        throw new InvalidOutput(`Judge every one of the 10 stages once: ${QUALITY_STAGES.join(', ')}.`)
      const difficulty = String(raw.difficulty ?? '') as Difficulty
      if (!DIFFICULTIES.includes(difficulty)) throw new InvalidOutput('difficulty must be easy, medium or hard.')
      return {
        independentAnswer,
        reasoning: str(raw.reasoning, 1500, { required: 'reasoning' }),
        stages,
        difficulty,
        difficultyReasonVi: str(raw.difficultyReasonVi, 400, { required: 'difficultyReasonVi' }),
      }
    },
  )
}

async function runAnnotate(ai: AiModel, q: QuestionInput, answer: string[]): Promise<AnnotationOut> {
  return generateJson(
    ai,
    {
      system: [
        'Write the Vietnamese explanation of an ISTQB CTFL v4.0.1 question for a Vietnamese learner (Vietnamese text,',
        'English ISTQB terms in parentheses). The answer key given is authoritative: explain it, never argue for another',
        'option. Base every reason on the CTFL v4.0.1 syllabus wording.',
        'Fields: conceptVi (the concept tested, one sentence), explanationVi (why the key is correct), optionsVi (EVERY',
        'option, starting with "Đúng:" or "Sai:" and the reason), misconceptions (every WRONG option → one of',
        `${MISCONCEPTIONS.join(', ')}), exampleVi (a short real-world example).`,
        VI_TERMS_RULE,
        JSON_ONLY,
      ].join('\n'),
      messages: [{ role: 'user', content: [...questionLines(q), `Answer key: ${answer.join(', ')}`].join('\n') }],
      temperature: 0.2,
      maxOutputTokens: 3000,
    },
    (raw): AnnotationOut => {
      if (!isObj(raw)) throw new InvalidOutput('Expected a JSON object.')
      const optionsVi = recordOut(raw.optionsVi, 500)
      checkOptionsVi(q.options, answer, optionsVi)
      const misc = miscOut(raw.misconceptions)
      for (const o of q.options)
        if (!answer.includes(o.key) && !misc[o.key])
          throw new InvalidOutput(`Wrong option ${o.key} has no misconception tag.`)
      if (Object.keys(misc).some((k) => answer.includes(k)))
        throw new InvalidOutput('A correct option cannot carry a misconception tag.')
      const explanationVi = str(raw.explanationVi, 1500, { required: 'explanationVi' })
      if (FLATTERY.test(explanationVi)) throw new InvalidOutput('No praise in explanations.')
      return {
        conceptVi: str(raw.conceptVi, 400, { required: 'conceptVi' }),
        explanationVi,
        optionsVi,
        misconceptions: misc,
        exampleVi: str(raw.exampleVi, 600, { required: 'exampleVi' }),
      }
    },
  )
}

/** 'never': chỉ rà soát; 'agree': viết giải thích khi AI giải độc lập ra cùng đáp án; 'always': luôn viết (đáp án in trong nguồn). */
type AnnotateMode = 'never' | 'agree' | 'always'
interface ReviewInput extends QuestionInput {
  answer: string[]
  annotate: AnnotateMode
}

const reviewTask = task<
  ReviewInput,
  {
    review: ReviewOut
    conflict: boolean
    annotation: AnnotationOut | null
    annotateError: string | null
    provider: string
    model: string
  }
>({
  parse: (raw) => {
    const b = inObj(raw)
    const q = inQuestion(b)
    return {
      ...q,
      answer: inKeys(b.answer, q.options),
      annotate: inEnum(b.annotate, ['never', 'agree', 'always'] as const, 'never'),
    }
  },
  run: async ({ ai }, input) => {
    const review = await runReview(ai, input)
    const conflict = input.answer.length > 0 && !same(review.independentAnswer, input.answer)
    let annotation: AnnotationOut | null = null
    let annotateError: string | null = null
    const want = input.answer.length > 0 && (input.annotate === 'always' || (input.annotate === 'agree' && !conflict))
    if (want) {
      try {
        annotation = await runAnnotate(ai, input, input.answer)
      } catch (err) {
        // Rà soát vẫn có giá trị khi chưa viết được giải thích
        annotateError = err instanceof Error ? err.message.slice(0, 200) : 'AI lỗi'
      }
    }
    return { review, conflict, annotation, annotateError, ...meta(ai) }
  },
})

// Sinh câu hỏi cho một LO (+ rà soát độc lập từng câu trong cùng lượt)
export interface GeneratedOut {
  stem: string
  options: Option[]
  answer: string[]
  difficulty: Difficulty
  syllabusRef: string
  conceptVi: string
  explanationVi: string
  optionsVi: Record<string, string>
  misconceptions: Record<string, (typeof MISCONCEPTIONS)[number]>
  exampleVi: string
}
interface GenerateInput {
  lo: LoInfo
  chapterTitle: string
  keywords: string[]
  count: number
  existing: string[]
  target: { misconceptions: string[]; wrongStems: string[] } | null
  review: boolean
}

const bullets = (xs: string[]) => xs.map((s) => `- ${s.slice(0, 200)}`).join('\n')

const generateTask = task<
  GenerateInput,
  { questions: GeneratedOut[]; reviews: (ReviewOut | null)[]; provider: string; model: string }
>({
  parse: (raw) => {
    const b = inObj(raw)
    const t = b.target ? inObj(b.target) : null
    return {
      lo: inLo(b.lo),
      chapterTitle: inStr(b.chapterTitle, 'tên chương', 200, true),
      keywords: inStrList(b.keywords, 40, 80),
      count: inNum(b.count, 1, 5, 3),
      existing: inStrList(b.existing, 15, 400),
      target: t
        ? {
            misconceptions: inStrList(t.misconceptions, 8, 40).filter((m) =>
              (MISCONCEPTIONS as readonly string[]).includes(m),
            ),
            wrongStems: inStrList(t.wrongStems, 5, 400),
          }
        : null,
      review: b.review === true,
    }
  },
  run: async ({ ai }, input) => {
    const out = await generateJson(
      ai,
      {
        system: [
          'You write ORIGINAL practice questions for the ISTQB CTFL v4.0.1 exam. Never copy official sample exam questions,',
          'books or exam dumps. Questions in English; explanations in Vietnamese. The correct answer must follow from the',
          'CTFL v4.0.1 syllabus wording.',
          `Learning Objective ${input.lo.id} (K${input.lo.k}): ${input.lo.text}`,
          `Chapter: ${input.chapterTitle}. Keywords: ${input.keywords.join(', ')}`,
          'K1 = recall, K2 = understand (explain/compare/classify), K3 = apply the technique to a concrete scenario with',
          'computed, double-checked numbers. 4 options a–d with exactly one correct; "Select TWO options." only with 5',
          'options a–e and two correct. Plausible distractors from real misconceptions; no "all of the above".',
          EXAM_STYLE_RULES,
          VI_TERMS_RULE,
          'optionsVi: every option, starting with "Đúng:" or "Sai:" and the reason. misconceptions: every WRONG option →',
          `one of ${MISCONCEPTIONS.join(', ')}.`,
          `Write ${input.count} question(s), each testing a different aspect.`,
          ...(input.target
            ? [
                'DIAGNOSTIC: these questions check whether the learner really understands this LO or only remembers earlier',
                'answers. Use NEW scenarios and wording (never a reworded copy of the questions listed by the user); mix a',
                'conceptual question with an applied one. Build distractors that would attract these recorded misconceptions:',
                input.target.misconceptions.length ? input.target.misconceptions.join(', ') : '(none recorded yet)',
              ]
            : []),
          JSON_ONLY,
        ].join('\n'),
        messages: [
          {
            role: 'user',
            content: [
              input.existing.length
                ? `Do not repeat these existing questions:\n${bullets(input.existing)}`
                : 'Write the questions.',
              input.target?.wrongStems.length
                ? `The learner answered these wrongly (test the same concept in a different situation):\n${bullets(input.target.wrongStems)}`
                : '',
            ]
              .filter(Boolean)
              .join('\n\n'),
          },
        ],
        temperature: 0.7,
        maxOutputTokens: 8000,
      },
      (raw) => {
        if (!isObj(raw)) throw new InvalidOutput('Expected a JSON object {"questions": [...]}.')
        const list = objList(raw.questions, 5)
        if (!list.length) throw new InvalidOutput('questions must contain 1-5 items.')
        return list.map((g): GeneratedOut => {
          const stem = str(g.stem, 3000, { required: 'stem' })
          if (stem.length < 10) throw new InvalidOutput('A stem is too short.')
          const options = optionsOut(g.options, 4, 5)
          const keys = options.map((o) => o.key)
          const answer = [...new Set(keysOf(g.answer, 2))].sort()
          if (!answer.length || answer.some((k) => !keys.includes(k)))
            throw new InvalidOutput('The answer is not an option.')
          if (answer.length === 1 && keys.length !== 4)
            throw new InvalidOutput('Single-answer questions need 4 options.')
          if (answer.length === 2 && (keys.length !== 5 || !/select two/i.test(stem)))
            throw new InvalidOutput('Select TWO needs 5 options and says so.')
          if (lengthGiveaway(options, answer))
            throw new InvalidOutput(
              'The correct option is much longer than every distractor (answer giveaway); balance option lengths.',
            )
          if (lowercaseNegative(stem))
            throw new InvalidOutput('Write NOT/LEAST/EXCEPT in capitals in a negative question.')
          const optionsVi = recordOut(g.optionsVi, 500)
          checkOptionsVi(options, answer, optionsVi)
          const misconceptions = miscOut(g.misconceptions)
          for (const k of keys)
            if (!answer.includes(k) && !misconceptions[k])
              throw new InvalidOutput(`Wrong option ${k} has no misconception tag.`)
          for (const k of answer) delete misconceptions[k]
          if (/all of the above|none of the above/i.test(options.map((o) => o.text).join(' ')))
            throw new InvalidOutput('No "all/none of the above" options.')
          const difficulty = String(g.difficulty ?? '') as Difficulty
          return {
            stem,
            options,
            answer,
            difficulty: DIFFICULTIES.includes(difficulty) ? difficulty : 'medium',
            syllabusRef: str(g.syllabusRef, 12),
            conceptVi: str(g.conceptVi, 400, { required: 'conceptVi' }),
            explanationVi: str(g.explanationVi, 1500, { required: 'explanationVi' }),
            optionsVi,
            misconceptions,
            exampleVi: str(g.exampleVi, 600, { required: 'exampleVi' }),
          }
        })
      },
    )
    // Rà soát độc lập từng câu (lỗi một câu thì câu đó chờ người duyệt)
    const reviews = input.review
      ? await Promise.all(
          out.map((g) =>
            runReview(ai, {
              stem: g.stem,
              options: g.options,
              select: g.answer.length,
              lo: input.lo,
              syllabusRef: g.syllabusRef || input.lo.id.slice(3),
            }).catch(() => null),
          ),
        )
      : out.map(() => null)
    return { questions: out, reviews, ...meta(ai) }
  },
})

// Nhập câu từ ảnh chụp hoặc văn bản dán
export interface ExtractedOut {
  number: string | null
  stem: string
  options: Option[]
  select: number
  sourceAnswer: string[] | null
  lo: string
  k: number
  readable: boolean
}
export interface ExtractInput {
  text: string
  image: { data: Uint8Array; mimeType: string } | null
  los: LoInfo[]
}

export function parseExtractInput(raw: unknown): ExtractInput {
  const b = inObj(raw)
  const text = inStr(b.text, 'nội dung dán', 20_000, true)
  let image: ExtractInput['image'] = null
  if (b.image) {
    const im = inObj(b.image)
    const mimeType = String(im.mimeType ?? '')
      .split(';')[0]!
      .trim()
      .toLowerCase()
    if (!IMAGE_TYPES.includes(mimeType)) throw new BadInput('Định dạng ảnh không hỗ trợ (PNG, JPEG, WebP, HEIC).')
    const data = inStr(im.data, 'ảnh', Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 8)
    let bytes: Uint8Array
    try {
      bytes = fromBase64(data)
    } catch {
      throw new BadInput('Ảnh không hợp lệ.')
    }
    if (bytes.length < 500) throw new BadInput('Ảnh quá nhỏ.')
    if (bytes.length > MAX_IMAGE_BYTES) throw new BadInput('Ảnh quá lớn (tối đa 4 MB).')
    image = { data: bytes, mimeType }
  }
  if (!text && !image) throw new BadInput('Hãy chọn ảnh hoặc dán nội dung câu hỏi.')
  const los = (Array.isArray(b.los) ? b.los : []).slice(0, 200).map(inLo)
  if (!los.length) throw new BadInput('Thiếu danh sách Learning Objective.')
  return { text, image, los }
}

const extractTask = task<ExtractInput, { questions: ExtractedOut[]; provider: string; model: string }>({
  parse: parseExtractInput,
  run: async ({ ai }, input) => {
    const questions = await generateJson(
      ai,
      {
        system: [
          'You transcribe ISTQB CTFL v4.0.1 multiple-choice questions from a screenshot or pasted text, exactly as written.',
          'Copy the stem and options word for word (keep "Select TWO options." and tables as Markdown). Option keys a–e.',
          'sourceAnswer: ONLY the key printed in the source (answer sheet, highlighted/ticked option). Never solve the',
          'question yourself: if the source shows no answer, sourceAnswer is null.',
          'lo/k: the best matching Learning Objective from the list below and its K-level.',
          'readable=false when part of the question is cut off or unreadable; do not guess missing words.',
          'Reply as {"questions": [{number, stem, options: [{key, text}], select, sourceAnswer, lo, k, readable}]}.',
          'Learning Objectives:',
          ...input.los.map((l) => `${l.id} (K${l.k}) ${l.text}`),
          JSON_ONLY,
        ].join('\n'),
        messages: [
          { role: 'user', content: input.text ? `Text:\n${input.text}` : 'Transcribe the questions in the image.' },
        ],
        image: input.image ?? undefined,
        temperature: 0,
        maxOutputTokens: 6000,
      },
      (raw) => {
        if (!isObj(raw)) throw new InvalidOutput('Expected a JSON object {"questions": [...]}.')
        return objList(raw.questions, 20).map((q): ExtractedOut => {
          const options = optionsOut(q.options, 3, 5)
          const keys = options.map((o) => o.key)
          const select = Math.round(Number(q.select)) === 2 ? 2 : 1
          const src =
            q.sourceAnswer === null || q.sourceAnswer === undefined
              ? null
              : [...new Set(keysOf(q.sourceAnswer, 2))].sort()
          const sourceAnswer = src && src.length ? src : null
          if (sourceAnswer && sourceAnswer.some((k) => !keys.includes(k)))
            throw new InvalidOutput('A source answer is not an option.')
          if (sourceAnswer && sourceAnswer.length !== select)
            throw new InvalidOutput('The source answer count differs from select.')
          const stem = str(q.stem, 4000, { required: 'stem' })
          if (stem.length < 5) throw new InvalidOutput('A stem is too short.')
          const lo = str(q.lo, 12)
          if (!/^FL-\d\.\d(\.\d)?$/.test(lo)) throw new InvalidOutput('lo must look like FL-1.2.3.')
          const number = q.number === null || q.number === undefined ? null : str(q.number, 10) || null
          return {
            number,
            stem,
            options,
            select,
            sourceAnswer,
            lo,
            k: Math.min(3, Math.max(1, Math.round(Number(q.k)) || 2)),
            readable: q.readable !== false,
          }
        })
      },
    )
    return { questions, ...meta(ai) }
  },
})

// Tự giải câu nhập vào khi nguồn không có đáp án
export interface SolveOut {
  answer: string[]
  reasoningVi: string
  confidence: 'high' | 'medium' | 'low'
}

const solveTask = task<QuestionInput, SolveOut & { provider: string; model: string }>({
  parse: (raw) => inQuestion(inObj(raw)),
  run: async ({ ai }, input) => {
    const out = await generateJson(
      ai,
      {
        system: [
          'Solve an ISTQB CTFL v4.0.1 multiple-choice question whose source shows no answer key.',
          `answer: exactly ${input.select} option key(s), chosen only from the CTFL v4.0.1 syllabus (no outside knowledge).`,
          'reasoningVi: the reasoning in Vietnamese (English ISTQB terms in parentheses), citing the syllabus idea used.',
          'confidence: low when the question is ambiguous, depends on missing context, or two options are defensible.',
          JSON_ONLY,
        ].join('\n'),
        messages: [{ role: 'user', content: questionLines(input).join('\n') }],
        temperature: 0,
        maxOutputTokens: 1500,
      },
      (raw): SolveOut => {
        if (!isObj(raw)) throw new InvalidOutput('Expected a JSON object.')
        const answer = [...new Set(keysOf(raw.answer, 2))].sort()
        if (answer.length !== input.select) throw new InvalidOutput('The answer has the wrong number of keys.')
        if (answer.some((k) => !input.options.some((o) => o.key === k)))
          throw new InvalidOutput('The answer is not an option.')
        const confidence = String(raw.confidence ?? '')
        return {
          answer,
          reasoningVi: str(raw.reasoningVi, 1500, { required: 'reasoningVi' }),
          confidence: confidence === 'high' || confidence === 'low' ? confidence : 'medium',
        }
      },
    )
    return { ...out, ...meta(ai) }
  },
})

// Phán xử phản biện đáp án (+ viết giải thích mới khi đổi đáp án được)
export interface DisputeOut {
  verdict: 'keep' | 'change' | 'unclear'
  correctAnswer: string[]
  replyVi: string
}
interface DisputeInput extends QuestionInput {
  key: string[]
  keyBy: KeyBy
  proposed: string[]
  reason: string
  /** Đáp án sửa được (AI giải hoặc người học chọn): AI đồng ý thì viết luôn giải thích cho đáp án mới. */
  annotateOnChange: boolean
}

const KEY_BY_DISPUTE: Record<KeyBy, string> = {
  source: 'printed in the source document',
  ai: 'solved by AI (the source had no key)',
  learner: 'chosen by the learner',
}

const disputeTask = task<
  DisputeInput,
  DisputeOut & { annotation: AnnotationOut | null; provider: string; model: string }
>({
  parse: (raw) => {
    const b = inObj(raw)
    const q = inQuestion(b)
    const key = inKeys(b.key, q.options)
    const proposed = inKeys(b.proposed, q.options)
    if (!key.length) throw new BadInput('Câu này chưa có đáp án.')
    if (proposed.length !== q.select) throw new BadInput(`Cần chọn đúng ${q.select} phương án.`)
    if (same(key, proposed)) throw new BadInput('Đáp án bạn chọn trùng đáp án hiện tại.')
    return {
      ...q,
      key,
      keyBy: inEnum(b.keyBy, ['source', 'ai', 'learner'] as const, 'source'),
      proposed,
      reason: inStr(b.reason, 'lý do', 1500),
      annotateOnChange: b.annotateOnChange === true,
    }
  },
  run: async ({ ai }, input) => {
    const out = await generateJson(
      ai,
      {
        system: [
          'You are a neutral ISTQB CTFL v4.0.1 examiner. A learner disputes the answer key of a question.',
          'Re-solve the question from the CTFL v4.0.1 syllabus only, then weigh the learner argument on its merits.',
          'Do not side with the learner to please them, and do not defend the key out of authority.',
          `verdict: "keep" (the current key is right), "change" (the learner's answer is right) or "unclear" (the question`,
          'is ambiguous or both are defensible). correctAnswer: the key(s) you consider correct, exactly',
          `${input.select} option(s) ("keep" → the current key, "change" → the learner's answer).`,
          'replyVi: reply to the learner in Vietnamese (English ISTQB terms in parentheses, Markdown allowed): address',
          'their argument point by point, explain why each of the two answers is or is not correct, cite the syllabus idea.',
          'No praise, no encouragement formulas.',
          JSON_ONLY,
        ].join('\n'),
        messages: [
          {
            role: 'user',
            content: [
              ...questionLines(input),
              '',
              `Current key: ${input.key.join(', ')} (${KEY_BY_DISPUTE[input.keyBy]})`,
              `Learner's answer: ${input.proposed.join(', ')}`,
              `Learner's argument: ${input.reason}`,
            ].join('\n'),
          },
        ],
        temperature: 0,
        maxOutputTokens: 2500,
      },
      (raw): DisputeOut => {
        if (!isObj(raw)) throw new InvalidOutput('Expected a JSON object.')
        const verdict = String(raw.verdict ?? '')
        if (verdict !== 'keep' && verdict !== 'change' && verdict !== 'unclear')
          throw new InvalidOutput('verdict must be keep, change or unclear.')
        const correctAnswer = [...new Set(keysOf(raw.correctAnswer, 2))].sort()
        if (correctAnswer.length !== input.select)
          throw new InvalidOutput('correctAnswer has the wrong number of keys.')
        if (correctAnswer.some((k) => !input.options.some((o) => o.key === k)))
          throw new InvalidOutput('correctAnswer is not an option.')
        if (verdict === 'keep' && !same(correctAnswer, input.key))
          throw new InvalidOutput('keep must return the current key.')
        if (verdict === 'change' && !same(correctAnswer, input.proposed))
          throw new InvalidOutput("change must return the learner's answer.")
        const replyVi = str(raw.replyVi, 3000, { required: 'replyVi' })
        if (FLATTERY.test(replyVi)) throw new InvalidOutput('No praise in the reply.')
        return { verdict, correctAnswer, replyVi }
      },
    )
    let annotation: AnnotationOut | null = null
    if (out.verdict === 'change' && input.annotateOnChange) {
      try {
        annotation = await runAnnotate(ai, input, input.proposed)
      } catch {
        // Đáp án vẫn đổi; "Kiểm tra lại (AI)" sẽ viết giải thích sau
      }
    }
    return { ...out, annotation, ...meta(ai) }
  },
})

export const TASKS: Record<string, AiTask> = {
  'istqb.tutor': tutorTask,
  'istqb.explain': explainTask,
  'istqb.review': reviewTask,
  'istqb.generate': generateTask,
  'istqb.extract': extractTask,
  'istqb.solve': solveTask,
  'istqb.dispute': disputeTask,
}
