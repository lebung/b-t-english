// Dữ liệu các kênh IPC ISTQB trả về renderer
import type {
  AttemptSummary,
  Behaviour,
  BehaviourAcross,
  Comparability,
  Confidence,
  ErrorPattern,
  GroupStat,
  HistoryStats,
  LangSplit,
  LoChange,
  LoMastery,
  MasteryBand,
  Readiness,
  ReadinessResult,
} from './analysis'
import type { ComparisonVerdict, ScoreTrend } from './report'
import type { TutorThreadView } from './tutor'
import type {
  AnswerBy,
  ExamMode,
  GlossaryEntry,
  KLevel,
  LessonEntry,
  Misconception,
  QualityReview,
  Question,
  QuestionExplanation,
  QuestionOption,
  QuestionSource,
  QuestionStatus,
} from './types'

export interface IstqbChapterCard {
  n: number
  title: string
  los: number
  questions: number
  stat: GroupStat | null
}

export interface IstqbOverview {
  syllabus: { name: string; version: string; date: string; copyright: string }
  exam: { questions: number; passScore: number; minutes: number; minutesNonNative: number }
  chapters: IstqbChapterCard[]
  bank: { approved: number; official: number; pendingReview: number; flagged: number }
  standardMissing: { group: string[]; need: number; have: number }[]
  sampleSets: { set: string; questions: number }[]
  inProgress: { attemptId: string; mode: ExamMode; title: string; startedAt: string } | null
  recent: AttemptSummary[]
  readiness: ReadinessResult
  attempts: number
  langSplit: LangSplit
}

export interface StartExamInput {
  mode: ExamMode
  nonNative: boolean
  size?: number
  focusLos?: string[]
  sampleSet?: string
  // Chỉ với đề chuẩn: thi bằng tiếng Việt
  examLang?: 'vi'
}

export interface ReviewItem {
  index: number
  qid: string
  qversion: number
  lo: string
  loText: string
  chapter: number
  k: KLevel
  select: number
  stem: string
  options: QuestionOption[]
  correct: string[]
  given: string[]
  firstGiven: string[] | null
  changes: number
  ok: boolean
  skipped: boolean
  marked: boolean
  timeSec: number
  seenBefore: number
  official: boolean
  originLabel: string
  syllabusRef: string
  explanation: QuestionExplanation | null
  misconception: Misconception | null
  flagged: boolean
  explainReportId: number | null
  check: { chosen: string; correct: boolean } | null
}

export interface AttemptResultView {
  summary: AttemptSummary
  title: string
  mode: ExamMode
  passScore: number
  minutes: number
  nonNative: boolean
  syllabusVersion: string
  templateVersion: string
  scoringVersion: string
  startedAt: string
  chapters: GroupStat[]
  kLevels: GroupStat[]
  behaviour: Behaviour
  memory: { repeated: number; repeatPct: number | null; newPct: number | null; possibleMemorisation: boolean }
  weakLos: { lo: string; text: string; answered: number; correct: number }[]
  items: ReviewItem[]
}

export interface HistoryFilter {
  mode?: ExamMode
  passed?: boolean
  from?: string
  to?: string
  chapter?: number
  minPct?: number
  maxPct?: number
}

export interface DashboardFilter {
  mode?: ExamMode
  from?: string
  to?: string
  last?: number
}

export interface ComparisonView {
  attempts: AttemptSummary[]
  pairs: { a: string; b: string; result: Comparability }[]
  loChanges: LoChange[]
  patterns: {
    kind: ErrorPattern['kind']
    before: number
    after: number
    status: 'resolved' | 'persistent' | 'new' | 'improving'
  }[]
  behaviour: { id: string; behaviour: Behaviour }[]
  memory: {
    id: string
    repeated: number
    repeatPct: number | null
    newPct: number | null
    possibleMemorisation: boolean
  }[]
}

export interface DashboardView {
  filter: DashboardFilter
  stats: HistoryStats
  loTrend: (LoChange & { text: string })[]
  critical: {
    lo: string
    text: string
    pct: number
    answered: number
    recurring: boolean
    misconception: Misconception | null
  }[]
  terminology: TerminologyAccuracy
  los: (LoMastery & { text: string })[]
  chapters: GroupStat[]
  topics: (GroupStat & { title: string; los: string[]; shownBand: MasteryBand })[]
  kLevels: GroupStat[]
  patterns: ErrorPattern[]
  behaviour: BehaviourAcross
  trend: AttemptSummary[]
  readiness: ReadinessResult
  bands: { band: string; min: number; vi: string }[]
  confidenceVi: Record<Confidence, string>
}

export type ReportKind = 'attempt' | 'comparison' | 'gaps' | 'readiness' | 'explanation'

export interface ReportView {
  id: number
  kind: ReportKind
  subject: string
  version: number
  attemptIds: string[]
  questionIds: string[]
  syllabusVersion: string
  scoringVersion: string
  criteriaVersion: string
  provider: string
  model: string
  promptId: string
  promptVersion: number
  createdAt: string
  evidence: unknown
  data: AssessmentReport | ExplanationReport
}

// Báo cáo đánh giá đã lưu; trường tuỳ chọn thêm từ prompt v2 nên báo cáo cũ không có
export interface AssessmentReport {
  summaryVi: string
  overall?: {
    readiness: Readiness | null
    scoreTrend: ScoreTrend
    scoreTrendVi: string
    masteryVi: string
  }
  strengths: { lo: string; evidenceVi: string }[]
  weaknesses: {
    lo: string
    evidenceVi: string
    severity: 'critical' | 'high' | 'medium'
    chapter?: number
    section?: string
    mistakes?: number
    misconception?: Misconception | null
    correctionVi?: string
  }[]
  patterns: { kind: string; evidenceVi: string; strength: 'confirmed' | 'probable' | 'hypothesis' }[]
  improvement?: {
    summaryVi: string
    improved: ImprovementItem[]
    unchanged: ImprovementItem[]
    regressed: ImprovementItem[]
  }
  comparison?: {
    verdict: ComparisonVerdict
    summaryVi: string
    realImprovementVi: string[]
    noImprovementVi: string[]
    regressionVi: string[]
    repeatedMistakes: { lo: string; evidenceVi: string }[]
    newKnowledge: { lo: string; evidenceVi: string; validated: boolean }[]
    unresolved: { lo: string; evidenceVi: string }[]
    memorisationVi: string
    timePressureVi: string
  } | null
  recommendations: {
    actionVi: string
    los: string[]
    whyVi: string
    sectionRef?: string
    practiceVi?: string
    verifyVi?: string
    reassessVi?: string
  }[]
  readinessVi: string
  confidence: Confidence
  limitationsVi: string[]
}

export interface ImprovementItem {
  lo: string
  validated: boolean
  noteVi: string
}

export interface ExplanationReport {
  conceptVi: string
  whyCorrectVi: string
  optionsVi: Record<string, string>
  misconceptionVi: string
  syllabusRef: string
  exampleVi: string
  check: { stem: string; options: QuestionOption[]; answer: string[]; explanationVi: string }
}

export interface ReportListItem {
  id: number
  kind: ReportKind
  subject: string
  version: number
  createdAt: string
  provider: string
  model: string
  summary: string
}

export interface BankQuestionView {
  id: string
  version: number
  source: QuestionSource
  official: boolean
  originLabel: string
  lo: string
  chapter: number
  k: KLevel
  select: number
  difficulty: Question['difficulty']
  status: QuestionStatus
  stem: string
  options: QuestionOption[]
  // Rỗng khi đang thi (keysHidden)
  answer: string[]
  syllabusRef: string
  explanation: QuestionExplanation | null
  review: QualityReview | null
  note: string
  createdAt: string
  aiOnly: boolean
  humanReviewed: boolean
  // Đang thi: đáp án, giải thích, rà soát và ghi chú bị main giữ lại
  keysHidden: boolean
  answerBy: AnswerBy | null
  // Hội thoại hỏi thêm và phản biện của câu này với gia sư
  thread: string
}

// Kết quả phản biện đáp án
export interface DisputeResult {
  verdict: 'keep' | 'change' | 'unclear'
  correctAnswer: string[]
  // Đáp án đã đổi sang đáp án của người học (chỉ với đáp án AI giải hoặc người học chọn)
  changed: boolean
  // Đáp án in trong nguồn không tự đổi: câu được gắn cờ để người học đối chiếu
  flagged: boolean
  question: BankQuestionView
  // Hội thoại của câu, gồm lượt phản biện vừa rồi
  discussion: TutorThreadView
}

export interface DiagnosticPrep {
  focusLos: string[]
  unseen: { lo: string; count: number }[]
  generated: number
  notes: string[]
}

export interface ImportResult {
  added: BankQuestionView[]
  skipped: string[]
}

export type { Question }

export interface TermStat {
  answered: number
  correct: number
  lastWrong: boolean
}

export interface GlossaryView {
  glossaryVersion: string
  source: string
  licence: string
  licenceUrl: string
  retrieved: string
  terms: (GlossaryEntry & { stat: TermStat })[]
  accuracy: TerminologyAccuracy
}

export interface TerminologyAccuracy {
  answered: number
  correct: number
  pct: number | null
  termsPractised: number
  confidence: Confidence
  weakest: { slug: string; name: string; wrong: number; answered: number }[]
}

export type TermDirection = 'def2term' | 'term2def'

// Một câu luyện thuật ngữ; đáp án ở main tới khi người học trả lời
export interface TermQuizQuestion {
  qid: string
  direction: TermDirection
  prompt: string
  options: { id: string; text: string }[]
}

export interface TermAnswerResult {
  correct: boolean
  correctOptionId: string
  term: GlossaryEntry
}

export interface LessonListItem {
  lo: string
  chapter: number
  k: KLevel
  loText: string
  titleVi: string
  summaryVi: string
  origin: LessonEntry['origin'] | null
  band: string | null
  answered: number
}

export interface LessonView {
  lo: string
  chapter: number
  chapterTitle: string
  k: KLevel
  loText: string
  lesson: LessonEntry | null
  originLabel: string
  mastery: LoMastery | null
  terms: GlossaryEntry[]
  practiceQuestions: number
  prev: string | null
  next: string | null
}

export interface CheckAnswerResult {
  correct: boolean
  answer: string[]
  explanationVi: string
}
