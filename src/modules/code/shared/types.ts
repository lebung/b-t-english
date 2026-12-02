// Content and view types of the Code module (learn programming – Java first). Shared by main and renderer.
//
// A lesson is a short sequence of steps (5–7 minutes). Explanations are kept short and alternate with
// something to DO every one or two screens: predict the output, put lines in order, fill blanks, fix a bug,
// write a program that passes tests, or answer an exam-style question. The chapter order follows the published
// topic list of the Oracle Java certification exams; every text and exercise is original.
import type { ProviderId, Reward } from '@shared/types'

/** Simple text: paragraphs separated by a blank line, `- ` bullet lines, **bold** and `inline code`. */
export type RichText = string

export interface CodeTerm {
  /** English technical term, saved to the vocabulary bank ("English for IT"). */
  en: string
  vi: string
  note?: string
}

interface StepBase {
  /** Unique inside the lesson, [a-z0-9-]. */
  id: string
}

export interface ExplainStep extends StepBase {
  kind: 'explain'
  title: string
  body: RichText
  /** Example program shown under the text. */
  code?: string
  /** The example can be run with the "Run" button (it must be a complete program). */
  runnable?: boolean
}

/** Read a program and pick what it prints. */
export interface PredictStep extends StepBase {
  kind: 'predict'
  prompt: RichText
  code: string
  /** Possible outputs, shown as they would appear in the console. */
  options: string[]
  /** Index into options. */
  answer: number
  /** What the user types when the program reads input (also pre-filled when the learner runs it). */
  stdin?: string
  explanation: RichText
}

/** Put shuffled lines back in the right order (a Parsons problem). */
export interface OrderStep extends StepBase {
  kind: 'order'
  prompt: RichText
  /** The lines in the CORRECT order, with their indentation. The app shuffles them. */
  lines: string[]
  explanation: RichText
}

/** Fill the gaps `[[0]]`, `[[1]]`, … in a program. */
export interface FillStep extends StepBase {
  kind: 'fill'
  prompt: RichText
  code: string
  /** One entry per gap: accepted answers (exact after trimming), optional choices shown as chips. */
  blanks: { answers: string[]; options?: string[] }[]
  explanation: RichText
}

/** Fix a broken program so it compiles and prints the expected output. */
export interface FixStep extends StepBase {
  kind: 'fix'
  prompt: RichText
  code: string
  stdin?: string
  expectedOutput: string
  hint: RichText
  solution: string
  explanation: RichText
}

export interface CodeTest {
  stdin?: string
  /** Expected console output (compared line by line, trailing spaces and the final newline ignored). */
  output: string
  /** Not shown to the learner before checking. */
  hidden?: boolean
}

/** Write (or complete) a program that passes the tests. */
export interface WriteStep extends StepBase {
  kind: 'write'
  prompt: RichText
  starter: string
  tests: CodeTest[]
  /** Progressive hints: a nudge first, the last one almost gives the answer. */
  hints: RichText[]
  solution: string
  explanation: RichText
}

/** Exam-style multiple choice (original question in the style of the certification). */
export interface QuizStep extends StepBase {
  kind: 'quiz'
  prompt: RichText
  code?: string
  options: string[]
  /** Indexes of every correct option ("choose two" questions have two). */
  answer: number[]
  explanation: RichText
}

export type CodeStep = ExplainStep | PredictStep | OrderStep | FillStep | FixStep | WriteStep | QuizStep
export type PracticeStep = Exclude<CodeStep, ExplainStep>

export interface CodeLesson {
  /** Unique, e.g. 'java-1-01-hello'. */
  id: string
  title: string
  titleEn: string
  summary: string
  minutes: number
  /** The exam objective this lesson covers, in the exam's own words (English). */
  objective: string
  terms: CodeTerm[]
  steps: CodeStep[]
  /** The chapter project (a bigger program at the end of the chapter). */
  project?: boolean
}

export interface CodeChapter {
  id: string
  track: 'java'
  order: number
  title: string
  titleEn: string
  /** Certification the chapter prepares for, e.g. 'Oracle Java Foundations (1Z0-811)'. */
  exam: string
  summary: string
  lessons: CodeLesson[]
}

// ---------- views ----------
export type LessonStatus = 'locked' | 'new' | 'done'

export interface CodeLessonCard {
  id: string
  title: string
  titleEn: string
  summary: string
  minutes: number
  project: boolean
  status: LessonStatus
  /** Best score so far (first-try correct practice steps / practice steps), 0..1. */
  best: number | null
  attempts: number
}

export interface CodeChapterView {
  id: string
  order: number
  title: string
  titleEn: string
  exam: string
  summary: string
  lessons: CodeLessonCard[]
  done: number
}

export type RuntimeState = 'checking' | 'missing' | 'installing' | 'ready' | 'error'

export interface JavaRuntimeStatus {
  state: RuntimeState
  /** 'system' = a JDK already installed on this PC; 'bundled' = downloaded by the app. */
  source: 'system' | 'bundled' | null
  version: string | null
  /** Download/extract progress 0..100 while installing. */
  percent: number | null
  phase: 'download' | 'verify' | 'extract' | null
  /** Approximate download size in bytes (shown before installing). */
  downloadBytes: number | null
  error: string | null
}

export interface CodeOverview {
  chapters: CodeChapterView[]
  totals: { lessons: number; done: number }
  /** First lesson not done yet. */
  next: { id: string; title: string } | null
  runtime: JavaRuntimeStatus
  aiAvailable: boolean
}

export interface CodeLessonView {
  lesson: CodeLesson
  chapter: { id: string; title: string; order: number }
  index: number
  count: number
  best: number | null
  next: { id: string; title: string } | null
  runtime: JavaRuntimeStatus
  aiAvailable: boolean
}

export interface CompileError {
  line: number | null
  message: string
}

export interface RunResult {
  ok: boolean
  /** The program did not compile. */
  compileErrors: CompileError[]
  stdout: string
  stderr: string
  exitCode: number | null
  timedOut: boolean
  /** Output was cut off at the size limit. */
  truncated: boolean
  ms: number
}

export interface TestOutcome {
  passed: boolean
  stdin: string
  expected: string
  actual: string
  hidden: boolean
}

export interface CheckResult {
  passed: boolean
  run: RunResult
  tests: TestOutcome[]
}

export interface StepResult {
  stepId: string
  /** Solved on the first try (no wrong answer, no revealed solution). */
  firstTry: boolean
  solved: boolean
}

export interface CompleteResult {
  lessonId: string
  score: number
  best: number
  firstTime: boolean
  reward: Reward
  next: { id: string; title: string } | null
}

export interface CodeExplanation {
  explanationVi: string
  hint: string
  provider: ProviderId
}
