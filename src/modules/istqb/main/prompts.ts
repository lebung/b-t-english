// Prompt AI của mode ISTQB: AI không chấm điểm, không đổi đáp án; mọi số liệu lấy từ analysis.ts
import { z } from 'zod'
import { JSON_ONLY, jsonPrompt } from '../../../main/kernel/ai/prompt'
import { CONFIDENCE_VI, MASTERY_BANDS, type Confidence, type ErrorPattern } from '../shared/analysis'
import {
  CORRECTION_VI,
  MISCONCEPTION_VI,
  SCORE_TREND_VI,
  VERDICT_VI,
  type AssessEvidence,
  type ComparisonAttemptEvidence,
  type LoChangeEvidence,
  type WeakLoEvidence,
} from '../shared/report'
import { EXAM_STYLE_RULES, lengthGiveaway, lowercaseNegative, VI_TERMS_RULE } from '../shared/style'
import { MISCONCEPTIONS } from '../shared/types'

const Key = z.string().regex(/^[a-e]$/)
const Option = z.object({ key: Key, text: z.string().min(1).max(600) })
const Misc = z.enum(MISCONCEPTIONS)

// Từ khen ngợi hoặc hứa kết quả; báo cáo chứa chúng bị loại
export const FLATTERY =
  /(tuyệt vời|xuất sắc|hoàn hảo|rất giỏi|giỏi lắm|làm tốt lắm|(?<!không )chắc chắn (sẽ )?(đỗ|đậu|đạt)|(?<!không )đảm bảo (đỗ|đậu|đạt)|không thể trượt|guarantee|you will pass|excellent|amazing|perfect)/i

// Trích xuất câu hỏi (ảnh chụp hoặc văn bản dán)
export const ExtractedSchema = z.object({
  questions: z
    .array(
      z.object({
        number: z.string().max(10).nullable(),
        stem: z.string().min(5).max(4000),
        options: z.array(Option).min(3).max(5),
        select: z.number().int().min(1).max(2),
        sourceAnswer: z.array(Key).max(2).nullable(),
        lo: z.string().regex(/^FL-\d\.\d(\.\d)?$/),
        k: z.number().int().min(1).max(3),
        readable: z.boolean(),
      }),
    )
    .max(20),
})
export type ExtractedOutput = z.infer<typeof ExtractedSchema>

export interface ExtractInput {
  text: string | null
  image: { data: Uint8Array; mimeType: string } | null
  los: { id: string; k: number; text: string }[]
}

// Prompt trích câu hỏi từ ảnh chụp hoặc văn bản
export const istqbExtractPrompt = jsonPrompt<ExtractInput, ExtractedOutput>({
  id: 'istqb.extract',
  version: 1,
  temperature: 0,
  maxOutputTokens: 6000,
  schema: ExtractedSchema,
  build: (input) => ({
    system: [
      'You transcribe ISTQB CTFL v4.0.1 multiple-choice questions from a screenshot or pasted text, exactly as written.',
      'Copy the stem and options word for word (keep "Select TWO options." and tables as Markdown). Option keys a–e.',
      'sourceAnswer: ONLY the key printed in the source (answer sheet, highlighted/ticked option). Never solve the',
      'question yourself: if the source shows no answer, sourceAnswer is null.',
      'lo/k: the best matching Learning Objective from the list below and its K-level.',
      'readable=false when part of the question is cut off or unreadable; do not guess missing words.',
      'Learning Objectives:',
      ...input.los.map((l) => `${l.id} (K${l.k}) ${l.text}`),
      JSON_ONLY,
    ].join('\n'),
    messages: [
      { role: 'user', content: input.text ? `Text:\n${input.text}` : 'Transcribe the questions in the image.' },
    ],
    image: input.image ?? undefined,
  }),
  check: (_input, out) => {
    for (const q of out.questions) {
      const keys = q.options.map((o) => o.key)
      if (new Set(keys).size !== keys.length) return 'duplicate option keys'
      if (q.sourceAnswer && q.sourceAnswer.some((k) => !keys.includes(k))) return 'source answer is not an option'
      if (q.sourceAnswer && q.sourceAnswer.length !== q.select) return 'source answer count differs from select'
    }
    return null
  },
  // Giả lập offline: một câu hỏi từ dòng dài đầu tiên
  mock: (input) => {
    const text = input.text ?? ''
    const stem =
      text
        .split('\n')
        .find((l) => l.trim().length > 10)
        ?.trim() ?? 'Which of the following is a typical test objective?'
    const two = /select two/i.test(text)
    const key = /answer\s*[:=]\s*([a-e](?:\s*,\s*[a-e])*)\b/i
      .exec(text)?.[1]
      ?.split(',')
      .map((k) => k.trim().toLowerCase())
    return {
      questions: [
        {
          number: '1',
          stem,
          options: [
            { key: 'a', text: 'Proving that the test object contains no defects' },
            { key: 'b', text: 'Evaluating work products such as requirements and code' },
            { key: 'c', text: 'Debugging the code to remove the defects found' },
            { key: 'd', text: 'Replacing reviews with dynamic testing' },
            ...(two ? [{ key: 'e', text: 'Building confidence in the quality of the test object' }] : []),
          ],
          select: two ? 2 : 1,
          sourceAnswer: key?.length ? key : null,
          lo: /\bLO\s*[:=]\s*(FL-\d\.\d(?:\.\d)?)/i.exec(text)?.[1] ?? 'FL-1.1.1',
          k: 1,
          readable: true,
        },
      ],
    }
  },
})

// Rà soát chất lượng câu hỏi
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

// Schema kết quả rà soát chất lượng
export const ReviewSchema = z.object({
  independentAnswer: z.array(Key).min(1).max(2),
  reasoning: z.string().min(1).max(1500),
  stages: z.array(z.object({ stage: z.enum(QUALITY_STAGES), ok: z.boolean(), note: z.string().max(400) })).length(10),
  // Giai đoạn 9: ước lượng độ khó cho thí sinh CTFL, kèm lý do ngắn bằng tiếng Việt
  difficulty: z.enum(['easy', 'medium', 'hard']),
  difficultyReasonVi: z.string().min(1).max(400),
})
export type ReviewOutput = z.infer<typeof ReviewSchema>

export interface ReviewInput {
  stem: string
  options: { key: string; text: string }[]
  select: number
  lo: { id: string; k: number; text: string }
  syllabusRef: string
}

// Prompt rà soát chất lượng: reviewer trả lời độc lập rồi so với đáp án
export const istqbReviewPrompt = jsonPrompt<ReviewInput, ReviewOutput>({
  id: 'istqb.review',
  version: 3,
  temperature: 0,
  maxOutputTokens: 2500,
  schema: ReviewSchema,
  build: (input) => ({
    system: [
      'You are a strict ISTQB CTFL v4.0.1 exam item reviewer. You do NOT see the answer key.',
      `First answer the question yourself (independentAnswer: exactly ${input.select} option key(s)) using only the`,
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
    messages: [
      {
        role: 'user',
        content: [
          `LO ${input.lo.id} (K${input.lo.k}): ${input.lo.text}`,
          `Syllabus section: ${input.syllabusRef}`,
          '',
          input.stem,
          ...input.options.map((o) => `${o.key}) ${o.text}`),
        ].join('\n'),
      },
    ],
  }),
  check: (input, out) => {
    if (out.independentAnswer.length !== input.select) return 'independent answer has the wrong number of keys'
    if (out.independentAnswer.some((k) => !input.options.some((o) => o.key === k)))
      return 'independent answer is not an option'
    if (new Set(out.stages.map((s) => s.stage)).size !== QUALITY_STAGES.length) return 'every stage must be judged once'
    return null
  },
  // Offline: "reviewer" giả chọn đáp án đầu tiên; độ khó theo K-level
  mock: (input) => ({
    independentAnswer: input.options.slice(0, input.select).map((o) => o.key),
    reasoning: 'Mock review (offline mode).',
    stages: QUALITY_STAGES.map((stage) => ({ stage, ok: true, note: '' })),
    difficulty: input.lo.k === 1 ? 'easy' : input.lo.k === 3 ? 'hard' : 'medium',
    difficultyReasonVi: `Ước lượng offline theo mức K${input.lo.k} của LO.`,
  }),
})

// Giải thích và thẻ hiểu lầm cho câu nhập vào
export const AnnotationSchema = z.object({
  conceptVi: z.string().min(1).max(400),
  explanationVi: z.string().min(1).max(1500),
  optionsVi: z.record(Key, z.string().min(1).max(500)),
  misconceptions: z.record(Key, Misc),
  exampleVi: z.string().min(1).max(600),
})
export type AnnotationOutput = z.infer<typeof AnnotationSchema>

export interface AnnotateInput {
  stem: string
  options: { key: string; text: string }[]
  answer: string[]
  lo: { id: string; k: number; text: string }
  syllabusRef: string
}

// Prompt viết giải thích và thẻ hiểu lầm cho các lựa chọn sai
export const istqbAnnotatePrompt = jsonPrompt<AnnotateInput, AnnotationOutput>({
  id: 'istqb.annotate',
  version: 1,
  temperature: 0.2,
  maxOutputTokens: 3000,
  schema: AnnotationSchema,
  build: (input) => ({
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
    messages: [
      {
        role: 'user',
        content: [
          `LO ${input.lo.id} (K${input.lo.k}): ${input.lo.text}`,
          `Syllabus section: ${input.syllabusRef}`,
          '',
          input.stem,
          ...input.options.map((o) => `${o.key}) ${o.text}`),
          `Answer key: ${input.answer.join(', ')}`,
        ].join('\n'),
      },
    ],
  }),
  check: (input, out) => {
    for (const o of input.options) {
      const vi = out.optionsVi[o.key]
      if (!vi) return `option ${o.key} is not explained`
      if (/^\s*đúng/i.test(vi) !== input.answer.includes(o.key))
        return `explanation of option ${o.key} contradicts the key`
      if (!input.answer.includes(o.key) && !out.misconceptions[o.key])
        return `wrong option ${o.key} has no misconception tag`
    }
    if (Object.keys(out.misconceptions).some((k) => input.answer.includes(k)))
      return 'a correct option cannot carry a misconception tag'
    if (FLATTERY.test(out.explanationVi)) return 'no praise in explanations'
    return null
  },
  mock: (input) => {
    const tags = ['concept_confusion', 'definition_confusion', 'scenario_misread', 'wording_misread'] as const
    const wrong = input.options.filter((o) => !input.answer.includes(o.key))
    return {
      conceptVi: `Khái niệm của ${input.lo.id} (offline).`,
      explanationVi: `Phương án ${input.answer.join(', ')} đúng theo syllabus mục ${input.syllabusRef} (offline).`,
      optionsVi: Object.fromEntries(
        input.options.map((o) => [
          o.key,
          input.answer.includes(o.key) ? 'Đúng: khớp syllabus.' : 'Sai: không khớp syllabus.',
        ]),
      ),
      misconceptions: Object.fromEntries(wrong.map((o, i) => [o.key, tags[i % tags.length]!])),
      exampleVi: 'Ví dụ minh họa (offline).',
    }
  },
})

// Sinh câu hỏi
export const GeneratedSchema = z.object({
  questions: z
    .array(
      z.object({
        stem: z.string().min(10).max(3000),
        options: z.array(Option).min(4).max(5),
        answer: z.array(Key).min(1).max(2),
        difficulty: z.enum(['easy', 'medium', 'hard']),
        syllabusRef: z.string().max(12),
        conceptVi: z.string().min(1).max(400),
        explanationVi: z.string().min(1).max(1500),
        optionsVi: z.record(Key, z.string().min(1).max(500)),
        misconceptions: z.record(Key, Misc),
        exampleVi: z.string().min(1).max(600),
      }),
    )
    .min(1)
    .max(5),
})
export type GeneratedOutput = z.infer<typeof GeneratedSchema>

export interface GenerateInput {
  lo: { id: string; k: number; text: string }
  chapterTitle: string
  keywords: string[]
  count: number
  existing: string[]
  target?: { misconceptions: string[]; wrongStems: string[] }
}

const bullets = (xs: string[]) => xs.map((s) => `- ${s.slice(0, 200)}`).join('\n')

// Prompt sinh câu hỏi mới cho một LO
export const istqbGeneratePrompt = jsonPrompt<GenerateInput, GeneratedOutput>({
  id: 'istqb.generate',
  version: 3,
  temperature: 0.7,
  maxOutputTokens: 8000,
  schema: GeneratedSchema,
  build: (input) => ({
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
  }),
  check: (_input, out) => {
    for (const q of out.questions) {
      const keys = q.options.map((o) => o.key)
      const select = q.answer.length
      if (new Set(keys).size !== keys.length) return 'duplicate option keys'
      if (q.answer.some((k) => !keys.includes(k))) return 'answer is not an option'
      if (select === 1 && keys.length !== 4) return 'single-answer questions need 4 options'
      if (select === 2 && (keys.length !== 5 || !/select two/i.test(q.stem)))
        return 'Select TWO needs 5 options and says so'
      if (lengthGiveaway(q.options, q.answer))
        return 'the correct option is much longer than every distractor (answer giveaway); balance option lengths'
      if (lowercaseNegative(q.stem)) return 'write NOT/LEAST/EXCEPT in capitals in a negative question'
      for (const k of keys) {
        const vi = q.optionsVi[k]
        if (!vi) return `option ${k} has no explanation`
        const saysRight = /^\s*đúng/i.test(vi)
        if (saysRight !== q.answer.includes(k)) return `explanation of option ${k} contradicts the key`
        if (!q.answer.includes(k) && !q.misconceptions[k]) return `wrong option ${k} has no misconception tag`
      }
      if (
        /all of the above|none of the above/i.test(keys.map((k) => q.options.find((o) => o.key === k)!.text).join(' '))
      )
        return 'no "all/none of the above" options'
    }
    return null
  },
  // Giả lập offline: tối đa năm câu khác hẳn nhau (lời lẽ riêng để qua bước kiểm tra trùng)
  mock: (input) => ({
    questions: Array.from(
      { length: input.count },
      (_, n) => n + input.existing.filter((s) => s.startsWith('[Mock')).length,
    ).map((i) => ({
      stem: [
        `[Mock 1] Which statement best reflects ${input.lo.id}?`,
        `[Mock 2] A bank's payment team asks a tester about ${input.lo.id}. Which advice fits the syllabus?`,
        `[Mock 3] During a retrospective in a car-rental startup, someone summarises ${input.lo.id}. Who is right?`,
        `[Mock 4] An auditor of a hospital system checks ${input.lo.id}. Which observation would they accept?`,
        `[Mock 5] A student preparing for CTFL writes flashcards on ${input.lo.id}. Which card is accurate?`,
      ][i % 5]!,
      options: [
        { key: 'a', text: `Variant ${i + 1}: a correct statement about ${input.lo.text.slice(0, 60)}` },
        {
          key: 'b',
          text: [
            'Confuses two related concepts',
            'Mixes up the roles',
            'Swaps cause and effect',
            'Uses the wrong level',
            'Picks the opposite term',
          ][i % 5]!,
        },
        {
          key: 'c',
          text: [
            'Misreads the definition',
            'Reads the stem too quickly',
            'Forgets the scope',
            'Counts the wrong items',
            'Ignores the context',
          ][i % 5]!,
        },
        {
          key: 'd',
          text: [
            'Applies the idea in the wrong context',
            'Generalises from one case',
            'Treats a heuristic as a rule',
            'Blames the wrong activity',
            'Confuses timing',
          ][i % 5]!,
        },
      ],
      answer: ['a'],
      difficulty: 'medium' as const,
      syllabusRef: input.lo.id.slice(3),
      conceptVi: 'Câu hỏi mẫu (chế độ offline).',
      explanationVi: 'Phương án a đúng theo syllabus.',
      optionsVi: {
        a: 'Đúng: phù hợp syllabus.',
        b: 'Sai: nhầm khái niệm.',
        c: 'Sai: hiểu sai định nghĩa.',
        d: 'Sai: áp dụng sai ngữ cảnh.',
      },
      misconceptions: {
        b: 'concept_confusion' as const,
        c: 'definition_confusion' as const,
        d: 'scenario_misread' as const,
      },
      exampleVi: 'Ví dụ minh họa (offline).',
    })),
  }),
})

// Báo cáo đánh giá nghiêm
const Severity = z.enum(['critical', 'high', 'medium'])
const LoId = z.string().max(12)
const Text = (max: number) => z.string().min(1).max(max)
const ChangeItem = z.object({ lo: LoId, validated: z.boolean(), noteVi: Text(400) })
// Schema báo cáo đánh giá nghiêm
export const AssessmentSchema = z.object({
  summaryVi: Text(1500),
  overall: z.object({
    readiness: z.enum(['not_ready', 'borderline', 'approaching', 'likely_ready']).nullable(),
    scoreTrend: z.enum(['improving', 'flat', 'declining', 'insufficient']),
    scoreTrendVi: Text(600),
    masteryVi: Text(800),
  }),
  strengths: z.array(z.object({ lo: LoId, evidenceVi: Text(400) })).max(10),
  weaknesses: z
    .array(
      z.object({
        lo: LoId,
        evidenceVi: Text(400),
        severity: Severity,
        chapter: z.number().int().min(1).max(6),
        section: z.string().max(8),
        mistakes: z.number().int().min(0),
        misconception: Misc.nullable(),
        correctionVi: Text(400),
      }),
    )
    .max(15),
  patterns: z
    .array(
      z.object({
        kind: z.string().max(40),
        evidenceVi: Text(400),
        strength: z.enum(['confirmed', 'probable', 'hypothesis']),
      }),
    )
    .max(10),
  improvement: z.object({
    summaryVi: Text(800),
    improved: z.array(ChangeItem).max(24),
    unchanged: z.array(ChangeItem).max(24),
    regressed: z.array(ChangeItem).max(24),
  }),
  comparison: z
    .object({
      verdict: z.enum(['improved', 'improved_unverified', 'unchanged', 'regressed']),
      summaryVi: Text(1000),
      realImprovementVi: z.array(Text(400)).max(8),
      noImprovementVi: z.array(Text(400)).max(8),
      regressionVi: z.array(Text(400)).max(8),
      repeatedMistakes: z.array(z.object({ lo: LoId, evidenceVi: Text(400) })).max(12),
      newKnowledge: z.array(z.object({ lo: LoId, evidenceVi: Text(400), validated: z.boolean() })).max(12),
      unresolved: z.array(z.object({ lo: LoId, evidenceVi: Text(400) })).max(12),
      memorisationVi: Text(600),
      timePressureVi: Text(800),
    })
    .nullable(),
  recommendations: z
    .array(
      z.object({
        actionVi: Text(400),
        los: z.array(LoId).max(8),
        whyVi: Text(400),
        sectionRef: z.string().max(8),
        practiceVi: Text(400),
        verifyVi: Text(400),
        reassessVi: Text(300),
      }),
    )
    .min(1)
    .max(8),
  readinessVi: Text(600),
  confidence: z.enum(['insufficient', 'low', 'moderate', 'high']),
  limitationsVi: z.array(Text(400)).max(8),
})
export type AssessmentOutput = z.infer<typeof AssessmentSchema>

export interface AssessInput {
  kind: 'attempt' | 'comparison' | 'gaps' | 'readiness'
  evidence: AssessEvidence
  los: Record<string, string>
  loSections: Record<string, string>
}

// Prompt viết báo cáo từ bằng chứng đã tính sẵn
export const istqbAssessPrompt = jsonPrompt<AssessInput, AssessmentOutput>({
  id: 'istqb.assess',
  version: 2,
  temperature: 0.2,
  maxOutputTokens: 7000,
  schema: AssessmentSchema,
  build: (input) => ({
    system: [
      'You are a strict, evidence-based ISTQB CTFL assessor writing for a Vietnamese learner (Vietnamese text, English',
      'ISTQB terms kept). Your job is to tell the truth about readiness, not to motivate.',
      'Rules:',
      '- Use ONLY the evidence given. Every claim cites the numbers behind it (e.g. "2/6 câu đúng ở FL-4.2.1").',
      '- No praise words, no encouragement filler, no promises of passing. A pass is never guaranteed.',
      '- Never change a computed number, label or trend; copy them exactly where a field asks for them.',
      '- overall: readiness = evidence.readiness.level (null when evidence.readiness is null); scoreTrend =',
      '  evidence.trend.direction; scoreTrendVi cites the trend numbers; masteryVi states evidence.mastery and',
      '  evidence.terminology (or that terminology was not measured) with their limits.',
      '- strengths: ONLY Learning Objectives listed in validatedLos. If that list is empty, strengths is empty.',
      '- weaknesses: ONLY LOs from weakLos, and every LO with recurring=true must be listed. Copy chapter, section,',
      '  mistakes and misconception exactly. severity critical when band is critical or the error recurs.',
      '  correctionVi: a concrete correction of that misconception (what to re-read, how to think differently).',
      '- patterns: keep the given strength label; a one-off error is a hypothesis, never a confirmed weakness.',
      '- improvement: put each LO of evidence.loChanges in the list named by its trend, copying validated; list every',
      '  regressed LO. summaryVi says whether previous weaknesses (wasWeak) improved and whether the improvement was',
      '  validated with new questions. Empty lists when loChanges is empty.',
      '- comparison: ONLY for report type "comparison", otherwise null. verdict = evidence.comparison.verdict. From',
      '  chapters, kLevels and attempts (time, changed answers, late-time accuracy, repeated vs new accuracy) state real',
      '  improvement, no improvement and regression; repeatedMistakes = ALL of evidence.comparison.repeated;',
      '  newKnowledge only from newlyCorrect (copy validated); unresolved only from evidence.comparison.unresolved;',
      '  memorisationVi and timePressureVi from the numbers. If comparable is false, say the scores do not compare',
      '  directly.',
      '- recommendations: a prioritised study plan, most serious gap first. Each: actionVi (what to study), whyVi',
      '  (evidence), sectionRef (the syllabus section of one of its LOs, e.g. "4.2"; "" when it names no LO),',
      '  practiceVi (practice to complete), verifyVi (how to verify understanding, e.g. 3/4 new questions correct),',
      '  reassessVi (when to reassess).',
      '- confidence: exactly the given confidence. Repeat every given limitation in limitationsVi, and add one when',
      '  the evidence is thin.',
      '- Never mention a Learning Objective that is not in the evidence.',
      JSON_ONLY,
    ].join('\n'),
    messages: [
      {
        role: 'user',
        content: `Report type: ${input.kind}\nEvidence:\n${JSON.stringify(input.evidence, null, 1)}\nLO texts:\n${JSON.stringify(input.los)}`,
      },
    ],
  }),
  check: (input, out) => checkAssessment(input, out),
  mock: (input) => mockAssessment(input),
})

const CHANGE_TRENDS = ['improved', 'unchanged', 'regressed'] as const

// Kiểm tra báo cáo: khen ngợi, LO ngoài bằng chứng, số liệu bị đổi; trả về lỗi hoặc null
export function checkAssessment(input: AssessInput, out: AssessmentOutput): string | null {
  const e = input.evidence
  const c = out.comparison
  const changeItems = CHANGE_TRENDS.flatMap((t) => out.improvement[t])
  const all = [
    out.summaryVi,
    out.readinessVi,
    out.overall.scoreTrendVi,
    out.overall.masteryVi,
    ...out.strengths.map((s) => s.evidenceVi),
    ...out.weaknesses.flatMap((w) => [w.evidenceVi, w.correctionVi]),
    ...out.patterns.map((p) => p.evidenceVi),
    out.improvement.summaryVi,
    ...changeItems.map((i) => i.noteVi),
    ...(c
      ? [
          c.summaryVi,
          ...c.realImprovementVi,
          ...c.noImprovementVi,
          ...c.regressionVi,
          ...[...c.repeatedMistakes, ...c.newKnowledge, ...c.unresolved].map((x) => x.evidenceVi),
          c.memorisationVi,
          c.timePressureVi,
        ]
      : []),
    ...out.recommendations.flatMap((r) => [r.actionVi, r.whyVi, r.practiceVi, r.verifyVi, r.reassessVi]),
  ].join('\n')
  if (FLATTERY.test(all)) return 'report uses praise or promises a pass'
  if (out.confidence !== e.confidence) return 'confidence must equal the computed confidence'
  for (const s of out.strengths)
    if (!e.validatedLos.includes(s.lo)) return `strength ${s.lo} is not validated by the evidence`
  const known = new Set(Object.keys(input.los))
  const mentioned = all.match(/FL-\d\.\d\.\d/g) ?? []
  for (const lo of [
    ...mentioned,
    ...out.weaknesses.map((w) => w.lo),
    ...out.recommendations.flatMap((r) => r.los),
    ...changeItems.map((i) => i.lo),
    ...(c ? [...c.repeatedMistakes, ...c.newKnowledge, ...c.unresolved].map((x) => x.lo) : []),
  ])
    if (!known.has(lo)) return `report mentions ${lo}, which is not in the evidence`
  if (/thành thạo|mastery|nắm vững hoàn toàn/i.test(all) && !e.validatedLos.length)
    return 'mastery claimed without validated evidence'
  for (const p of out.patterns) {
    const given = e.patterns.find((x) => x.kind === p.kind)
    if (given && given.strength !== p.strength) return `pattern ${p.kind} must keep strength ${given.strength}`
  }
  if ((e.confidence === 'insufficient' || e.confidence === 'low') && !out.limitationsVi.length)
    return 'thin evidence needs stated limitations'
  if (e.limitations.length > out.limitationsVi.length) return 'every computed limitation must be reported'

  // Giá trị đã tính được sao chép nguyên, không đánh giá lại
  if (out.overall.readiness !== (e.readiness?.level ?? null)) return 'readiness must equal the computed readiness level'
  if (out.overall.scoreTrend !== e.trend.direction) return 'score trend must equal the computed trend'
  const weak = new Map(e.weakLos.map((w) => [w.lo, w]))
  for (const w of out.weaknesses) {
    const g = weak.get(w.lo)
    if (!g) return `weakness ${w.lo} is not a weak LO in the evidence`
    if (w.chapter !== g.chapter || w.section !== g.section)
      return `weakness ${w.lo} must keep chapter ${g.chapter} and section ${g.section}`
    if (w.mistakes !== g.mistakes) return `weakness ${w.lo} must keep ${g.mistakes} mistakes`
    if (w.misconception !== g.misconception) return `weakness ${w.lo} must keep misconception ${g.misconception}`
  }
  for (const g of e.weakLos)
    if (g.recurring && !out.weaknesses.some((w) => w.lo === g.lo)) return `recurring weakness ${g.lo} is missing`
  const changes = new Map(e.loChanges.map((x) => [x.lo, x]))
  for (const t of CHANGE_TRENDS)
    for (const i of out.improvement[t]) {
      const g = changes.get(i.lo)
      if (!g || g.trend !== t) return `${i.lo} is not ${t} in the evidence`
      if (i.validated !== g.validated) return `${i.lo} must keep validated=${g.validated}`
    }
  for (const g of e.loChanges)
    if (g.trend === 'regressed' && !out.improvement.regressed.some((i) => i.lo === g.lo))
      return `regressed ${g.lo} is missing`
  const ce = e.comparison
  if (input.kind === 'comparison' && ce) {
    if (!c) return 'comparison section is missing'
    if (c.verdict !== ce.verdict) return 'comparison verdict must equal the computed verdict'
    const repeated = new Set(ce.repeated.map((x) => x.lo))
    for (const x of c.repeatedMistakes)
      if (!repeated.has(x.lo)) return `${x.lo} is not a repeated mistake in the evidence`
    for (const lo of repeated)
      if (!c.repeatedMistakes.some((x) => x.lo === lo)) return `repeated mistake ${lo} is missing`
    const fresh = new Map(ce.newlyCorrect.map((x) => [x.lo, x]))
    for (const x of c.newKnowledge) {
      const g = fresh.get(x.lo)
      if (!g) return `${x.lo} is not newly correct in the evidence`
      if (x.validated !== g.validated) return `${x.lo} must keep validated=${g.validated}`
    }
    for (const x of c.unresolved)
      if (!ce.unresolved.includes(x.lo)) return `${x.lo} is not an unresolved weakness in the evidence`
  } else if (c) return 'only a comparison report has a comparison section'
  const sections = new Set(Object.values(input.loSections))
  for (const r of out.recommendations) {
    const own = r.los.map((lo) => input.loSections[lo]).filter(Boolean)
    const ok = own.length
      ? own.includes(r.sectionRef)
      : r.sectionRef === '' || sections.has(r.sectionRef) || /^[1-6]$/.test(r.sectionRef)
    if (!ok) return `recommendation section "${r.sectionRef}" does not belong to its LOs`
  }
  return null
}

// Lời báo cáo theo luật (khi không có khóa AI)
const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`)
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)
const pctOf = (c: number, a: number) => (a ? Math.round((c / a) * 100) : 0)
const tally = (t: { correct: number; answered: number }) => `${t.correct}/${t.answered}`
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
// Thay đổi chương hoặc K-level (điểm phần trăm) được coi là thay đổi rõ trong so sánh
const CLEAR_DELTA = 15

// Mức nghiêm trọng của một điểm yếu
const severityOf = (w: WeakLoEvidence) =>
  w.band === 'critical' || w.recurring
    ? ('critical' as const)
    : w.band === 'weak'
      ? ('high' as const)
      : ('medium' as const)

// Mô tả điểm yếu bằng tiếng Việt từ bằng chứng
function weakEvidenceVi(w: WeakLoEvidence): string {
  const parts = [`Đúng ${tally(w)} câu (${pctOf(w.correct, w.answered)}%), sai ${w.mistakes} câu`]
  if (w.recurring) parts.push('sai lặp lại ở ít nhất 2 phiên')
  if (w.unseenAnswered) parts.push(`câu chưa gặp: đúng ${w.unseenCorrect}/${w.unseenAnswered}`)
  if (w.misconception) parts.push(`lỗi hay gặp: “${MISCONCEPTION_VI[w.misconception]}” (${w.misconceptionCount} lần)`)
  return `${parts.join('; ')}.`
}

// Cách sửa phù hợp với điểm yếu
function correctionFor(w: WeakLoEvidence): string {
  if (w.misconception) return CORRECTION_VI[w.misconception]
  const where = `mục ${w.section}${w.sectionTitle ? ` (${w.sectionTitle})` : ''}`
  if (w.k === 3)
    return `Làm lại từng bước áp dụng theo ví dụ trong ${where}, rồi tự giải câu mới trên giấy trước khi xem đáp án.`
  if (w.k === 1) return `Học lại định nghĩa trong ${where} và đối chiếu ISTQB Glossary cho từng thuật ngữ.`
  return `Đọc lại ${where} và tự giải thích bằng ví dụ của mình vì sao phương án đúng là đúng, vì sao các phương án khác sai.`
}

type Rec = AssessmentOutput['recommendations'][number]

// Mục kế hoạch học cho một điểm yếu
function studyRec(w: WeakLoEvidence): Rec {
  const urgent = w.recurring || w.band === 'critical'
  return {
    actionVi: clip(
      `Ôn ${w.lo} – mục ${w.section} ${w.sectionTitle}${w.misconception ? `, tập trung sửa lỗi “${MISCONCEPTION_VI[w.misconception]}”` : ''}.`,
      400,
    ),
    los: [w.lo],
    whyVi: `Đúng ${tally(w)} câu, sai ${w.mistakes}${w.recurring ? ', lỗi lặp lại qua nhiều phiên' : ''}.`,
    sectionRef: w.section,
    practiceVi:
      w.k === 3
        ? `Làm bài chẩn đoán ${w.lo} với 4–6 câu mới; tự giải từng bước trên giấy trước khi chọn đáp án.`
        : `Làm bài chẩn đoán ${w.lo} với ít nhất 4 câu chưa gặp và đọc giải thích của mọi phương án, kể cả câu làm đúng.`,
    verifyVi: `Đúng ít nhất 3/4 câu mới (75%) ở ${w.lo} và giải thích được vì sao từng phương án sai là sai.`,
    reassessVi: urgent
      ? 'Làm lại bài chẩn đoán sau 1–2 ngày, rồi kiểm tra trong đề chuẩn 40 câu tiếp theo.'
      : 'Kiểm tra lại sau 3–5 ngày bằng câu mới, rồi xác nhận trong đề chuẩn 40 câu tiếp theo.',
  }
}

// Mục thay đổi LO cho phần phân tích tiến bộ
function changeItem(c: LoChangeEvidence) {
  const note =
    c.trend === 'improved'
      ? c.validated
        ? ', đã kiểm chứng bằng câu mới'
        : ', chưa kiểm chứng bằng câu mới – có thể do nhớ câu'
      : ''
  return {
    lo: c.lo,
    validated: c.validated,
    noteVi: `${tally(c.before)} → ${tally(c.after)}${note}${c.wasWeak ? ' (từng là điểm yếu)' : ''}.`,
  }
}

// Phần so sánh các bài trong báo cáo theo luật
function comparisonSection(input: AssessInput): AssessmentOutput['comparison'] {
  const e = input.evidence
  const ce = e.comparison
  if (input.kind !== 'comparison' || !ce || !ce.attempts.length) return null
  const first = ce.attempts[0]!
  const last = ce.attempts[ce.attempts.length - 1]!
  const rows = [
    ...ce.chapters.map((r) => ({ label: `Chương ${r.key}`, r })),
    ...ce.kLevels.map((r) => ({ label: `Câu ${r.key}`, r })),
  ].filter((x) => x.r.delta !== null)
  const rowVi = (x: (typeof rows)[number]) =>
    `${x.label}: ${x.r.before}% → ${x.r.after}% (${signed(x.r.delta!)} điểm %)`
  const regression = rows.filter((x) => x.r.delta! <= -CLEAR_DELTA).map(rowVi)
  if (ce.newlyWrong.length)
    regression.push(
      `Trước làm đúng, nay sai: ${ce.newlyWrong
        .slice(0, 8)
        .map((x) => x.lo)
        .join(', ')}.`,
    )
  const timeVi = (label: string, a: ComparisonAttemptEvidence) =>
    `${label}: ${mmss(a.durationSec)}, trung bình ${a.avgTimeSec}s/câu, đổi đáp án ${a.changed} lần (đúng→sai ${a.changedCorrectToWrong}, sai→đúng ${a.changedWrongToCorrect})` +
    (a.lateAnswered
      ? `; 15% thời gian cuối đúng ${a.lateCorrectPct}% (${a.lateAnswered} câu) so với ${a.earlyCorrectPct ?? '–'}% trước đó.`
      : '; không có câu trả lời trong 15% thời gian cuối.')
  const pressured = ce.attempts.filter(
    (a) => a.lateAnswered >= 3 && (a.lateCorrectPct ?? 100) + CLEAR_DELTA <= (a.earlyCorrectPct ?? 0),
  )
  const validated = ce.newlyCorrect.filter((x) => x.validated).length
  return {
    verdict: ce.verdict,
    summaryVi: clip(
      `${VERDICT_VI[ce.verdict]}: điểm ${first.pct}% → ${last.pct}% (${signed(ce.scoreDeltaPct)} điểm %). ` +
        (ce.comparable
          ? 'Bài đầu và bài cuối so sánh được trực tiếp. '
          : 'Bài đầu và bài cuối không so sánh trực tiếp được (xem giới hạn bên dưới). ') +
        `${ce.repeated.length} LO sai lặp lại, ${ce.newlyCorrect.length} LO trước sai nay đúng (${validated} trên câu mới), ` +
        `${ce.newlyWrong.length} LO trước đúng nay sai.`,
      1000,
    ),
    realImprovementVi: rows
      .filter((x) => x.r.delta! >= CLEAR_DELTA)
      .slice(0, 8)
      .map((x) => `${rowVi(x)}${ce.verdict === 'improved' ? '.' : ' – chưa kiểm chứng được (xem giới hạn so sánh).'}`),
    noImprovementVi: rows
      .filter((x) => Math.abs(x.r.delta!) < CLEAR_DELTA && (x.r.after ?? 0) < 65)
      .slice(0, 8)
      .map((x) => `${rowVi(x)} – vẫn dưới 65%.`),
    regressionVi: regression.slice(0, 8),
    repeatedMistakes: ce.repeated.map((x) => ({
      lo: x.lo,
      evidenceVi: `Sai ở cả hai bài: ${tally(x.before)} → ${tally(x.after)}.`,
    })),
    newKnowledge: ce.newlyCorrect.map((x) => ({
      lo: x.lo,
      validated: x.validated,
      evidenceVi: `${tally(x.before)} → ${tally(x.after)}${x.validated ? ', đúng trên câu mới' : ', đúng trên câu đã gặp – có thể do nhớ đáp án'}.`,
    })),
    unresolved: ce.unresolved.map((lo) => {
      const w = e.weakLos.find((x) => x.lo === lo)
      return {
        lo,
        evidenceVi: w
          ? `Gộp các bài: đúng ${tally(w)} (${pctOf(w.correct, w.answered)}%), bài cuối vẫn sai.`
          : 'Bài cuối vẫn sai.',
      }
    }),
    memorisationVi: last.repeated
      ? `Bài cuối có ${last.repeated} câu đã gặp: đúng ${last.repeatPct}% so với ${last.newPct ?? '–'}% ở câu mới.` +
        (last.possibleMemorisation
          ? ' Chênh lệch lớn – phần điểm tăng có thể do nhớ đáp án.'
          : ' Chưa thấy dấu hiệu nhớ câu rõ rệt.')
      : 'Bài cuối không có câu đã gặp, nên điểm phản ánh câu mới.',
    timePressureVi: clip(
      `${timeVi('Bài đầu', first)} ${timeVi('Bài cuối', last)} ` +
        (pressured.length
          ? 'Áp lực thời gian làm giảm rõ độ chính xác ở cuối bài.'
          : 'Không thấy áp lực thời gian ảnh hưởng rõ đến kết quả.'),
      800,
    ),
  }
}

// Lời báo cáo xác định từ bằng chứng: bản báo cáo thật khi không có khóa AI
export function mockAssessment(input: AssessInput): AssessmentOutput {
  const e = input.evidence
  const weak = [...e.weakLos].sort(
    (a, b) =>
      Number(b.recurring) - Number(a.recurring) ||
      pctOf(a.correct, a.answered) - pctOf(b.correct, b.answered) ||
      b.mistakes - a.mistakes,
  )
  const comparison = comparisonSection(input)

  // Tổng quan
  const t = e.trend
  const scoreTrendVi =
    t.direction === 'insufficient'
      ? `Chưa tính được xu hướng điểm: mới có ${t.standardAttempts} đề chuẩn 40 câu (cần ít nhất 2).`
      : `${t.standardAttempts} đề chuẩn 40 câu: lần đầu ${t.firstPct}%, gần nhất ${t.latestPct}%, trung bình ${t.avgPct}%, ` +
        `cao nhất ${t.bestPct}%. Xu hướng ${lower(SCORE_TREND_VI[t.direction])} (${signed(t.improvementPerExam ?? 0)} điểm %/đề, ` +
        `${lower(CONFIDENCE_VI[t.confidence])}).`
  const m = e.mastery
  const capped = m.band && (m.band === 'strong' || m.band === 'potential') && !e.validatedLos.length ? 'good' : m.band
  const bandVi = MASTERY_BANDS.find((b) => b.band === capped)?.vi ?? ''
  const term = e.terminology
  const masteryVi = [
    m.answered
      ? `Ước lượng hiện tại: đúng ${m.correct}/${m.answered} câu đã trả lời (${m.pct}%), đã kiểm tra ${m.losTested}/${m.losTotal} LO – mức “${bandVi}”.`
      : 'Chưa có câu trả lời nào để ước lượng mức hiểu.',
    e.validatedLos.length
      ? `${e.validatedLos.length} LO đã đủ bằng chứng để coi là điểm mạnh.`
      : 'Chưa LO nào đủ bằng chứng để coi là điểm mạnh (cần ít nhất 3 phiên, 4 câu mới, không sai lặp lại).',
    term
      ? `Thuật ngữ: đúng ${term.correct}/${term.answered} lượt luyện (${term.pct}%, ${term.termsPractised} thuật ngữ, ${lower(CONFIDENCE_VI[term.confidence])})${term.weakest.length ? `; hay sai: ${term.weakest.slice(0, 3).join(', ')}` : ''}.`
      : 'Chưa luyện thuật ngữ nên chưa đo được độ chính xác thuật ngữ.',
  ].join(' ')

  // Phân tích tiến bộ
  const byTrend = (tr: LoChangeEvidence['trend']) => e.loChanges.filter((c) => c.trend === tr).map(changeItem)
  const improved = byTrend('improved')
  const unchanged = byTrend('unchanged')
  const regressed = byTrend('regressed')
  const prev = e.loChanges.filter((c) => c.wasWeak)
  const prevUp = prev.filter((c) => c.trend === 'improved')
  const ce = e.comparison
  const improvementSummary = !e.loChanges.length
    ? ce && input.kind === 'comparison'
      ? `Mỗi LO có quá ít câu ở mỗi bài để kết luận xu hướng theo LO. Ở mức từng câu: ${ce.newlyCorrect.length} LO trước sai nay đúng ` +
        `(${ce.newlyCorrect.filter((x) => x.validated).length} trên câu mới), ${ce.repeated.length} LO sai lặp lại, ` +
        `${ce.newlyWrong.length} LO trước đúng nay sai (xem phần so sánh).`
      : `Chưa đủ dữ liệu để đánh giá tiến bộ theo LO (${e.changeBasis}): cần ít nhất 2 câu trả lời cho cùng một LO ở cả giai đoạn trước và sau.`
    : `So sánh ${e.changeBasis}: ${improved.length} LO tiến bộ (${improved.filter((i) => i.validated).length} đã kiểm chứng bằng câu mới), ` +
      `${unchanged.length} không đổi, ${regressed.length} giảm. ` +
      (prev.length
        ? `Điểm yếu trước đây: ${prevUp.length}/${prev.length} LO đã cải thiện` +
          (prevUp.length ? ` (${prevUp.filter((c) => c.validated).length} được kiểm chứng bằng câu mới)` : '') +
          `, ${prev.length - prevUp.length} LO chưa cải thiện.`
        : 'Không có LO nào dưới 65% ở giai đoạn trước để theo dõi.')

  // Kế hoạch học, nghiêm trọng nhất trước
  const recs: Rec[] = weak.slice(0, 4).map(studyRec)
  for (const c of e.loChanges.filter((x) => x.trend === 'regressed' && !weak.some((w) => w.lo === x.lo)).slice(0, 1))
    recs.push({
      actionVi: `Ôn lại ${c.lo} – mục ${input.loSections[c.lo] ?? ''}: kết quả đang giảm.`,
      los: [c.lo],
      whyVi: `Từ ${tally(c.before)} xuống ${tally(c.after)} câu đúng.`,
      sectionRef: input.loSections[c.lo] ?? '',
      practiceVi: `Làm bài chẩn đoán ${c.lo} với câu chưa gặp.`,
      verifyVi: `Đúng ít nhất 3/4 câu mới ở ${c.lo}.`,
      reassessVi: 'Kiểm tra lại sau 3–5 ngày.',
    })
  if (!term || (term.pct ?? 0) < 65)
    recs.push({
      actionVi: 'Luyện thuật ngữ ISTQB (định nghĩa ↔ thuật ngữ) trong trang Thuật ngữ.',
      los: [],
      whyVi: term
        ? `Độ chính xác thuật ngữ ${term.pct}% (${term.correct}/${term.answered} lượt) – dưới 65%.`
        : 'Chưa có dữ liệu luyện thuật ngữ, trong khi câu K1 dựa trực tiếp vào định nghĩa trong Glossary.',
      sectionRef: '',
      practiceVi: 'Mỗi ngày khoảng 20 lượt luyện thuật ngữ, ưu tiên các thuật ngữ hay sai.',
      verifyVi: 'Đúng ít nhất 80% trong 2 lần luyện liên tiếp.',
      reassessVi: 'Xem lại độ chính xác thuật ngữ sau 1 tuần.',
    })
  const memorised = e.limitations.some((l) => /nhớ câu|nhớ đáp án/.test(l))
  if (t.standardAttempts < 3 || memorised)
    recs.push({
      actionVi: 'Làm một đề chuẩn 40 câu có bấm giờ.',
      los: [],
      whyVi:
        t.standardAttempts < 3
          ? `Mới có ${t.standardAttempts} đề chuẩn – cần ít nhất 3 đề để xu hướng điểm và mức sẵn sàng đáng tin.`
          : 'Có dấu hiệu nhớ câu: cần kiểm chứng kết quả trên câu hỏi mới.',
      sectionRef: '',
      practiceVi: 'Làm trọn 40 câu trong thời gian quy định, không tra cứu.',
      verifyVi: 'Điểm từ 65% trở lên, và riêng các câu chưa gặp cũng từ 65% trở lên.',
      reassessVi: 'Sau khi xong các mục ôn ở trên, hoặc sau 1 tuần.',
    })

  // Tóm tắt
  const confirmed = e.patterns.filter((p) => p.strength === 'confirmed')
  const summary = [
    ...e.facts.slice(0, 3),
    comparison
      ? `Kết luận so sánh: ${lower(VERDICT_VI[comparison.verdict])} (${signed(e.comparison!.scoreDeltaPct)} điểm %).`
      : '',
    weak.length
      ? `Lỗ hổng cần xử lý trước: ${weak
          .slice(0, 3)
          .map((w) => `${w.lo} (${tally(w)})`)
          .join(', ')}.`
      : 'Không có LO nào dưới ngưỡng trong dữ liệu này.',
    confirmed.length
      ? `Lỗi lặp lại đã xác nhận: ${confirmed
          .slice(0, 3)
          .map((p) => MISCONCEPTION_VI[p.kind as ErrorPattern['kind']] ?? p.kind)
          .join(', ')}${confirmed.length > 3 ? ` và ${confirmed.length - 3} kiểu lỗi khác` : ''}.`
      : '',
  ]
    .filter(Boolean)
    .join(' ')

  const r = e.readiness
  return {
    summaryVi: clip(summary || 'Chưa có dữ liệu bài làm.', 1500),
    overall: {
      readiness: r?.level ?? null,
      scoreTrend: t.direction,
      scoreTrendVi: clip(scoreTrendVi, 600),
      masteryVi: clip(masteryVi, 800),
    },
    strengths: e.validatedLos
      .slice(0, 3)
      .map((lo) => ({ lo, evidenceVi: 'Đúng ổn định qua nhiều phiên với câu hỏi mới.' })),
    weaknesses: weak.slice(0, 15).map((w) => ({
      lo: w.lo,
      evidenceVi: clip(weakEvidenceVi(w), 400),
      severity: severityOf(w),
      chapter: w.chapter,
      section: w.section,
      mistakes: w.mistakes,
      misconception: w.misconception,
      correctionVi: clip(correctionFor(w), 400),
    })),
    patterns: e.patterns.slice(0, 5).map((p) => ({
      kind: p.kind,
      evidenceVi: `${p.count} lần trong ${p.sessions} phiên${p.los.length ? `, ở ${p.los.slice(0, 4).join(', ')}` : ''}.`,
      strength: p.strength as 'confirmed' | 'probable' | 'hypothesis',
    })),
    improvement: { summaryVi: clip(improvementSummary, 800), improved, unchanged, regressed },
    comparison,
    recommendations: recs.slice(0, 8),
    readinessVi: clip(
      r
        ? `${r.levelVi} (${lower(CONFIDENCE_VI[r.confidence as Confidence] ?? r.confidence)}).${r.risks.length ? ` Rủi ro chính: ${r.risks.slice(0, 3).join(' ')}` : ''}`
        : 'Loại báo cáo này không đánh giá mức sẵn sàng thi; xem báo cáo “Mức sẵn sàng thi”.',
      600,
    ),
    confidence: e.confidence,
    limitationsVi: e.limitations.length
      ? e.limitations
      : e.confidence === 'insufficient' || e.confidence === 'low'
        ? ['Dữ liệu còn ít.']
        : [],
  }
}

// Giải thích kèm câu hỏi kiểm tra mới
export const ExplanationSchema = z.object({
  conceptVi: z.string().min(1).max(500),
  whyCorrectVi: z.string().min(1).max(1200),
  optionsVi: z.record(Key, z.string().min(1).max(500)),
  misconceptionVi: z.string().min(1).max(600),
  syllabusRef: z.string().max(12),
  exampleVi: z.string().min(1).max(800),
  check: z.object({
    stem: z.string().min(10).max(1500),
    options: z.array(Option).length(4),
    answer: z.array(Key).length(1),
    explanationVi: z.string().min(1).max(800),
  }),
})
export type ExplanationOutput = z.infer<typeof ExplanationSchema>

export interface ExplainInput {
  stem: string
  options: { key: string; text: string }[]
  answer: string[]
  given: string[]
  lo: { id: string; k: number; text: string }
  syllabusRef: string
}

// Prompt giải thích một câu kèm câu hỏi kiểm tra mới
export const istqbExplainPrompt = jsonPrompt<ExplainInput, ExplanationOutput>({
  id: 'istqb.explain',
  version: 1,
  temperature: 0.3,
  maxOutputTokens: 3000,
  schema: ExplanationSchema,
  build: (input) => ({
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
  }),
  check: (input, out) => {
    for (const o of input.options) {
      const vi = out.optionsVi[o.key]
      if (!vi) return `option ${o.key} is not explained`
      if (/^\s*đúng/i.test(vi) !== input.answer.includes(o.key))
        return `explanation of option ${o.key} contradicts the key`
    }
    if (!out.check.options.some((o) => o.key === out.check.answer[0])) return 'verification answer is not an option'
    if (out.check.stem.trim() === input.stem.trim()) return 'verification question repeats the original'
    if (FLATTERY.test(out.whyCorrectVi)) return 'no praise in explanations'
    return null
  },
  mock: (input) => ({
    conceptVi: `Khái niệm của ${input.lo.id}.`,
    whyCorrectVi: `Phương án ${input.answer.join(', ')} đúng theo syllabus mục ${input.syllabusRef}.`,
    optionsVi: Object.fromEntries(
      input.options.map((o) => [
        o.key,
        input.answer.includes(o.key) ? 'Đúng: khớp syllabus.' : 'Sai: không khớp syllabus.',
      ]),
    ),
    misconceptionVi: input.given.length ? 'Có thể đã nhầm hai khái niệm gần nhau.' : 'Bỏ trống câu này.',
    syllabusRef: input.syllabusRef,
    exampleVi: 'Ví dụ minh họa (offline).',
    check: {
      stem: `[Mock] New verification question on ${input.lo.id}?`,
      options: ['a', 'b', 'c', 'd'].map((key) => ({ key, text: `Option ${key}` })),
      answer: ['a'],
      explanationVi: 'a đúng (offline).',
    },
  }),
})

// Tự giải câu nhập vào khi nguồn không có đáp án
export const SolveSchema = z.object({
  answer: z.array(Key).min(1).max(2),
  reasoningVi: z.string().min(1).max(1500),
  confidence: z.enum(['high', 'medium', 'low']),
})
export type SolveOutput = z.infer<typeof SolveSchema>

// Prompt giải câu hỏi khi nguồn không in đáp án; kết quả luôn được rà soát độc lập sau đó
export const istqbSolvePrompt = jsonPrompt<ReviewInput, SolveOutput>({
  id: 'istqb.solve',
  version: 1,
  temperature: 0,
  maxOutputTokens: 1500,
  schema: SolveSchema,
  build: (input) => ({
    system: [
      'Solve an ISTQB CTFL v4.0.1 multiple-choice question whose source shows no answer key.',
      `answer: exactly ${input.select} option key(s), chosen only from the CTFL v4.0.1 syllabus (no outside knowledge).`,
      'reasoningVi: the reasoning in Vietnamese (English ISTQB terms in parentheses), citing the syllabus idea used.',
      'confidence: low when the question is ambiguous, depends on missing context, or two options are defensible.',
      JSON_ONLY,
    ].join('\n'),
    messages: [
      {
        role: 'user',
        content: [
          `LO ${input.lo.id} (K${input.lo.k}): ${input.lo.text}`,
          `Syllabus section: ${input.syllabusRef}`,
          '',
          input.stem,
          ...input.options.map((o) => `${o.key}) ${o.text}`),
        ].join('\n'),
      },
    ],
  }),
  check: (input, out) => {
    if (out.answer.length !== input.select) return 'answer has the wrong number of keys'
    if (new Set(out.answer).size !== out.answer.length) return 'duplicate keys'
    if (out.answer.some((k) => !input.options.some((o) => o.key === k))) return 'answer is not an option'
    return null
  },
  // Offline: chọn như reviewer giả để hai lượt giải khớp nhau
  mock: (input) => ({
    answer: input.options.slice(0, input.select).map((o) => o.key),
    reasoningVi: 'Lời giải giả lập (offline).',
    confidence: 'medium',
  }),
})

// Phán xử phản biện đáp án của người học
export const DisputeSchema = z.object({
  verdict: z.enum(['keep', 'change', 'unclear']),
  correctAnswer: z.array(Key).min(1).max(2),
  replyVi: z.string().min(1).max(3000),
})
export type DisputeOutput = z.infer<typeof DisputeSchema>

export interface DisputeInput {
  stem: string
  options: { key: string; text: string }[]
  select: number
  key: string[]
  keyBy: 'source' | 'ai' | 'learner'
  proposed: string[]
  reason: string
  lo: { id: string; k: number; text: string }
  syllabusRef: string
}

const KEY_BY_EN = {
  source: 'printed in the source document',
  ai: 'solved by AI (the source had no key)',
  learner: 'chosen by the learner',
} as const

// Prompt xét phản biện: trung lập, chỉ dựa vào syllabus, không chiều theo người học
export const istqbDisputePrompt = jsonPrompt<DisputeInput, DisputeOutput>({
  id: 'istqb.dispute',
  version: 1,
  temperature: 0,
  maxOutputTokens: 2500,
  schema: DisputeSchema,
  build: (input) => ({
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
          `LO ${input.lo.id} (K${input.lo.k}): ${input.lo.text}`,
          `Syllabus section: ${input.syllabusRef}`,
          '',
          input.stem,
          ...input.options.map((o) => `${o.key}) ${o.text}`),
          '',
          `Current key: ${input.key.join(', ')} (${KEY_BY_EN[input.keyBy]})`,
          `Learner's answer: ${input.proposed.join(', ')}`,
          `Learner's argument: ${input.reason}`,
        ].join('\n'),
      },
    ],
  }),
  check: (input, out) => {
    const same = (a: string[], b: string[]) => a.length === b.length && a.every((k) => b.includes(k))
    if (out.correctAnswer.length !== input.select) return 'correctAnswer has the wrong number of keys'
    if (out.correctAnswer.some((k) => !input.options.some((o) => o.key === k))) return 'correctAnswer is not an option'
    if (out.verdict === 'keep' && !same(out.correctAnswer, input.key)) return 'keep must return the current key'
    if (out.verdict === 'change' && !same(out.correctAnswer, input.proposed))
      return "change must return the learner's answer"
    if (FLATTERY.test(out.replyVi)) return 'no praise in the reply'
    return null
  },
  // Offline: đồng ý khi lập luận viện dẫn syllabus, nếu không thì giữ đáp án
  mock: (input) => {
    const agree = /syllabus/i.test(input.reason)
    return {
      verdict: agree ? 'change' : 'keep',
      correctAnswer: agree ? input.proposed : input.key,
      replyVi: agree
        ? `Lập luận của bạn khớp syllabus mục ${input.syllabusRef}: đáp án ${input.proposed.join(', ')} đúng (offline).`
        : `Đáp án ${input.key.join(', ')} vẫn đúng theo syllabus mục ${input.syllabusRef} (offline).`,
    }
  },
})
