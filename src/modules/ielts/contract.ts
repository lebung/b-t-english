// IPC contract of the IELTS module (channels 'ielts:*'): IELTS-format mock tests – Listening and Reading checked
// against the answer key (answers stay in main until a section is submitted), Writing and Speaking banded by the AI
// on the four official criteria, and the band history against the learner's target.
import { z } from 'zod'
import { channel, clampedNumber, NoInput, type ChannelDef } from '@shared/ipc'
import type { Reward } from '@shared/types'
import type { IeltsFormat, IeltsSkill } from '@core/ielts'

export type { IeltsFormat, IeltsSkill }

export interface IeltsOption {
  key: string
  text: string
}

/** A question as shown during the test (no answer). */
export interface IeltsQuestion {
  n: number
  prompt: string
  /** Per-question options (multiple choice); group options apply otherwise. */
  options: IeltsOption[] | null
}

export interface IeltsLayout {
  kind: 'note' | 'table' | 'flow_chart' | 'diagram' | string
  title?: string
  lines?: string[]
  columns?: string[]
  rows?: string[][]
  steps?: string[]
  svg?: string
  alt?: string
  labels?: { number: number; x: number; y: number }[]
}

export interface IeltsGroup {
  id: string
  type: string
  instructions: string
  wordLimit: { words: number; numbers: boolean } | null
  allowReuse: boolean
  options: IeltsOption[] | null
  layout: IeltsLayout | null
  questions: IeltsQuestion[]
}

export interface ReadingPassageView {
  id: string
  title: string
  words: number
  texts: { id: string; heading: string | null; paragraphs: { id: string; text: string }[] }[]
  groups: IeltsGroup[]
}

export interface ListeningPartView {
  id: string
  part: number
  title: string
  speakers: { id: string; name: string; gender: 'female' | 'male'; accent: 'en-GB' | 'en-US' | 'en-AU' }[]
  /** The recording's script, read aloud by the app; shown only after the section. */
  lines: { speaker: string; text: string; pauseMs: number }[]
  groups: IeltsGroup[]
}

export interface ChartSpec {
  kind: string
  title?: string
  [k: string]: unknown
}

export interface WritingTaskView {
  id: string
  task: 'ac1' | 'gt1' | 'task2'
  prompt: string
  chart: ChartSpec | null
  bullets: string[] | null
  minWords: number
  minutes: number
}

export interface SpeakingSetView {
  id: string
  title: string
  part1: { topic: string; questions: string[] }[]
  part2: { topic: string; bullets: string[]; followUp: string[] }
  part3: { title: string; questions: string[] }[]
}

export type SectionView =
  | { skill: 'listening'; id: string; title: string; minutes: number; parts: ListeningPartView[] }
  | { skill: 'reading'; id: string; title: string; format: IeltsFormat; minutes: number; passages: ReadingPassageView[] }
  | { skill: 'writing'; id: string; title: string; format: IeltsFormat; minutes: number; tasks: WritingTaskView[] }
  | { skill: 'speaking'; id: string; title: string; minutes: number; set: SpeakingSetView }

/** One reviewed question after a Listening/Reading section. */
export interface ReviewItem {
  n: number
  given: string
  correct: boolean
  answers: string[]
  explanation: string
  evidence: string
  where: string
}

export interface CriterionResult {
  key: string
  name: string
  band: number
  commentVi: string
}

export interface WritingTaskResult {
  task: 'ac1' | 'gt1' | 'task2'
  words: number
  minWords: number
  band: number
  criteria: CriterionResult[]
  strengthsVi: string
  improveVi: string
  /** A few sentences rewritten at a higher band. */
  upgrades: { original: string; better: string; whyVi: string }[]
}

export interface SectionResult {
  attemptId: number
  skill: IeltsSkill
  testId: string
  title: string
  band: number
  /** Listening/Reading: correct answers out of `outOf`. */
  raw: number | null
  outOf: number | null
  review: ReviewItem[]
  writing: WritingTaskResult[] | null
  speaking: { criteria: CriterionResult[]; strengthsVi: string; improveVi: string; transcriptWords: number } | null
  /** The band is an estimate (converted from an average table, or given by the AI). */
  note: string
  mockId: string | null
  reward: Reward | null
  createdAt: string
}

export interface MockTestCard {
  n: number
  format: IeltsFormat
  listening: string
  reading: string
  task1: string
  task2: string
  speaking: string
  /** Latest finished run of this mock (all four skills), if any. */
  lastOverall: number | null
}

export interface AttemptCard {
  id: number
  skill: IeltsSkill
  testId: string
  title: string
  band: number
  raw: number | null
  outOf: number | null
  mockId: string | null
  createdAt: string
}

export interface MockResultCard {
  mockId: string
  n: number | null
  format: IeltsFormat
  bands: Record<IeltsSkill, number>
  overall: number
  finishedAt: string
}

export interface IeltsOverview {
  target: number | null
  format: IeltsFormat
  /** Latest band per skill (from any attempt). */
  latest: Record<IeltsSkill, number | null>
  /** Estimated overall from the latest band of each skill (null until all four exist). */
  estimate: number | null
  mocks: MockTestCard[]
  results: MockResultCard[]
  attempts: AttemptCard[]
  practice: {
    listening: { id: string; title: string }[]
    reading: { id: string; title: string; format: IeltsFormat }[]
    writing: { id: string; task: 'ac1' | 'gt1' | 'task2'; title: string }[]
    speaking: { id: string; title: string }[]
  }
  aiAvailable: boolean
  credit: string
}

const Id = z.string().min(1).max(120)
const Skill = z.enum(['listening', 'reading', 'writing', 'speaking'])
const Format = z.enum(['academic', 'general'])
const MockId = z
  .string()
  .regex(/^[a-z0-9-]{8,64}$/)
  .nullable()
  .default(null)

export const ieltsContract = {
  'ielts:overview': channel<IeltsOverview>()(NoInput),
  /** A section to take; Listening/Reading come without answers. Writing takes `task1`,`task2` ids. */
  'ielts:section': channel<SectionView>()(
    z.object({
      skill: Skill,
      id: Id,
      format: Format.default('academic'),
      task2: Id.optional(),
    }),
  ),
  /** Checks a Listening or Reading section; answers maps question number → answer. */
  'ielts:submitObjective': channel<SectionResult>()(
    z.object({
      skill: z.enum(['listening', 'reading']),
      id: Id,
      answers: z.record(z.string().regex(/^\d{1,2}$/), z.string().max(120)),
      seconds: clampedNumber(0, 6 * 3600).default(0),
      mockId: MockId,
    }),
  ),
  /** Bands the two writing tasks with the AI (needs an AI key). */
  'ielts:submitWriting': channel<SectionResult>()(
    z.object({
      format: Format.default('academic'),
      task1: z.object({ id: Id, text: z.string().max(12_000) }),
      task2: z.object({ id: Id, text: z.string().max(16_000) }),
      seconds: clampedNumber(0, 6 * 3600).default(0),
      mockId: MockId,
    }),
  ),
  /** Bands the speaking test from the transcripts and the measured fluency (needs an AI key). */
  'ielts:submitSpeaking': channel<SectionResult>()(
    z.object({
      id: Id,
      answers: z
        .array(
          z.object({
            part: z.union([z.literal(1), z.literal(2), z.literal(3)]),
            question: z.string().max(600),
            transcript: z.string().max(8000),
            durationSec: clampedNumber(0, 600),
            speakingSec: clampedNumber(0, 600).default(0),
            pauseCount: clampedNumber(0, 1000).default(0),
            longestPauseSec: clampedNumber(0, 600).default(0),
          }),
        )
        .min(1)
        .max(30),
      seconds: clampedNumber(0, 6 * 3600).default(0),
      mockId: MockId,
    }),
  ),
  'ielts:result': channel<SectionResult>()(z.object({ attemptId: z.number().int().positive() })),
  'ielts:setFormat': channel<IeltsOverview>()(z.object({ format: Format })),
} satisfies Record<`ielts:${string}`, ChannelDef>
