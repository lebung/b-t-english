// Kiểu nội dung và view của mode Code (học lập trình, Java trước), dùng chung main và renderer
import type { ProviderId, Reward } from '@shared/types'

export type RichText = string

export interface CodeTerm {
  en: string
  vi: string
  note?: string
}

interface StepBase {
  id: string
}

export interface ExplainStep extends StepBase {
  kind: 'explain'
  title: string
  body: RichText
  code?: string
  runnable?: boolean
}

export interface PredictStep extends StepBase {
  kind: 'predict'
  prompt: RichText
  code: string
  options: string[]
  answer: number
  stdin?: string
  explanation: RichText
}

export interface OrderStep extends StepBase {
  kind: 'order'
  prompt: RichText
  lines: string[]
  explanation: RichText
}

export interface FillStep extends StepBase {
  kind: 'fill'
  prompt: RichText
  code: string
  blanks: { answers: string[]; options?: string[] }[]
  explanation: RichText
}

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
  output: string
  hidden?: boolean
}

export interface WriteStep extends StepBase {
  kind: 'write'
  prompt: RichText
  starter: string
  tests: CodeTest[]
  hints: RichText[]
  solution: string
  explanation: RichText
}

export interface QuizStep extends StepBase {
  kind: 'quiz'
  prompt: RichText
  code?: string
  options: string[]
  answer: number[]
  explanation: RichText
}

export type CodeStep = ExplainStep | PredictStep | OrderStep | FillStep | FixStep | WriteStep | QuizStep
export type PracticeStep = Exclude<CodeStep, ExplainStep>

export interface CodeLesson {
  id: string
  title: string
  titleEn: string
  summary: string
  minutes: number
  objective: string
  terms: CodeTerm[]
  steps: CodeStep[]
  project?: boolean
}

export interface CodeChapter {
  id: string
  track: 'java'
  order: number
  title: string
  titleEn: string
  exam: string
  summary: string
  lessons: CodeLesson[]
}

// Các view
export type LessonStatus = 'locked' | 'new' | 'done'

export interface CodeLessonCard {
  id: string
  title: string
  titleEn: string
  summary: string
  minutes: number
  project: boolean
  status: LessonStatus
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
  source: 'system' | 'bundled' | null
  version: string | null
  percent: number | null
  phase: 'download' | 'verify' | 'extract' | null
  downloadBytes: number | null
  error: string | null
}

export interface CodeOverview {
  chapters: CodeChapterView[]
  totals: { lessons: number; done: number }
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
  compileErrors: CompileError[]
  stdout: string
  stderr: string
  exitCode: number | null
  timedOut: boolean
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
