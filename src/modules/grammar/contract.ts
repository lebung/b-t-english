// Hợp đồng IPC grammar ('grammar:*'); để chung file vì tsconfig chỉ nhận contract.ts của module
import { z } from 'zod'
import type { Cefr, GrammarTopic } from '@shared/content'
import type { ProviderId, Reward, SkillLevel } from '@shared/types'
import { normalizeAnswer } from '@core/text'
import { channel, clampedNumber, NoInput, type ChannelDef } from '@shared/ipc'

export type GrammarExercise = GrammarTopic['exercises'][number]

export type TopicStatus = 'new' | 'learning' | 'mastered'

// Thẻ chủ đề trong tổng quan
export interface GrammarTopicCard {
  id: string
  title: string
  cefr: Cefr
  summaryEn: string
  exerciseCount: number
  // Điểm drill tốt nhất, 0..1
  mastery: number
  attempts: number
  lastScore: number | null
  lastAt: string | null
  // Số lần người học sai chủ đề này (nhớ lỗi lặp lại)
  mistakeCount: number
  status: TopicStatus
}

// Lâu đài của một cấp CEFR
export interface GrammarCastle {
  cefr: Cefr
  name: { en: string; vi: string }
  topics: GrammarTopicCard[]
  mastered: number
  // Lâu đài cao hơn trình độ hiện tại (thử thách, không khoá)
  aboveLevel: boolean
}

// Chủ đề được gợi ý học tiếp
export interface GrammarRecommendation {
  topicId: string
  title: string
  cefr: Cefr
  reason: 'mistakes' | 'level' | 'next-level' | 'review'
  reasonEn: string
  reasonVi: string
}

// Lỗi ngữ pháp lặp lại
export interface RecurringGrammarMistake {
  pattern: string
  example: string
  correction: string
  count: number
  topicId: string | null
}

// Dữ liệu trang tổng quan
export interface GrammarOverview {
  level: Cefr
  levelScore: number
  castles: GrammarCastle[]
  recommended: GrammarRecommendation | null
  totals: { topics: number; mastered: number; attempts: number; exercises: number }
  recurringMistakes: RecurringGrammarMistake[]
  aiAvailable: boolean
}

// Một lần làm bài của chủ đề
export interface GrammarAttemptView {
  score: number
  correct: number
  total: number
  createdAt: string
}

// Dữ liệu trang chủ đề
export interface GrammarTopicView {
  topic: GrammarTopic
  mastery: number
  status: TopicStatus
  attempts: GrammarAttemptView[]
  mistakeCount: number
  nextTopic: { id: string; title: string; cefr: Cefr } | null
  aiAvailable: boolean
  learnerLevel: Cefr
}

// Kết quả chấm một câu
export interface GrammarAnswerResult {
  exerciseId: string
  given: string
  correct: boolean
  expected: string
}

// Kết quả nộp một drill
export interface GrammarSubmitResult {
  topicId: string
  score: number
  correct: number
  total: number
  previousMastery: number
  mastery: number
  masteredNow: boolean
  results: GrammarAnswerResult[]
  mistakesRecorded: number
  reward: Reward
  skill: SkillLevel
}

// Bài tập do AI tạo thêm
export interface GeneratedExercises {
  topicId: string
  level: Cefr
  exercises: GrammarExercise[]
  provider: ProviderId
}

// Lời giải thích lỗi từ AI
export interface MistakeExplanation {
  explanationVi: string
  explanationEn: string
  rule: string
  correctedSentence: string
  tip: string
  provider: ProviderId
}

const CONTRACTIONS: [RegExp, string][] = [
  [/\bwon't\b/g, 'will not'],
  [/\bcan't\b/g, 'can not'],
  [/\bcannot\b/g, 'can not'],
  [/\bshan't\b/g, 'shall not'],
  [/\bain't\b/g, 'is not'],
  [/\b(\w+)n't\b/g, '$1 not'],
  [/\bi'm\b/g, 'i am'],
  [/\b(\w+)'re\b/g, '$1 are'],
  [/\b(\w+)'ve\b/g, '$1 have'],
  [/\b(\w+)'ll\b/g, '$1 will'],
  [/\b(he|she|it|that|there|what|who|where|here)'s\b/g, '$1 is'],
]

// Chuẩn hoá đáp án và bung viết tắt: "don't drink" = "do not drink"
export function canonicalAnswer(s: string): string {
  let out = normalizeAnswer(s)
  for (const [re, rep] of CONTRACTIONS) out = out.replace(re, rep)
  return out.replace(/\s+/g, ' ').trim()
}

// Mọi đáp án chấp nhận: các lựa chọn cách nhau bằng '/'
export function acceptedAnswers(answer: string): string[] {
  const parts = answer.includes('/') ? answer.split('/') : [answer]
  return parts.map((p) => p.trim()).filter(Boolean)
}

// Câu với chỗ trống điền bằng đáp án đầu tiên
export function fillGap(prompt: string, answer: string): string {
  const first = acceptedAnswers(answer)[0] ?? answer
  return prompt.includes('___') ? prompt.replace(/\s*\([^)]*\)/, '').replace('___', first) : prompt
}

// Chấm dễ tính: bỏ qua hoa/thường, dấu câu, viết tắt; nhận '/' và cả câu
export function checkAnswer(
  ex: Pick<GrammarExercise, 'type' | 'prompt' | 'answer' | 'options'>,
  given: string,
): boolean {
  const g = canonicalAnswer(given)
  if (!g) return false
  if (ex.type === 'mcq') {
    if (normalizeAnswer(given) === normalizeAnswer(ex.answer)) return true
    return acceptedAnswers(ex.answer).some((a) => canonicalAnswer(a) === g)
  }
  for (const a of acceptedAnswers(ex.answer)) {
    const ca = canonicalAnswer(a)
    if (ca === g) return true
    // Người học gõ cả câu thay vì chỉ từ còn thiếu
    if (ex.prompt.includes('___') && canonicalAnswer(fillGap(ex.prompt, a)) === g) return true
  }
  return false
}

const TopicId = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(80)

// Bài tập renderer gửi lại (bài AI không lưu nên đi kèm đáp án)
export const ExerciseInputSchema = z.object({
  id: z.string().min(1).max(120),
  type: z.enum(['mcq', 'gap']),
  prompt: z.string().min(1).max(400),
  options: z.array(z.string().max(200)).max(6).default([]),
  answer: z.string().min(1).max(200),
  explanation: z.string().max(800).default(''),
})

export const grammarContract = {
  'grammar:overview': channel<GrammarOverview>()(NoInput),
  'grammar:topic': channel<GrammarTopicView>()(z.object({ id: TopicId })),
  'grammar:submit': channel<GrammarSubmitResult>()(
    z.object({
      runId: z.uuid().optional(),
      topicId: TopicId,
      durationSec: clampedNumber(0, 4 * 3600).default(0),
      answers: z
        .array(
          z.object({
            exerciseId: z.string().min(1).max(120),
            given: z.string().max(400),
            // Chỉ cần cho bài ngoài chủ đề đóng gói (bài AI)
            exercise: ExerciseInputSchema.optional(),
          }),
        )
        .min(1)
        .max(60),
    }),
  ),
  'grammar:generate': channel<GeneratedExercises>()(z.object({ topicId: TopicId })),
  'grammar:explain': channel<MistakeExplanation>()(
    z.object({ topicId: TopicId, exercise: ExerciseInputSchema, given: z.string().max(400) }),
  ),
} satisfies Record<`grammar:${string}`, ChannelDef>
