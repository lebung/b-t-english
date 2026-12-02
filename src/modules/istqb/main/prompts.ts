// AI prompts of the ISTQB module. The AI never scores, never changes an answer key and never decides mastery: every
// number in a report comes from analysis.ts and is passed in as evidence. Checks reject flattery, unsupported
// mastery claims, Learning Objectives that are not in the evidence, and explanations that contradict the key.
import { z } from 'zod'
import { JSON_ONLY, jsonPrompt } from '../../../main/kernel/ai/prompt'
import { MISCONCEPTIONS } from '../shared/types'

const Key = z.string().regex(/^[a-e]$/)
const Option = z.object({ key: Key, text: z.string().min(1).max(600) })
const Misc = z.enum(MISCONCEPTIONS)

/** Words that praise instead of informing, or promise a result. Reports containing them are rejected. */
export const FLATTERY =
  /(tuyệt vời|xuất sắc|hoàn hảo|rất giỏi|giỏi lắm|làm tốt lắm|chắc chắn (sẽ )?(đỗ|đậu|đạt)|đảm bảo (đỗ|đậu|đạt)|không thể trượt|guarantee|you will pass|excellent|amazing|perfect)/i

// ---------- question extraction (screenshot or pasted text) ----------
export const ExtractedSchema = z.object({
  questions: z
    .array(
      z.object({
        number: z.string().max(10).nullable(),
        stem: z.string().min(5).max(4000),
        options: z.array(Option).min(3).max(5),
        select: z.number().int().min(1).max(2),
        /** Key printed in the source (e.g. an answer sheet), or null when the source shows none. */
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
  mock: (input) => {
    const text = input.text ?? ''
    const stem =
      text
        .split('\n')
        .find((l) => l.trim().length > 10)
        ?.trim() ?? 'Which of the following is a typical test objective?'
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
          ],
          select: 1,
          sourceAnswer: ((k) => (k ? [k.toLowerCase()] : null))(/answer\s*[:=]\s*([a-e])\b/i.exec(text)?.[1]),
          lo: 'FL-1.1.1',
          k: 1,
          readable: true,
        },
      ],
    }
  },
})

// ---------- question quality review (10 stages, independent answer) ----------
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

export const ReviewSchema = z.object({
  independentAnswer: z.array(Key).min(1).max(2),
  reasoning: z.string().min(1).max(1500),
  stages: z.array(z.object({ stage: z.enum(QUALITY_STAGES), ok: z.boolean(), note: z.string().max(400) })).length(10),
})
export type ReviewOutput = z.infer<typeof ReviewSchema>

export interface ReviewInput {
  stem: string
  options: { key: string; text: string }[]
  select: number
  lo: { id: string; k: number; text: string }
  syllabusRef: string
}

export const istqbReviewPrompt = jsonPrompt<ReviewInput, ReviewOutput>({
  id: 'istqb.review',
  version: 1,
  temperature: 0,
  maxOutputTokens: 2500,
  schema: ReviewSchema,
  build: (input) => ({
    system: [
      'You are a strict ISTQB CTFL v4.0.1 exam item reviewer. You do NOT see the answer key.',
      `First answer the question yourself (independentAnswer: exactly ${input.select} option key(s)) using only the`,
      'CTFL v4.0.1 syllabus, and explain in "reasoning" (English).',
      'Then judge each of these 10 stages (ok=false with a short note when there is a problem):',
      'lo_alignment (tests the stated LO), k_level (cognitive level matches the LO), syllabus_scope (answer follows',
      'from the syllabus, no outside knowledge), single_best_answer (exactly the stated number of correct options),',
      'ambiguity, distractor_quality (plausible, no giveaways), terminology (ISTQB terms used correctly),',
      'language_clarity, negative_wording (NOT in capitals and justified, or no negative), scenario_completeness',
      '(scenario gives every fact needed).',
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
  // Offline: the mock "reviewer" answers with the first option(s) – tests set keys so this agrees or conflicts.
  mock: (input) => ({
    independentAnswer: input.options.slice(0, input.select).map((o) => o.key),
    reasoning: 'Mock review (offline mode).',
    stages: QUALITY_STAGES.map((stage) => ({ stage, ok: true, note: '' })),
  }),
})

// ---------- question generation ----------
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
  /** Stems already in the bank for this LO (to avoid duplicates). */
  existing: string[]
  /** Diagnostic top-up: the learner's recorded misconceptions on this LO and the questions they got wrong. */
  target?: { misconceptions: string[]; wrongStems: string[] }
}

const bullets = (xs: string[]) => xs.map((s) => `- ${s.slice(0, 200)}`).join('\n')

export const istqbGeneratePrompt = jsonPrompt<GenerateInput, GeneratedOutput>({
  id: 'istqb.generate',
  version: 2,
  temperature: 0.7,
  maxOutputTokens: 8000,
  schema: GeneratedSchema,
  build: (input) => ({
    system: [
      'You write ORIGINAL practice questions for the ISTQB CTFL v4.0.1 exam. Never copy official sample exam questions,',
      'books or exam dumps. Questions in English; explanations in Vietnamese keeping the English ISTQB terms in',
      'parentheses. The correct answer must follow from the CTFL v4.0.1 syllabus wording.',
      `Learning Objective ${input.lo.id} (K${input.lo.k}): ${input.lo.text}`,
      `Chapter: ${input.chapterTitle}. Keywords: ${input.keywords.join(', ')}`,
      'K1 = recall, K2 = understand (explain/compare/classify), K3 = apply the technique to a concrete scenario with',
      'computed, double-checked numbers. 4 options a–d with exactly one correct; "Select TWO options." only with 5',
      'options a–e and two correct. Plausible distractors from real misconceptions; no "all of the above".',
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
  // Offline stand-in: up to five clearly different questions (distinct wording so the duplicate check keeps them).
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

// ---------- strict assessment report ----------
const Severity = z.enum(['critical', 'high', 'medium'])
export const AssessmentSchema = z.object({
  summaryVi: z.string().min(1).max(1500),
  strengths: z.array(z.object({ lo: z.string().max(12), evidenceVi: z.string().min(1).max(400) })).max(10),
  weaknesses: z
    .array(z.object({ lo: z.string().max(12), evidenceVi: z.string().min(1).max(400), severity: Severity }))
    .max(15),
  patterns: z
    .array(
      z.object({
        kind: z.string().max(40),
        evidenceVi: z.string().min(1).max(400),
        strength: z.enum(['confirmed', 'probable', 'hypothesis']),
      }),
    )
    .max(10),
  recommendations: z
    .array(
      z.object({
        actionVi: z.string().min(1).max(400),
        los: z.array(z.string().max(12)).max(8),
        whyVi: z.string().min(1).max(400),
      }),
    )
    .min(1)
    .max(8),
  readinessVi: z.string().min(1).max(600),
  confidence: z.enum(['insufficient', 'low', 'moderate', 'high']),
  limitationsVi: z.array(z.string().min(1).max(400)).max(8),
})
export type AssessmentOutput = z.infer<typeof AssessmentSchema>

export interface AssessInput {
  kind: 'attempt' | 'comparison' | 'gaps' | 'readiness'
  /** Deterministic evidence from analysis.ts (scores, per-LO results, patterns, comparability, readiness). */
  evidence: {
    confidence: 'insufficient' | 'low' | 'moderate' | 'high'
    /** LOs whose evidence allows "strong"/"potential" (passed the gates). Only these may be called strengths. */
    validatedLos: string[]
    weakLos: { lo: string; answered: number; correct: number; band: string; recurring: boolean }[]
    patterns: { kind: string; count: number; sessions: number; strength: string; los: string[] }[]
    limitations: string[]
    readiness: { level: string; confidence: string; risks: string[] } | null
    facts: string[]
  }
  /** LO texts for every LO mentioned in the evidence. */
  los: Record<string, string>
}

export const istqbAssessPrompt = jsonPrompt<AssessInput, AssessmentOutput>({
  id: 'istqb.assess',
  version: 1,
  temperature: 0.2,
  maxOutputTokens: 4000,
  schema: AssessmentSchema,
  build: (input) => ({
    system: [
      'You are a strict, evidence-based ISTQB CTFL assessor writing for a Vietnamese learner (Vietnamese text, English',
      'ISTQB terms kept). Your job is to tell the truth about readiness, not to motivate.',
      'Rules:',
      '- Use ONLY the evidence given. Every claim cites the numbers behind it (e.g. "2/6 câu đúng ở FL-4.2.1").',
      '- No praise words, no encouragement filler, no promises of passing. A pass is never guaranteed.',
      '- strengths: ONLY Learning Objectives listed in validatedLos. If that list is empty, strengths is empty.',
      '- weaknesses: from weakLos; severity critical when band is critical or the error recurs.',
      '- patterns: keep the given strength label; a one-off error is a hypothesis, never a confirmed weakness.',
      '- confidence: exactly the given confidence. Repeat every given limitation in limitationsVi, and add one when',
      '  the evidence is thin.',
      '- recommendations: concrete next actions on named LOs (e.g. a diagnostic with new questions on FL-4.2.1).',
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

export function checkAssessment(input: AssessInput, out: AssessmentOutput): string | null {
  const all = [
    out.summaryVi,
    out.readinessVi,
    ...out.strengths.map((s) => s.evidenceVi),
    ...out.weaknesses.map((w) => w.evidenceVi),
    ...out.patterns.map((p) => p.evidenceVi),
    ...out.recommendations.flatMap((r) => [r.actionVi, r.whyVi]),
  ].join('\n')
  if (FLATTERY.test(all)) return 'report uses praise or promises a pass'
  if (out.confidence !== input.evidence.confidence) return 'confidence must equal the computed confidence'
  for (const s of out.strengths)
    if (!input.evidence.validatedLos.includes(s.lo)) return `strength ${s.lo} is not validated by the evidence`
  const known = new Set(Object.keys(input.los))
  const mentioned = all.match(/FL-\d\.\d\.\d/g) ?? []
  for (const lo of [...mentioned, ...out.weaknesses.map((w) => w.lo), ...out.recommendations.flatMap((r) => r.los)])
    if (!known.has(lo)) return `report mentions ${lo}, which is not in the evidence`
  if (/thành thạo|mastery|nắm vững hoàn toàn/i.test(all) && !input.evidence.validatedLos.length)
    return 'mastery claimed without validated evidence'
  for (const p of out.patterns) {
    const given = input.evidence.patterns.find((x) => x.kind === p.kind)
    if (given && given.strength !== p.strength) return `pattern ${p.kind} must keep strength ${given.strength}`
  }
  if (
    (input.evidence.confidence === 'insufficient' || input.evidence.confidence === 'low') &&
    !out.limitationsVi.length
  )
    return 'thin evidence needs stated limitations'
  if (input.evidence.limitations.length > out.limitationsVi.length) return 'every computed limitation must be reported'
  return null
}

export function mockAssessment(input: AssessInput): AssessmentOutput {
  const e = input.evidence
  return {
    summaryVi: e.facts.slice(0, 3).join(' ') || 'Chưa có dữ liệu bài làm.',
    strengths: e.validatedLos
      .slice(0, 3)
      .map((lo) => ({ lo, evidenceVi: 'Đúng ổn định qua nhiều phiên với câu hỏi mới.' })),
    weaknesses: e.weakLos.slice(0, 8).map((w) => ({
      lo: w.lo,
      evidenceVi: `${w.correct}/${w.answered} câu đúng${w.recurring ? ', sai lặp lại qua nhiều phiên' : ''}.`,
      severity:
        w.band === 'critical' || w.recurring
          ? ('critical' as const)
          : w.band === 'weak'
            ? ('high' as const)
            : ('medium' as const),
    })),
    patterns: e.patterns.slice(0, 5).map((p) => ({
      kind: p.kind,
      evidenceVi: `${p.count} lần trong ${p.sessions} phiên.`,
      strength: p.strength as 'confirmed' | 'probable' | 'hypothesis',
    })),
    recommendations: [
      e.weakLos.length
        ? {
            actionVi: 'Làm bài chẩn đoán với câu hỏi mới cho các LO yếu nhất.',
            los: e.weakLos.slice(0, 3).map((w) => w.lo),
            whyVi: 'Cần kiểm chứng lại bằng câu chưa gặp.',
          }
        : { actionVi: 'Làm thêm một đề chuẩn 40 câu.', los: [], whyVi: 'Cần thêm dữ liệu để đánh giá.' },
    ],
    readinessVi: e.readiness ? `Mức sẵn sàng: ${e.readiness.level}.` : 'Báo cáo này không đánh giá mức sẵn sàng.',
    confidence: e.confidence,
    limitationsVi: e.limitations.length
      ? e.limitations
      : e.confidence === 'insufficient' || e.confidence === 'low'
        ? ['Dữ liệu còn ít.']
        : [],
  }
}

// ---------- explanation with a new verification question ----------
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
