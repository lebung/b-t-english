// Kiểm tra kết quả các việc AI istqb.* của máy chủ (supabase/functions/_shared/tasks/istqb-b.ts)
import { z } from 'zod'
import { MISCONCEPTIONS } from '@modules/istqb/shared/types'

const Key = z.string().regex(/^[a-e]$/)
const Option = z.object({ key: Key, text: z.string().min(1) })
const Misc = z.enum(MISCONCEPTIONS)
const Meta = { provider: z.string().default('gemini'), model: z.string().default('gemini') }

export const ReviewOutSchema = z.object({
  independentAnswer: z.array(Key).min(1).max(2),
  reasoning: z.string(),
  stages: z.array(z.object({ stage: z.string(), ok: z.boolean(), note: z.string() })),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  difficultyReasonVi: z.string(),
})
export type ReviewOut = z.infer<typeof ReviewOutSchema>

export const AnnotationSchema = z.object({
  conceptVi: z.string(),
  explanationVi: z.string(),
  optionsVi: z.record(z.string(), z.string()),
  misconceptions: z.record(z.string(), Misc),
  exampleVi: z.string(),
})
export type AnnotationOut = z.infer<typeof AnnotationSchema>

export const ReviewTaskSchema = z.object({
  review: ReviewOutSchema,
  conflict: z.boolean(),
  annotation: AnnotationSchema.nullable(),
  annotateError: z.string().nullable().optional(),
  ...Meta,
})

export const GeneratedSchema = z.object({
  stem: z.string().min(1),
  options: z.array(Option).min(4).max(5),
  answer: z.array(Key).min(1).max(2),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  syllabusRef: z.string(),
  conceptVi: z.string(),
  explanationVi: z.string(),
  optionsVi: z.record(z.string(), z.string()),
  misconceptions: z.record(z.string(), Misc),
  exampleVi: z.string(),
})
export type GeneratedOut = z.infer<typeof GeneratedSchema>

export const GenerateTaskSchema = z.object({
  questions: z.array(GeneratedSchema).min(1).max(5),
  reviews: z.array(ReviewOutSchema.nullable()),
  ...Meta,
})

export const ExtractedSchema = z.object({
  number: z.string().nullable(),
  stem: z.string().min(1),
  options: z.array(Option).min(2).max(5),
  select: z.number().int().min(1).max(2),
  sourceAnswer: z.array(Key).max(2).nullable(),
  lo: z.string(),
  k: z.number().int().min(1).max(3),
  readable: z.boolean(),
})
export type ExtractedOut = z.infer<typeof ExtractedSchema>

export const ExtractTaskSchema = z.object({ questions: z.array(ExtractedSchema).max(20), ...Meta })

export const SolveTaskSchema = z.object({
  answer: z.array(Key).min(1).max(2),
  reasoningVi: z.string(),
  confidence: z.enum(['high', 'medium', 'low']),
  ...Meta,
})

export const DisputeTaskSchema = z.object({
  verdict: z.enum(['keep', 'change', 'unclear']),
  correctAnswer: z.array(Key).min(1).max(2),
  replyVi: z.string().min(1),
  annotation: AnnotationSchema.nullable(),
  ...Meta,
})

export const ExplainTaskSchema = z.object({
  conceptVi: z.string(),
  whyCorrectVi: z.string(),
  optionsVi: z.record(z.string(), z.string()),
  misconceptionVi: z.string(),
  syllabusRef: z.string(),
  exampleVi: z.string(),
  check: z.object({
    stem: z.string().min(1),
    options: z.array(Option).length(4),
    answer: z.array(Key).length(1),
    explanationVi: z.string(),
  }),
  ...Meta,
})
export type ExplainTaskOut = z.infer<typeof ExplainTaskSchema>
