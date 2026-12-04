// Kiểu dữ liệu IELTS chép từ hợp đồng desktop (src/modules/ielts/contract.ts, bỏ phần IPC/zod)
// để dòng lesson_attempts.details điện thoại ghi có cùng hình dạng desktop đọc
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
  /** Thưởng XP (desktop); bản điện thoại luôn lưu null. */
  reward: unknown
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
