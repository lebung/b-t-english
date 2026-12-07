// Kiểu dùng chung của mode ISTQB (mô phỏng thi và đánh giá CTFL v4.0.1)

export type KLevel = 1 | 2 | 3

export interface SyllabusLo {
  id: string
  chapter: number
  section: string
  k: KLevel
  text: string
}

export interface SyllabusChapter {
  n: number
  title: string
  minutes: number
  keywords: string[]
  sections: { id: string; title: string }[]
}

export interface BlueprintGroup {
  chapter: number
  k: KLevel
  los: string[]
  questions: number
}

export interface ExamConfig {
  questions: number
  points: number
  passScore: number
  passPercent: number
  minutes: number
  minutesNonNative: number
  rulesVersion: string
  tablesVersion: string
  minutesPerK: { K1: number; K2: number; K3: number }
  structureSource: string
}

export interface Syllabus {
  source: { name: string; version: string; date: string; url: string; copyright: string }
  exam: ExamConfig
  chapters: SyllabusChapter[]
  los: SyllabusLo[]
  blueprint: BlueprintGroup[]
  // LO của mọi câu trong đề mẫu chính thức (theo chữ cái bộ đề), để phân loại câu mẫu nhập vào
  sampleExamLos: Record<string, { number: number; lo: string }[]>
}

// Danh sách thẻ hiểu lầm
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
export type Misconception = (typeof MISCONCEPTIONS)[number]

// Nguồn câu hỏi; chỉ 'sample-import' là câu chính thức của ISTQB
export type QuestionSource = 'bundled' | 'ai-generated' | 'image-import' | 'sample-import' | 'manual'
export type QuestionStatus = 'approved' | 'needs_review' | 'flagged' | 'rejected'

export interface QuestionOption {
  key: string
  text: string
}

export interface QuestionExplanation {
  conceptVi: string
  explanationVi: string
  optionsVi: Record<string, string>
  misconceptions: Record<string, Misconception>
  exampleVi: string
  writtenBy?: string
}

// Một phiên bản câu hỏi; phiên bản không đổi, sửa tạo phiên bản mới
export interface Question {
  id: string
  version: number
  source: QuestionSource
  official: boolean
  originLabel: string
  provenance: Record<string, unknown>
  // Tài liệu chính thức hoặc của người học: chỉ lưu trên máy, không đồng bộ
  private: boolean
  syllabusVersion: string
  lo: string
  chapter: number
  k: KLevel
  select: number
  difficulty: Difficulty
  stem: string
  options: QuestionOption[]
  answer: string[]
  syllabusRef: string
  explanation: QuestionExplanation | null
  status: QuestionStatus
  review: QualityReview | null
  createdAt: string
  // Ai đặt đáp án: in trong nguồn, AI tự giải (nguồn không có), hay người học chọn
  answerBy?: AnswerBy
}

export type AnswerBy = 'source' | 'ai' | 'learner'

export interface QualityStage {
  stage: string
  ok: boolean
  note: string
}

export interface QualityReview {
  at: string
  stages: QualityStage[]
  independentAnswer: string[] | null
  conflict: boolean
  provider: string
  model: string
  promptVersion: number
  difficulty?: { level: 'easy' | 'medium' | 'hard'; reason: string }
  // Ai duyệt: một lần rà soát AI không bao giờ được coi là bằng chứng (§9)
  approvedBy?: 'ai' | 'human' | null
  humanReviewed?: boolean
}

// Tên tiếng Việt của các giai đoạn rà soát (giai đoạn AI và giai đoạn app tự thêm)
export const QUALITY_STAGE_VI: Record<string, string> = {
  content_extraction: 'Trích xuất nội dung',
  lo_alignment: 'Khớp Learning Objective',
  lo_classification: 'Phân loại LO',
  k_level: 'Mức nhận thức (K-level)',
  syllabus_scope: 'Trong phạm vi syllabus',
  single_best_answer: 'Đúng số đáp án',
  ambiguity: 'Không mơ hồ',
  distractor_quality: 'Chất lượng phương án nhiễu',
  terminology: 'Thuật ngữ ISTQB',
  language_clarity: 'Ngôn ngữ rõ ràng',
  negative_wording: 'Câu phủ định',
  scenario_completeness: 'Tình huống đủ dữ kiện',
  answer_key: 'Kiểm tra đáp án (AI giải độc lập)',
  duplicate_check: 'Kiểm tra trùng lặp',
  difficulty: 'Ước lượng độ khó',
}
export const DIFFICULTY_VI = { easy: 'Dễ', medium: 'Trung bình', hard: 'Khó' } as const

export type ExamMode = 'standard' | 'adaptive' | 'diagnostic' | 'sample'

// Một câu của bài thi, chụp lại lúc bắt đầu bài
export type Difficulty = 'easy' | 'medium' | 'hard'

export interface AttemptItem {
  qid: string
  qversion: number
  lo: string
  chapter: number
  k: KLevel
  select: number
  stem: string
  options: QuestionOption[]
  // Đáp án lúc thi (không bao giờ gửi tới renderer trước khi nộp)
  correct: string[]
  source: QuestionSource
  official: boolean
  misconceptions: Record<string, Misconception>
  seenBefore: number
  given: string[]
  firstGiven: string[] | null
  changes: number
  timeSec: number
  marked: boolean
  answeredAtSec: number | null
  // Ảnh chụp tài liệu rà soát lúc thi (bài từ 1.26.0), để xem lại đúng như lúc làm
  difficulty?: Difficulty
  syllabusRef?: string
  originLabel?: string
  explanation?: QuestionExplanation | null
}

export interface AttemptConfig {
  questions: number
  minutes: number
  passScore: number
  nonNative: boolean
  focusLos: string[]
  title: string
  // Đề thi thử tiếng Việt: chỉ hiện tiếng Việt, khoá 60 phút như kỳ thi bản tiếng Việt
  examLang?: 'vi'
}

export interface AttemptRecord {
  id: string
  userId: string
  mode: ExamMode
  examId: string
  templateVersion: string
  syllabusVersion: string
  scoringVersion: string
  config: AttemptConfig
  status: 'in_progress' | 'submitted'
  startedAt: string
  submittedAt: string | null
  durationSec: number
  score: number
  maxScore: number
  passed: boolean
  items: AttemptItem[]
}

// Phần renderer nhận khi đang thi: không đáp án, không hiểu lầm
export interface ExamQuestionView {
  index: number
  stem: string
  options: QuestionOption[]
  select: number
  lo: string
  k: KLevel
  official: boolean
  originLabel: string
  given: string[]
  marked: boolean
  timeSec: number
}

export interface ExamView {
  attemptId: string
  mode: ExamMode
  title: string
  startedAt: string
  minutes: number
  elapsedSec: number
  passScore: number
  questions: ExamQuestionView[]
  examLang?: 'vi'
}

// Một thuật ngữ ISTQB Glossary (định nghĩa Anh giữ nguyên, CC BY 4.0) kèm giải thích của B&T
export interface GlossaryEntry {
  slug: string
  name: string
  abbreviation: string
  definition: string
  version: number
  chapters: number[]
  synonyms: string[]
  seeAlso: string[]
  references: string[]
  termVi: string
  explainVi: string
  exampleVi: string
  confusedWith: { slug: string; noteVi: string }[]
}

export interface GlossaryFile {
  glossaryVersion: string
  source: string
  licence: string
  licenceUrl: string
  retrieved: string
  note: string
  terms: GlossaryEntry[]
}

export interface LessonEntry {
  titleVi: string
  summaryVi: string
  bodyVi: string
  trapsVi: string[]
  confuseVi: { a: string; b: string; noteVi: string }[]
  syllabusRef: string
  // ayazhamiya: chuyển thể từ github.com/ayazhamiya/istqb-ctfl-practice-exam (MIT); bt: do B&T viết
  origin: 'ayazhamiya' | 'ayazhamiya+bt' | 'bt'
}
