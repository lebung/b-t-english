// Hợp đồng IPC của module journey (kênh "journey:*") và các kiểu dùng chung
import { z } from 'zod'
import { CefrSchema } from '@shared/content'
import { channel, clampedNumber, NoInput, type ChannelDef } from '@shared/ipc'
import type { Cefr } from '@shared/content'
import type { LessonCheck } from '@shared/courseLesson'
import type {
  AssessmentResult,
  AssessmentItemView,
  PlanLesson,
  ProviderId,
  Reward,
  Roadmap,
  Skill,
  SkillLevel,
} from '@shared/types'
import type { MasteryDetail, MasteryOverview, RetryQuiz } from '@shared/mastery'
import { SESSION_MINUTES, type LearningSession, type SessionCheck } from '@shared/session'

export type { LearningSession, SessionCheck } from '@shared/session'

export type ObjectiveSkill = 'vocabulary' | 'grammar' | 'reading' | 'listening'

export interface ProductiveEstimate {
  skill: 'writing' | 'speaking'
  cefr: Cefr
  score: number
  method: 'ai' | 'heuristic'
  note: string
  strengths: string[]
  improvements: string[]
  provider: ProviderId | null
}

export interface AssessmentSession {
  id: number
  startedAt: string
  startLevel: Cefr
  completedAt: string | null
  current: AssessmentItemView | null
  progress: { skill: ObjectiveSkill; answered: number; total: number; done: boolean }[]
  answeredTotal: number
  objectiveTotal: number
  writing: ProductiveEstimate | null
  speaking: ProductiveEstimate | null
  aiAvailable: boolean
  tasks: {
    writing: { en: string; vi: string }
    speaking: { en: string; vi: string }
  }
}

export interface AssessmentSummary {
  id: number
  completedAt: string
  overall: Cefr
}

export interface RoadmapView extends Roadmap {
  currentWeek: number
  fallbackReason?: string
}

export interface PlanLessonView extends PlanLesson {
  route: string
  skill: Skill | null
  autoDone: boolean
}

export interface TodayPlan {
  date: string
  lessons: PlanLessonView[]
  doneCount: number
  totalMinutes: number
  doneMinutes: number
}

export interface PlanStatusResult {
  plan: TodayPlan
  reward: Reward | null
}

export interface ContinueItem {
  module: string
  title: string
  route: string
  at: string
}

export interface DashboardData {
  plan: TodayPlan
  roadmap: {
    id: number
    headline: string
    currentWeek: number
    totalWeeks: number
    weekTheme: string | null
    weekObjectives: string[]
    weekFocus: Skill[]
  } | null
  lastAssessment: AssessmentSummary | null
  continue: ContinueItem | null
  tip: { en: string; vi: string }
  dueCards: number
}

// Trạng thái bài: done, tested-out, placed (dưới trình độ xếp lớp), todo
export type CourseLessonStatus = 'done' | 'tested-out' | 'placed' | 'todo'

export interface CourseLessonSummary {
  id: string
  order: number
  title: string
  description: string | null
  completed: boolean
  status: CourseLessonStatus
}

export interface CourseUnitView {
  id: string
  order: number
  cefr: Cefr
  title: string
  description: string | null
  icon: string | null
  lessons: CourseLessonSummary[]
  completed: number
  total: number
  testable: boolean
}

export interface CourseLevelView {
  cefr: Cefr
  title: string
  canDo: string | null
  checkpoint: string | null
  units: CourseUnitView[]
  completed: number
  total: number
  placed: boolean
}

export interface CourseOverview {
  attribution: string
  sourceUrl: string
  license: string
  recommendedLevel: Cefr
  placedLevel: Cefr | null
  levels: CourseLevelView[]
  completed: number
  total: number
}

export interface CourseWord {
  word: string
  ipa: string | null
  meaningVi: string | null
  saved: boolean
}

export interface CourseLessonDetail {
  id: string
  checks: LessonCheck[]
  cefr: Cefr
  title: string
  description: string | null
  order: number
  unit: { id: string; title: string; icon: string | null; lessonCount: number }
  levelTitle: string
  canDo: string | null
  grammar: string[]
  vocabulary: CourseWord[]
  activities: { type: string; count: number; scenario?: string; goal?: string }[]
  completed: boolean
  completedAt: string | null
  prevId: string | null
  nextId: string | null
  relatedGrammar: { id: string; title: string; cefr: Cefr }[]
}

export interface UnitTestView {
  unitId: string
  title: string
  cefr: Cefr
  attempt: number
  passScore: number
  questions: { id: string; kind: 'vocabulary' | 'grammar'; prompt: string; passage?: string; options: string[] }[]
}

export interface UnitTestResult {
  unitId: string
  score: number
  correct: number
  total: number
  passed: boolean
  markedLessons: number
  results: { id: string; correct: boolean; answer: number }[]
}

export interface LessonCompleteResult {
  lesson: CourseLessonDetail
  reward: Reward | null
}

export interface SaveWordsResult {
  saved: number
  existing: number
  lesson: CourseLessonDetail
}

const MasteryId = z.object({ id: z.string().min(1).max(200) })
const AssessmentId = z.number().int().positive()
const LessonId = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]*$/)
  .max(120)

export const journeyContract = {
  'journey:dashboard': channel<DashboardData>()(NoInput),
  'journey:today': channel<TodayPlan>()(NoInput),
  'journey:planStatus': channel<PlanStatusResult>()(
    z.object({ id: z.number().int().positive(), status: z.enum(['todo', 'done', 'skipped']) }),
  ),
  'journey:mastery': channel<MasteryOverview>()(NoInput),
  'journey:masteryTopic': channel<MasteryDetail | null>()(MasteryId),
  'journey:retry': channel<RetryQuiz | null>()(MasteryId),
  'journey:retryAnswer': channel<boolean>()(
    MasteryId.extend({
      run: z.string().min(1).max(100),
      item: z.string().min(1).max(50),
      choice: z.number().int().min(0).max(5),
    }),
  ),
  'journey:mistakeDismiss': channel<boolean>()(MasteryId),
  'journey:session': channel<LearningSession>()(NoInput),
  'journey:sessionMinutes': channel<LearningSession>()(z.object({ minutes: z.literal(SESSION_MINUTES) })),
  /** Bỏ qua một chặng; `undo` đưa chặng đã bỏ qua về chưa học để làm lại. */
  'journey:sessionSkip': channel<LearningSession>()(
    z.object({ key: z.string().min(1).max(300), undo: z.boolean().optional() }),
  ),
  'journey:sessionCheck': channel<SessionCheck>()(NoInput),
  'journey:sessionCheckAnswer': channel<SessionCheck>()(
    z.object({ id: z.string().min(1).max(200), choice: z.number().int().min(0).max(5) }),
  ),

  'journey:assessmentStart': channel<AssessmentSession>()(z.object({ resume: z.boolean().optional() }).optional()),
  'journey:assessmentState': channel<AssessmentSession>()(z.object({ id: AssessmentId })),
  'journey:assessmentAnswer': channel<AssessmentSession>()(
    z.object({ id: AssessmentId, itemId: z.string().min(1).max(80), choice: z.number().int().min(0).max(5) }),
  ),
  'journey:assessmentWriting': channel<ProductiveEstimate>()(
    z.object({ id: AssessmentId, text: z.string().trim().min(20).max(3000) }),
  ),
  'journey:assessmentSpeaking': channel<ProductiveEstimate>()(
    z.object({
      id: AssessmentId,
      transcript: z.string().trim().min(1).max(3000),
      durationSec: clampedNumber(1, 600),
    }),
  ),
  'journey:assessmentFinish': channel<AssessmentResult>()(z.object({ id: AssessmentId })),
  'journey:assessmentLatest': channel<AssessmentResult | null>()(NoInput),
  'journey:assessmentHistory': channel<AssessmentSummary[]>()(NoInput),
  'journey:placementSkip': channel<SkillLevel[]>()(NoInput),

  'journey:roadmap': channel<RoadmapView | null>()(NoInput),
  'journey:roadmapGenerate': channel<RoadmapView>()(z.object({ useAi: z.boolean().optional() }).optional()),
  'journey:roadmapWeek': channel<RoadmapView>()(
    z.object({ weekId: z.number().int().positive(), status: z.enum(['upcoming', 'done']) }),
  ),
  'journey:roadmapNotes': channel<RoadmapView>()(z.object({ notes: z.string().max(5000) })),

  'journey:course': channel<CourseOverview>()(NoInput),
  'journey:courseLesson': channel<CourseLessonDetail>()(z.object({ id: LessonId })),
  'journey:courseAnswer': channel<boolean>()(
    z.object({
      id: LessonId,
      run: z.uuid(),
      step: z.enum(['words', 'listen', 'speak', 'quiz', 'build']),
      item: z.union([z.number().int().min(0).max(500), LessonId]),
      correct: z.boolean().nullable(),
    }),
  ),
  'journey:courseComplete': channel<LessonCompleteResult>()(z.object({ id: LessonId, completed: z.boolean() })),
  'journey:courseSaveWords': channel<SaveWordsResult>()(z.object({ id: LessonId })),
  'journey:unitTest': channel<UnitTestView>()(z.object({ unitId: LessonId })),
  'journey:levelTest': channel<UnitTestView>()(z.object({ cefr: CefrSchema })),
  'journey:levelTestSubmit': channel<UnitTestResult>()(
    z.object({
      cefr: CefrSchema,
      attempt: z.number().int().min(0).max(10_000),
      answers: z.array(z.object({ id: z.string().min(1).max(120), choice: z.number().int().min(0).max(5) })).max(40),
    }),
  ),
  'journey:unitTestSubmit': channel<UnitTestResult>()(
    z.object({
      unitId: LessonId,
      attempt: z.number().int().min(0).max(10_000),
      answers: z.array(z.object({ id: z.string().min(1).max(120), choice: z.number().int().min(0).max(5) })).max(30),
    }),
  ),
} satisfies Record<`journey:${string}`, ChannelDef>
