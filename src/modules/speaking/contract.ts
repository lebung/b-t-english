// Hợp đồng IPC của module speaking (kênh bắt đầu bằng 'speaking:')
import { z } from 'zod'
import { SPEAKING_KINDS, type SpeakingPrompt } from '@shared/content'
import { channel, clampedNumber, NoInput, type ChannelDef } from '@shared/ipc'
import type { ConversationTurn, PhonemeEntry, PronunciationWord } from '@shared/packs'
import type { Reward, SkillLevel, SpeakingSession } from '@shared/types'
import type { PhonemeAlignment } from '@core/phonemes'

export const SPEAKING_MODES = [
  'shadowing',
  'repeat',
  'roleplay',
  'real-world',
  'challenge',
  'ielts',
  'scenario',
  'pronunciation',
  'free',
] as const
export type SpeakingMode = (typeof SPEAKING_MODES)[number]

export type SpeakingSource = 'builtin' | 'cadence'

export interface ScenarioInfo {
  level: string
  topic: string
  summary: string
  scenario: string
  focus: string[]
  passScore: number
  estimatedMinutes: number
  turns: ConversationTurn[]
}

export interface SpeakingPromptView extends SpeakingPrompt {
  source: SpeakingSource
  scenario: ScenarioInfo | null
  attempts: number
  /** Điểm tốt nhất 0..1, null nếu chưa từng chấm */
  bestScore: number | null
  lastAt: string | null
}

/** Phân tích quãng nghỉ đo từ bộ ghi âm (đơn vị giây) */
export interface RecordingAnalysis {
  durationSec: number
  speakingSec: number
  pauseCount: number
  longestPauseSec: number
}

export interface SpeakingSubmitResult {
  session: SpeakingSession
  reward: Reward
  skill: SkillLevel
  speakingSeconds: number
  score: number | null
}

export interface RoleplayReply {
  reply: string
  correction: { original: string; better: string; explanationVi: string } | null
  hintVi: string
  done: boolean
  provider: string
}

export interface PronLessonSummary {
  id: string
  title: string
  type: 'theory' | 'practice' | 'exam'
  order: number
  wordCount: number
  attempts: number
  bestScore: number | null
  completed: boolean
}

export interface PronModuleView {
  id: string
  order: number
  title: string
  description: string
  phonemeFocus: string[]
  focusSymbols: string[]
  lessons: PronLessonSummary[]
  completedLessons: number
}

export interface PackAttribution {
  name: string
  license: 'MIT'
  source: string
  copyright: string
  attribution: string
}

export interface PronOverview {
  attribution: PackAttribution
  modules: PronModuleView[]
  phonemes: PhonemeEntry[]
  categories: Record<string, string>
  nextLessonId: string | null
}

export interface PronWordView extends PronunciationWord {
  focusPhoneme: string | null
  cue: string | null
}

export interface PronLessonView {
  module: { id: string; title: string; order: number; focusSymbols: string[]; phonemeFocus: string[] }
  lesson: PronLessonSummary
  theory: TheoryBlock[]
  words: PronWordView[]
  focusPhonemes: PhonemeEntry[]
  prevLessonId: string | null
  nextLessonId: string | null
  passScore: number
  attribution: PackAttribution
}

export interface PronEstimateResult {
  word: string
  targetIpa: string
  heardIpa: string
  transcript: string
  alignment: PhonemeAlignment
  score: number
  confidence: 'low' | 'medium' | 'high'
  tipVi: string
  provider: string
}

export interface PronCompleteResult {
  passed: boolean
  bestScore: number
  reward: Reward
  skill: SkillLevel
}

export interface InlineRun {
  text: string
  strong?: boolean
  em?: boolean
}

export type TheoryBlock =
  | { type: 'heading'; runs: InlineRun[] }
  | { type: 'paragraph'; runs: InlineRun[] }
  | { type: 'list'; items: InlineRun[][] }

const Slug = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]*$/)
  .max(120)

export const RecordingAnalysisSchema = z.object({
  durationSec: z.number().min(0).max(3600),
  speakingSec: z.number().min(0).max(3600),
  pauseCount: z.number().int().min(0).max(5000),
  longestPauseSec: z.number().min(0).max(3600),
})

export const SpeakingSubmitSchema = z.object({
  mode: z.enum(SPEAKING_MODES),
  promptId: Slug.nullable().optional(),
  prompt: z.string().max(4000).default(''),
  target: z.string().max(4000).nullable().optional(),
  /** Null khi không có phiên âm (chưa có khóa AI) */
  transcript: z.string().max(8000).nullable(),
  analysis: RecordingAnalysisSchema,
})

const ChatTurn = z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(1000) })

export const speakingContract = {
  'speaking:prompts': channel<SpeakingPromptView[]>()(
    z.object({ kind: z.enum(SPEAKING_KINDS).optional(), source: z.enum(['builtin', 'cadence']).optional() }).optional(),
  ),
  'speaking:prompt': channel<SpeakingPromptView>()(z.object({ id: Slug })),
  'speaking:submit': channel<SpeakingSubmitResult>()(SpeakingSubmitSchema),
  'speaking:feedback': channel<SpeakingSession>()(z.object({ sessionId: z.number().int().positive() })),
  'speaking:history': channel<SpeakingSession[]>()(
    z.object({ promptId: Slug.optional(), limit: z.number().int().min(1).max(200).optional() }).optional(),
  ),
  'speaking:roleplayTurn': channel<RoleplayReply>()(
    z.object({
      promptId: Slug,
      history: z.array(ChatTurn).max(40),
      userText: z.string().trim().min(1).max(1000),
    }),
  ),

  'speaking:pronOverview': channel<PronOverview>()(NoInput),
  'speaking:pronLesson': channel<PronLessonView>()(z.object({ id: Slug })),
  'speaking:pronEstimate': channel<PronEstimateResult>()(
    z.object({
      word: z.string().trim().min(1).max(80),
      ipa: z.string().trim().min(1).max(120),
      transcript: z.string().max(400),
    }),
  ),
  'speaking:pronComplete': channel<PronCompleteResult>()(
    z.object({
      lessonId: Slug,
      score: z.number().min(0).max(1),
      durationSec: clampedNumber(0, 7200).default(0),
      speakingSec: clampedNumber(0, 7200).default(0),
      words: z
        .array(z.object({ word: z.string().max(80), score: z.number().min(0).max(1), method: z.enum(['ai', 'self']) }))
        .max(100)
        .optional(),
    }),
  ),
} satisfies Record<`speaking:${string}`, ChannelDef>
