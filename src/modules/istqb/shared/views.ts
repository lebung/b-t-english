// What the ISTQB IPC channels return to the renderer.
import type {
  AttemptSummary,
  Behaviour,
  BehaviourAcross,
  Comparability,
  Confidence,
  ErrorPattern,
  GroupStat,
  HistoryStats,
  LoChange,
  LoMastery,
  MasteryBand,
  Readiness,
  ReadinessResult,
} from './analysis'
import type { ComparisonVerdict, ScoreTrend } from './report'
import type {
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
  /** Blueprint groups the approved bank cannot fill yet (a standard exam needs all of them). */
  standardMissing: { group: string[]; need: number; have: number }[]
  sampleSets: { set: string; questions: number }[]
  inProgress: { attemptId: string; mode: ExamMode; title: string; startedAt: string } | null
  recent: AttemptSummary[]
  readiness: ReadinessResult
  attempts: number
}

export interface StartExamInput {
  mode: ExamMode
  nonNative: boolean
  size?: number
  focusLos?: string[]
  sampleSet?: string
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
  /** Misconception behind the option(s) the learner chose, when known. */
  misconception: Misconception | null
  /** The question has since been flagged (e.g. a disputed key): the score is kept, the flag is shown. */
  flagged: boolean
  /** Latest stored AI explanation of this question in this attempt (reused instead of a new AI call). */
  explainReportId: number | null
  /** Latest answer to that explanation's verification question. */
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
  /** Only the latest N attempts (after the other filters). */
  last?: number
}

export interface ComparisonView {
  attempts: AttemptSummary[]
  /** Comparability of each later attempt with the first (baseline). */
  pairs: { a: string; b: string; result: Comparability }[]
  loChanges: LoChange[]
  patterns: {
    kind: ErrorPattern['kind']
    before: number
    after: number
    status: 'resolved' | 'persistent' | 'new' | 'improving'
  }[]
  behaviour: { id: string; behaviour: Behaviour }[]
  /** Accuracy on questions seen before vs. new ones, per attempt (a large gap suggests memorisation). */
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
  /** LO change from the earlier attempts to the latest three (validated = the later answers were new questions). */
  loTrend: (LoChange & { text: string })[]
  /** The most serious current gaps: weak/critical LOs with evidence, or errors that recur across sessions. */
  critical: {
    lo: string
    text: string
    pct: number
    answered: number
    recurring: boolean
    misconception: Misconception | null
  }[]
  /** Term drills (definition ↔ term): the terminology part of knowledge mastery. */
  terminology: TerminologyAccuracy
  los: (LoMastery & { text: string })[]
  chapters: GroupStat[]
  /** Per syllabus section ("topic"), between chapter and LO. */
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

/**
 * A stored assessment report. Fields marked optional were added with prompt v2 / assessment-criteria-2: reports
 * stored before that lack them and are shown as they were (stored reports are never rewritten).
 */
export interface AssessmentReport {
  summaryVi: string
  /** Overall assessment: readiness and score trend exactly as computed, with the wording around them. */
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
  /** Improvement analysis: LOs that improved, stayed the same or regressed (validated = with new questions). */
  improvement?: {
    summaryVi: string
    improved: ImprovementItem[]
    unchanged: ImprovementItem[]
    regressed: ImprovementItem[]
  }
  /** Comparison reports only. */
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
    /** Syllabus section to read, e.g. "4.2". */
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
  /** Number of options to choose (2 for "Select TWO"). */
  select: number
  difficulty: Question['difficulty']
  status: QuestionStatus
  stem: string
  options: QuestionOption[]
  /** Empty while an exam is in progress (keysHidden). */
  answer: string[]
  syllabusRef: string
  explanation: QuestionExplanation | null
  review: QualityReview | null
  note: string
  createdAt: string
  /** Approved by the AI review only, nobody has checked it yet (shown as a badge; the learner can confirm). */
  aiOnly: boolean
  /** The learner confirmed this version. */
  humanReviewed: boolean
  /** An exam is in progress: answer, explanation, review details and notes are withheld by the main process. */
  keysHidden: boolean
}

export interface DiagnosticPrep {
  focusLos: string[]
  /** Unseen approved questions per focus LO after preparation. */
  unseen: { lo: string; count: number }[]
  generated: number
  notes: string[]
}

export interface ImportResult {
  added: BankQuestionView[]
  /** Questions the AI could not read reliably. */
  skipped: string[]
}

export type { Question }

export interface TermStat {
  answered: number
  correct: number
  /** Wrong in the latest answer. */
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

/** Terminology accuracy from the term drills (definition ↔ term), with the evidence behind it. */
export interface TerminologyAccuracy {
  answered: number
  correct: number
  pct: number | null
  termsPractised: number
  confidence: Confidence
  /** Terms answered wrongly most often (at least once). */
  weakest: { slug: string; name: string; wrong: number; answered: number }[]
}

export type TermDirection = 'def2term' | 'term2def'

/** One drill question; the answer stays in the main process until the learner answers. */
export interface TermQuizQuestion {
  qid: string
  direction: TermDirection
  /** The definition (def2term) or the term (term2def). */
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

/** Result of answering the verification question of an AI explanation. */
export interface CheckAnswerResult {
  correct: boolean
  answer: string[]
  explanationVi: string
}
