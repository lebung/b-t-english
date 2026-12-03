// Hợp đồng IPC của module IELTS ('ielts:*'): đề thi thử, chấm bằng đáp án/AI, lịch sử band
import { z } from 'zod'
import { channel, clampedNumber, NoInput, type ChannelDef } from '@shared/ipc'
import type { Reward } from '@shared/types'
import type { IeltsFormat, IeltsSkill } from '@core/ielts'

export type { IeltsFormat, IeltsSkill }

// Một lựa chọn đáp án
export interface IeltsOption {
  key: string
  text: string
}

// Câu hỏi hiển thị khi làm bài (không có đáp án)
export interface IeltsQuestion {
  n: number
  prompt: string
  // Lựa chọn riêng của câu; nếu không thì dùng lựa chọn của nhóm
  options: IeltsOption[] | null
}

// Bố cục câu hỏi (ghi chú, bảng, sơ đồ)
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

// Nhóm câu hỏi dùng chung hướng dẫn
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

// Bài đọc hiển thị
export interface ReadingPassageView {
  id: string
  title: string
  words: number
  texts: { id: string; heading: string | null; paragraphs: { id: string; text: string }[] }[]
  groups: IeltsGroup[]
}

// Phần nghe hiển thị
export interface ListeningPartView {
  id: string
  part: number
  title: string
  speakers: { id: string; name: string; gender: 'female' | 'male'; accent: 'en-GB' | 'en-US' | 'en-AU' }[]
  // Lời thoại bản ghi, app đọc to; chỉ hiện sau phần thi
  lines: { speaker: string; text: string; pauseMs: number }[]
  groups: IeltsGroup[]
}

// Đặc tả biểu đồ Task 1
export interface ChartSpec {
  kind: string
  title?: string
  [k: string]: unknown
}

// Đề Writing hiển thị
export interface WritingTaskView {
  id: string
  task: 'ac1' | 'gt1' | 'task2'
  prompt: string
  chart: ChartSpec | null
  bullets: string[] | null
  minWords: number
  minutes: number
}

// Bộ đề Speaking hiển thị
export interface SpeakingSetView {
  id: string
  title: string
  part1: { topic: string; questions: string[] }[]
  part2: { topic: string; bullets: string[]; followUp: string[] }
  part3: { title: string; questions: string[] }[]
}

// Một phần thi đưa cho renderer
export type SectionView =
  | { skill: 'listening'; id: string; title: string; minutes: number; parts: ListeningPartView[] }
  | {
      skill: 'reading'
      id: string
      title: string
      format: IeltsFormat
      minutes: number
      passages: ReadingPassageView[]
    }
  | { skill: 'writing'; id: string; title: string; format: IeltsFormat; minutes: number; tasks: WritingTaskView[] }
  | { skill: 'speaking'; id: string; title: string; minutes: number; set: SpeakingSetView }

// Một câu đã xem lại sau phần Listening/Reading
export interface ReviewItem {
  n: number
  given: string
  correct: boolean
  answers: string[]
  explanation: string
  evidence: string
  where: string
}

// Điểm một tiêu chí chấm
export interface CriterionResult {
  key: string
  name: string
  band: number
  commentVi: string
}

// Kết quả chấm một bài viết
export interface WritingTaskResult {
  task: 'ac1' | 'gt1' | 'task2'
  words: number
  minWords: number
  band: number
  criteria: CriterionResult[]
  strengthsVi: string
  improveVi: string
  // Vài câu viết lại ở band cao hơn
  upgrades: { original: string; better: string; whyVi: string }[]
}

// Kết quả một phần thi
export interface SectionResult {
  attemptId: number
  skill: IeltsSkill
  testId: string
  title: string
  band: number
  // Listening/Reading: số câu đúng trên outOf
  raw: number | null
  outOf: number | null
  review: ReviewItem[]
  writing: WritingTaskResult[] | null
  speaking: { criteria: CriterionResult[]; strengthsVi: string; improveVi: string; transcriptWords: number } | null
  // Band là ước lượng (quy đổi từ bảng trung bình hoặc do AI)
  note: string
  mockId: string | null
  reward: Reward | null
  createdAt: string
}

// Thẻ một đề thi thử
export interface MockTestCard {
  n: number
  format: IeltsFormat
  listening: string
  reading: string
  task1: string
  task2: string
  speaking: string
  // Lần làm xong gần nhất của đề này (đủ 4 kỹ năng)
  lastOverall: number | null
}

// Thẻ một lần làm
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

// Kết quả một lượt thi thử đủ bốn kỹ năng
export interface MockResultCard {
  mockId: string
  n: number | null
  format: IeltsFormat
  bands: Record<IeltsSkill, number>
  overall: number
  finishedAt: string
}

// Dữ liệu trang chủ IELTS
export interface IeltsOverview {
  target: number | null
  format: IeltsFormat
  // Band mới nhất mỗi kỹ năng
  latest: Record<IeltsSkill, number | null>
  // Tổng ước lượng từ band mới nhất mỗi kỹ năng (null đến khi đủ bốn)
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
  // Một phần thi; Listening/Reading không kèm đáp án, Writing dùng id task1/task2
  'ielts:section': channel<SectionView>()(
    z.object({
      skill: Skill,
      id: Id,
      format: Format.default('academic'),
      task2: Id.optional(),
    }),
  ),
  // Chấm phần Listening/Reading; answers ánh xạ số câu → đáp án
  'ielts:submitObjective': channel<SectionResult>()(
    z.object({
      skill: z.enum(['listening', 'reading']),
      id: Id,
      answers: z.record(z.string().regex(/^\d{1,2}$/), z.string().max(120)),
      seconds: clampedNumber(0, 6 * 3600).default(0),
      mockId: MockId,
    }),
  ),
  // Chấm hai bài viết bằng AI (cần khoá AI)
  'ielts:submitWriting': channel<SectionResult>()(
    z.object({
      format: Format.default('academic'),
      task1: z.object({ id: Id, text: z.string().max(12_000) }),
      task2: z.object({ id: Id, text: z.string().max(16_000) }),
      seconds: clampedNumber(0, 6 * 3600).default(0),
      mockId: MockId,
    }),
  ),
  // Chấm bài nói từ bản ghi và độ trôi chảy đo được (cần khoá AI)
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
