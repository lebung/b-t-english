// Shared types of the ISTQB module (CTFL v4.0.1 exam simulator and assessment). Used by main and renderer.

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
  /** LO of every question of the official sample exams (by set letter), used to classify imported sample questions. */
  sampleExamLos: Record<string, { number: number; lo: string }[]>
}

/** Tags for the misconception behind a wrong option. */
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

/** Where a question comes from. Only 'sample-import' questions are official ISTQB questions. */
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
  /** Set when the explanation was written by AI (e.g. "AI (gemini/gemini-2.5-flash)"); bundled ones are by B&T. */
  writtenBy?: string
}

/** One version of a question. Versions never change; an edit creates a new version. */
export interface Question {
  id: string
  version: number
  source: QuestionSource
  /** True only for questions imported from an official ISTQB sample exam. */
  official: boolean
  /** Human-readable origin, e.g. "ISTQB Sample Exam A v1.7 – Q12" or "AI (gemini-2.5-flash), 2026-12-02". */
  originLabel: string
  provenance: Record<string, unknown>
  /** Official / user-owned material: kept on this PC only (never synced). */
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
}

export interface QualityStage {
  stage: string
  ok: boolean
  note: string
}

export interface QualityReview {
  at: string
  stages: QualityStage[]
  /** Answer the reviewer derived without seeing the key (independent check). */
  independentAnswer: string[] | null
  conflict: boolean
  provider: string
  model: string
  promptVersion: number
  /** Difficulty estimated by the reviewer (stage 9), with its reason. Absent in reviews before prompt v2. */
  difficulty?: { level: 'easy' | 'medium' | 'hard'; reason: string }
  /** Who approved this version: an AI review alone is never treated as proof (§9). */
  approvedBy?: 'ai' | 'human' | null
  /** True once the learner confirmed the question (an append-only 'approved' event by the user). */
  humanReviewed?: boolean
}

/** Vietnamese names of the quality-review stages (AI stages and the ones the app adds itself). */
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

/** One question of an attempt, as snapshotted when the exam started. */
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
  /** The key at the time of the exam (never sent to the renderer before submission). */
  correct: string[]
  source: QuestionSource
  official: boolean
  misconceptions: Record<string, Misconception>
  /** Times this question had been answered in earlier submitted attempts when this one started. */
  seenBefore: number
  given: string[]
  /** First answer the learner chose (to see changes). */
  firstGiven: string[] | null
  changes: number
  timeSec: number
  marked: boolean
  /** Seconds into the exam when the final answer was given (time-pressure analysis). */
  answeredAtSec: number | null
  /**
   * Snapshot of the question's review material at the time of the exam (attempts from 1.26.0 on), so an old attempt
   * is reviewed exactly as it was taken even if the bundled question is later edited. Older attempts fall back to the
   * stored question version.
   */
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
  /** Learning Objectives a diagnostic/adaptive exam targets. */
  focusLos: string[]
  title: string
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

/** What the renderer gets while an exam runs: no keys, no misconceptions. */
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
}

/** One ISTQB Glossary term (English definition unchanged, CC BY 4.0) with B&T's Vietnamese explanation. */
export interface GlossaryEntry {
  slug: string
  name: string
  abbreviation: string
  definition: string
  /** Version of this term in the ISTQB Glossary. */
  version: number
  /** CTFL v4.0.1 chapters that list it as a keyword. */
  chapters: number[]
  synonyms: string[]
  seeAlso: string[]
  /** Sources the ISTQB Glossary cites, e.g. "After ISO 24765". */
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

/** Vietnamese study lesson for one Learning Objective. */
export interface LessonEntry {
  titleVi: string
  summaryVi: string
  /** Markdown. */
  bodyVi: string
  trapsVi: string[]
  confuseVi: { a: string; b: string; noteVi: string }[]
  syllabusRef: string
  /** ayazhamiya = adapted from github.com/ayazhamiya/istqb-ctfl-practice-exam (MIT); bt = written by B&T. */
  origin: 'ayazhamiya' | 'ayazhamiya+bt' | 'bt'
}
