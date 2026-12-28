import { unitAnswers } from '@shared/evidence'
import type { SessionMinutes } from '@shared/session'
import type { PlannedLesson } from '@core/roadmap'
import { evidenceRows } from '../evidence'
// Logic lộ trình cần nội dung: bài xếp lớp IRT, lộ trình 12 tuần, kế hoạch ngày, khóa học Sprigo
// Nội dung (ngân hàng câu, giáo trình, thư viện) truyền vào từ journeyContent để test được và tách chunk
import type { AssessmentItem, Cefr } from '@shared/content'
import { ASSESSMENT_SKILLS, CEFR_LEVELS } from '@shared/content'
import type { CefrWord, SyllabusLesson, SyllabusPack } from '@shared/packs'
import type { AssessmentItemView, ProviderId, RoadmapSummary, RoadmapWeek, Skill, SkillResult } from '@shared/types'
import { estimateLevel, irtOf, ITEMS_PER_SKILL, nextAssessmentItem, type AnsweredItem } from '@core/assessment'
import { averageCefr, cefrIndex, minCefr, nextCefr, SELF_LEVEL_TO_CEFR } from '@core/cefr'
import { hashString, localDateKey } from '@core/dates'
import { buildDailyPlan, buildOfflineRoadmap, projectProgress, weakestSkills, type LibraryItem } from '@core/roadmap'
import { newCard } from '@core/srs'
import { optionOrder, pickOne, rngFor } from '@core/shuffle'
import { textMetrics, tokenizeWords } from '@core/text'
import {
  deriveWeekStatus,
  estimateFromOtherSkills,
  heuristicSpeakingCefr,
  relatedGrammarTopics,
} from '@modules/journey/main/logic'
import {
  buildUnitTest,
  isBelow,
  LEVEL_TEST_SIZE,
  LEVEL_TEST_VOCAB,
  UNIT_TEST_PASS,
  type UnitTestQuestion,
} from '@modules/journey/main/unitTest'
import { jsonCol, newKey, rowOf } from '../progress'
import type { PushRow, SyncCache } from '../sync'
import type { GrammarTopicLite, WordEntry } from './journeyContent'
import {
  activeRoadmapRow,
  currentWeekIndex,
  goalBumpRows,
  lessonKey,
  lessonChange,
  minutesOf,
  planItems,
  liveRows,
  overallCefrOf,
  profileOf,
  recordRows,
  skillLevelRows,
  skillLevelsOf,
  skillProgressRows,
  type ProfilePatch,
  type SkillLevelInput,
} from './journey'

type Data = Record<string, unknown>
type Uuid = () => string

const s = (v: unknown, fallback = ''): string => (v == null ? fallback : String(v))
const n = (v: unknown, fallback = 0): number => {
  const x = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(x) ? x : fallback
}
const isCefr = (v: unknown): v is Cefr => typeof v === 'string' && (CEFR_LEVELS as readonly string[]).includes(v)
const raw = (cache: SyncCache | null, tbl: string, key: string): Data | null => {
  const r = cache?.rows[tbl]?.[key]
  return r && !r.deleted ? r.data : null
}

/** Lỗi có lời nhắn tiếng Việt cho người dùng. */
export class JourneyError extends Error {}

// =====================================================================
// Bài xếp lớp thích ứng (assessments / assessment_answers)
// =====================================================================

export type ObjectiveSkill = (typeof ASSESSMENT_SKILLS)[number]
const OBJECTIVE: readonly ObjectiveSkill[] = ASSESSMENT_SKILLS
const START_CAP: Cefr = 'B2'

// Đề viết/nói như desktop: mỗi lần làm chọn một theo hạt giống
export const WRITING_TASKS = [
  {
    en: 'Write 3–5 sentences about yourself: where you live, what you do every day and why you want to learn English.',
    vi: 'Viết 3–5 câu giới thiệu bản thân: bạn sống ở đâu, hằng ngày làm gì và vì sao muốn học tiếng Anh.',
  },
  {
    en: 'Write 3–5 sentences about your last weekend: where you went, who you were with and what you enjoyed most.',
    vi: 'Viết 3–5 câu về cuối tuần vừa rồi: bạn đã đi đâu, đi cùng ai và thích điều gì nhất.',
  },
  {
    en: 'Write 3–5 sentences describing a person you admire and explain why.',
    vi: 'Viết 3–5 câu mô tả một người bạn ngưỡng mộ và giải thích vì sao.',
  },
  {
    en: 'Write 3–5 sentences about your job or studies: what you do, what you like and what is difficult.',
    vi: 'Viết 3–5 câu về công việc hoặc việc học của bạn: bạn làm gì, thích gì và điều gì khó.',
  },
  {
    en: 'Write 3–5 sentences about a trip you would like to take and what you hope to do there.',
    vi: 'Viết 3–5 câu về một chuyến đi bạn muốn thực hiện và bạn mong làm gì ở đó.',
  },
  {
    en: 'Write 3–5 sentences giving your opinion: is it better to live in a big city or in the countryside? Why?',
    vi: 'Viết 3–5 câu nêu ý kiến: sống ở thành phố lớn hay ở nông thôn thì tốt hơn? Vì sao?',
  },
] as const
export const SPEAKING_TASKS = [
  {
    en: 'Talk for 30–60 seconds: describe your favourite place in your city and explain why you like it.',
    vi: 'Nói trong 30–60 giây: mô tả nơi bạn thích nhất ở thành phố của bạn và giải thích vì sao.',
  },
  {
    en: 'Talk for 30–60 seconds: describe your daily routine on a typical weekday.',
    vi: 'Nói trong 30–60 giây: mô tả một ngày thường trong tuần của bạn.',
  },
  {
    en: 'Talk for 30–60 seconds: describe a meal you really enjoy and when you usually have it.',
    vi: 'Nói trong 30–60 giây: mô tả một món ăn bạn rất thích và bạn thường ăn khi nào.',
  },
  {
    en: 'Talk for 30–60 seconds: describe a skill you would like to learn and explain why.',
    vi: 'Nói trong 30–60 giây: mô tả một kỹ năng bạn muốn học và giải thích vì sao.',
  },
  {
    en: 'Talk for 30–60 seconds: describe a festival or holiday in your country and what people do.',
    vi: 'Nói trong 30–60 giây: mô tả một lễ hội hoặc ngày lễ ở nước bạn và mọi người làm gì.',
  },
  {
    en: 'Talk for 30–60 seconds: do you prefer studying alone or with other people? Give your reasons.',
    vi: 'Nói trong 30–60 giây: bạn thích học một mình hay học cùng người khác? Nêu lý do.',
  },
] as const
export type Bi = { en: string; vi: string }

export interface AssessmentRec {
  key: string
  /** id cục bộ của desktop (dòng tạo trên điện thoại không có). */
  id: number | null
  startedAt: string
  completedAt: string | null
  startLevel: Cefr
  overall: Cefr | null
  results: SkillResult[] | null
}

export interface AnswerRec {
  key: string
  skill: string
  itemId: string
  cefr: Cefr
  correct: boolean
  response: string | null
  createdAt: string
}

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
  key: string
  startedAt: string
  startLevel: Cefr
  completedAt: string | null
  current: AssessmentItemView | null
  progress: { skill: ObjectiveSkill; answered: number; total: number; done: boolean }[]
  answeredTotal: number
  objectiveTotal: number
  writing: ProductiveEstimate | null
  speaking: ProductiveEstimate | null
  tasks: { writing: Bi; speaking: Bi }
}

export interface AssessmentResultView {
  key: string
  completedAt: string
  overall: Cefr
  skills: SkillResult[]
}

// Dòng assessments → bản ghi
function recOf(key: string, d: Data): AssessmentRec {
  const results = jsonCol<unknown>(d.results, null)
  return {
    key,
    id: d.id == null ? null : n(d.id, 0) || null,
    startedAt: s(d.started_at),
    completedAt: d.completed_at ? s(d.completed_at) : null,
    startLevel: isCefr(d.start_level) ? d.start_level : 'A2',
    overall: isCefr(d.overall_cefr) ? d.overall_cefr : null,
    results: Array.isArray(results) ? (results as SkillResult[]) : null,
  }
}

export function assessmentRec(cache: SyncCache | null, key: string): AssessmentRec | null {
  const d = raw(cache, 'assessments', key)
  return d ? recOf(key, d) : null
}

// Lần làm còn dở mới nhất
export function openAssessment(cache: SyncCache | null): AssessmentRec | null {
  return (
    liveRows(cache, 'assessments')
      .filter((r) => !r.data.completed_at)
      .map((r) => recOf(r.key, r.data))
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0] ?? null
  )
}

// Câu đã trả lời của một lần làm, theo thứ tự thời gian
export function answersOf(cache: SyncCache | null, key: string): AnswerRec[] {
  return (
    liveRows(cache, 'assessment_answers')
      .filter((r) => r.data.assessment_key === key)
      .map((r) => ({
        key: r.key,
        skill: s(r.data.skill),
        itemId: s(r.data.item_id),
        cefr: isCefr(r.data.cefr) ? r.data.cefr : 'A1',
        correct: n(r.data.correct) === 1 || r.data.correct === true,
        response: r.data.response == null ? null : s(r.data.response),
        createdAt: s(r.data.created_at),
      }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.key.localeCompare(b.key))
      // Hai máy cùng trả lời một câu khi ngoại tuyến: giữ lượt đầu, như ràng buộc UNIQUE ở máy tính
      .filter((r, i, all) => all.findIndex((x) => x.itemId === r.itemId) === i)
  )
}

const bankOf = (bank: AssessmentItem[], skill: ObjectiveSkill) => bank.filter((i) => i.skill === skill)

function answered(bank: AssessmentItem[], rows: AnswerRec[], skill: ObjectiveSkill): AnsweredItem[] {
  const byId = new Map(bankOf(bank, skill).map((i) => [i.id, i]))
  return rows
    .filter((r) => r.skill === skill)
    .map((r) => {
      const item = byId.get(r.itemId)
      return { itemId: r.itemId, cefr: r.cefr, correct: r.correct, ...(item ? { irt: irtOf(item) } : {}) }
    })
}

// Hạt giống: desktop dùng id cục bộ, điện thoại dùng khóa đồng bộ (cùng lần làm thì cùng thứ tự)
const seedOf = (rec: AssessmentRec) => `assessment:${rec.id ?? rec.key}:${rec.startedAt}`

export function tasksOf(rec: AssessmentRec): { writing: Bi; speaking: Bi } {
  return {
    writing: pickOne(WRITING_TASKS, rngFor(`${seedOf(rec)}:writing`)) ?? WRITING_TASKS[0],
    speaking: pickOne(SPEAKING_TASKS, rngFor(`${seedOf(rec)}:speaking`)) ?? SPEAKING_TASKS[0],
  }
}

const orderOf = (rec: AssessmentRec, item: AssessmentItem) =>
  optionOrder(item.options, rngFor(`${seedOf(rec)}:options:${item.id}`))

function nextOf(
  bank: AssessmentItem[],
  rec: AssessmentRec,
  rows: AnswerRec[],
): { skill: ObjectiveSkill; item: AssessmentItem; index: number } | null {
  for (const skill of OBJECTIVE) {
    const done = answered(bank, rows, skill)
    const rng = rngFor(`${seedOf(rec)}:${skill}:${done.length}`)
    const item = nextAssessmentItem(bankOf(bank, skill), done, rec.startLevel, undefined, rng)
    if (item) return { skill, item, index: done.length }
  }
  return null
}

function productiveOf(rows: AnswerRec[], skill: 'writing' | 'speaking'): ProductiveEstimate | null {
  const r = [...rows].reverse().find((a) => a.skill === skill)
  if (!r?.response) return null
  const p = jsonCol<Omit<ProductiveEstimate, 'skill' | 'cefr'> | null>(r.response, null)
  return p && typeof p === 'object' ? { ...p, skill, cefr: r.cefr } : null
}

// Phiên làm bài: câu kế tiếp, tiến độ, kết quả viết/nói (như AssessmentService.session)
export function sessionOf(bank: AssessmentItem[], rec: AssessmentRec, rows: AnswerRec[]): AssessmentSession {
  const nxt = rec.completedAt ? null : nextOf(bank, rec, rows)
  const progress = OBJECTIVE.map((skill) => {
    const a = answered(bank, rows, skill)
    const total = Math.min(ITEMS_PER_SKILL, bankOf(bank, skill).length)
    const done = nextAssessmentItem(bankOf(bank, skill), a, rec.startLevel) === null
    return { skill, answered: a.length, total: done ? a.length : total, done }
  })
  const current: AssessmentItemView | null = nxt
    ? {
        id: nxt.item.id,
        skill: nxt.item.skill,
        cefr: nxt.item.cefr,
        prompt: nxt.item.prompt,
        ...(nxt.item.passage ? { passage: nxt.item.passage } : {}),
        options: orderOf(rec, nxt.item).map((i) => nxt.item.options[i] ?? ''),
        index: nxt.index + 1,
        total: Math.min(ITEMS_PER_SKILL, bankOf(bank, nxt.skill).length),
      }
    : null
  return {
    key: rec.key,
    startedAt: rec.startedAt,
    startLevel: rec.startLevel,
    completedAt: rec.completedAt,
    current,
    progress,
    answeredTotal: progress.reduce((t, p) => t + p.answered, 0),
    objectiveTotal: progress.reduce((t, p) => t + p.total, 0),
    writing: productiveOf(rows, 'writing'),
    speaking: productiveOf(rows, 'speaking'),
    tasks: tasksOf(rec),
  }
}

// Lần làm mới, xuất phát từ trình độ tự khai (tối đa B2)
export function startAssessmentRows(
  cache: SyncCache | null,
  now: Date,
  uuid: Uuid = newKey,
): { key: string; rec: AssessmentRec; rows: PushRow[] } {
  const key = uuid()
  const startLevel = minCefr(SELF_LEVEL_TO_CEFR[profileOf(cache).selfReportedLevel], START_CAP)
  const data = {
    started_at: now.toISOString(),
    completed_at: null,
    start_level: startLevel,
    overall_cefr: null,
    results: null,
  }
  return { key, rec: recOf(key, data), rows: [rowOf('assessments', key, data, now)] }
}

// Dòng trả lời một câu; câu cũ (bấm đúp) thì bỏ qua (như AssessmentService.answer)
export function answerRows(
  bank: AssessmentItem[],
  rec: AssessmentRec,
  rows: AnswerRec[],
  itemId: string,
  choice: number,
  now: Date,
  uuid: Uuid = newKey,
): PushRow[] {
  if (rec.completedAt) throw new JourneyError('Bài kiểm tra này đã hoàn thành.')
  const nxt = nextOf(bank, rec, rows)
  if (!nxt) {
    if (rows.some((r) => r.itemId === itemId)) return []
    throw new JourneyError('Phần trắc nghiệm đã xong.')
  }
  if (nxt.item.id !== itemId) {
    if (rows.some((r) => r.itemId === itemId)) return []
    throw new JourneyError('Câu hỏi không khớp với tiến trình bài kiểm tra. Hãy mở lại trang.')
  }
  if (choice < 0 || choice >= nxt.item.options.length) throw new JourneyError('Lựa chọn không hợp lệ.')
  const original = orderOf(rec, nxt.item)[choice] ?? -1
  return [
    rowOf(
      'assessment_answers',
      uuid(),
      {
        assessment_key: rec.key,
        skill: nxt.skill,
        item_id: itemId,
        cefr: nxt.item.cefr,
        correct: original === nxt.item.answerIndex ? 1 : 0,
        response: String(original),
        created_at: now.toISOString(),
      },
      now,
    ),
  ]
}

// Ước lượng viết offline khi AI lỗi (như desktop)
export function heuristicWriting(text: string, fallback = ''): ProductiveEstimate {
  const m = textMetrics(text)
  return {
    skill: 'writing',
    cefr: m.heuristicCefr,
    score: 40,
    method: 'heuristic',
    note: `${fallback}Ước lượng thô dựa trên độ dài câu, độ đa dạng từ vựng và từ nối (${m.words} từ, ${m.sentences} câu).`,
    strengths: m.linkingWords > 0 ? ['Có dùng từ nối / uses linking words'] : [],
    improvements: m.avgSentenceLength < 8 ? ['Viết câu dài hơn, nối ý bằng because, but, so'] : [],
    provider: null,
  }
}

export const wordsPerMinute = (transcript: string, durationSec: number): number | null =>
  durationSec >= 5 ? Math.round((tokenizeWords(transcript).length / durationSec) * 60) : null

// Ước lượng nói offline khi AI lỗi (như desktop)
export function heuristicSpeaking(transcript: string, durationSec: number, fallback = ''): ProductiveEstimate {
  const words = tokenizeWords(transcript).length
  const wpm = wordsPerMinute(transcript, durationSec)
  const m = textMetrics(transcript)
  return {
    skill: 'speaking',
    cefr: heuristicSpeakingCefr(m.heuristicCefr, wpm, words),
    score: 35,
    method: 'heuristic',
    note: `${fallback}Ước lượng thô từ bản ghi (${words} từ${wpm ? `, ${wpm} từ/phút` : ''}); chưa đánh giá phát âm.`,
    strengths: [],
    improvements: [],
    provider: null,
  }
}

// Kết quả AI (journey.*Placement) → ước lượng
export function aiEstimate(
  skill: 'writing' | 'speaking',
  r: { cefr: Cefr; score: number; comment: string; strengths: string[]; improvements: string[] },
): ProductiveEstimate {
  return {
    skill,
    cefr: r.cefr,
    score: Math.round(r.score),
    method: 'ai',
    note: r.comment,
    strengths: r.strengths,
    improvements: r.improvements,
    provider: 'gemini',
  }
}

// Lưu bài viết/nói đã ước lượng; thay dòng cũ cùng item (giữ khóa để không trùng UNIQUE ở desktop)
export function productiveRow(
  rec: AssessmentRec,
  rows: AnswerRec[],
  est: ProductiveEstimate,
  text: string,
  now: Date,
  uuid: Uuid = newKey,
): PushRow {
  if (rec.completedAt) throw new JourneyError('Bài kiểm tra này đã hoàn thành.')
  const { skill, cefr, ...rest } = est
  const itemId = `${skill}-task`
  const existing = rows.find((r) => r.itemId === itemId)
  return rowOf(
    'assessment_answers',
    existing?.key ?? uuid(),
    {
      assessment_key: rec.key,
      skill,
      item_id: itemId,
      cefr,
      correct: 1,
      response: JSON.stringify({ ...rest, taskRef: hashString(tasksOf(rec)[skill].en), text: text.slice(0, 3000) }),
      created_at: now.toISOString(),
    },
    now,
  )
}

// Kết thúc: trình độ từng kỹ năng, ước lượng phần bỏ qua, XP (như AssessmentService.finish)
export function finishAssessmentRows(
  cache: SyncCache | null,
  bank: AssessmentItem[],
  rec: AssessmentRec,
  rows: AnswerRec[],
  now: Date,
  uuid: Uuid = newKey,
): { result: AssessmentResultView; rows: PushRow[] } {
  if (rec.completedAt && rec.overall && rec.results)
    return {
      result: { key: rec.key, completedAt: rec.completedAt, overall: rec.overall, skills: rec.results },
      rows: [],
    }
  if (nextOf(bank, rec, rows)) throw new JourneyError('Bạn chưa hoàn thành phần trắc nghiệm.')
  const skills: SkillResult[] = OBJECTIVE.map((skill) => {
    const est = estimateLevel(answered(bank, rows, skill), rec.startLevel)
    return {
      skill,
      cefr: est.cefr,
      score: est.score,
      correct: est.correct,
      answered: est.answered,
      estimated: false,
      method: 'adaptive-test' as const,
      note: `${est.correct}/${est.answered} correct · θ ${est.theta} ± ${est.se}`,
    }
  })
  const receptive = skills.map((x) => x.cefr)
  for (const skill of ['writing', 'speaking'] as const) {
    const p = productiveOf(rows, skill)
    if (p) skills.push({ skill, cefr: p.cefr, score: p.score, estimated: true, method: p.method, note: p.note })
    else
      skills.push({
        skill,
        cefr: estimateFromOtherSkills(receptive),
        score: 30,
        estimated: true,
        method: 'skipped',
        note: 'Estimated from your other skills (task skipped). / Ước lượng từ các kỹ năng khác vì bạn bỏ qua phần này.',
      })
  }
  const overall = averageCefr(skills.map((x) => x.cefr))
  const at = now.toISOString()
  const out: PushRow[] = [
    rowOf(
      'assessments',
      rec.key,
      {
        ...(raw(cache, 'assessments', rec.key) ?? { started_at: rec.startedAt, start_level: rec.startLevel }),
        completed_at: at,
        overall_cefr: overall,
        results: JSON.stringify(skills),
      },
      now,
    ),
    ...skillLevelRows(
      cache,
      skills.map((x) => ({
        skill: x.skill,
        cefr: x.cefr,
        score: x.score,
        source: 'assessment',
        estimated: x.estimated,
      })),
      now,
    ),
  ]
  const minutes = Math.min(60, Math.max(1, Math.round((Date.parse(at) - Date.parse(rec.startedAt)) / 60000)))
  const correct = skills.reduce((t, x) => t + (x.correct ?? 0), 0)
  const total = skills.reduce((t, x) => t + (x.answered ?? 0), 0)
  out.push(
    ...recordRows(
      cache,
      {
        type: 'assessment_done',
        module: 'journey',
        skill: null,
        minutes,
        score: total ? correct / total : undefined,
        ref: `assessment:${rec.key}`,
        title: `Placement test – ${overall}`,
      },
      now,
      uuid,
    ).rows,
  )
  return { result: { key: rec.key, completedAt: at, overall, skills }, rows: out }
}

// Lần xếp lớp gần nhất có kết quả
export function latestResult(cache: SyncCache | null): AssessmentResultView | null {
  const recs = liveRows(cache, 'assessments')
    .map((r) => recOf(r.key, r.data))
    .filter((r) => r.completedAt && r.overall && r.results)
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))
  const r = recs[0]
  return r
    ? {
        key: r.key,
        completedAt: r.completedAt as string,
        overall: r.overall as Cefr,
        skills: r.results as SkillResult[],
      }
    : null
}

// Bỏ qua xếp lớp: mọi kỹ năng lấy trình độ tự khai (placementSkip)
// profilePatch: hồ sơ vừa sửa ở onboarding (gộp vào cùng một dòng user_profile)
export function skipPlacementRows(cache: SyncCache | null, now: Date, profilePatch: ProfilePatch = {}): PushRow[] {
  const cefr = SELF_LEVEL_TO_CEFR[profilePatch.selfReportedLevel ?? profileOf(cache).selfReportedLevel]
  const all: SkillLevelInput[] = (
    ['vocabulary', 'grammar', 'reading', 'listening', 'writing', 'speaking'] as const
  ).map((skill) => ({ skill, cefr, score: 0, source: 'self', estimated: true }))
  return skillLevelRows(cache, all, now, profilePatch)
}

// =====================================================================
// Lộ trình 12 tuần (roadmaps / roadmap_weeks)
// =====================================================================

export const PROJECTION_NOTE =
  'Estimate based on typical guided learning hours per CEFR level (Cambridge guidance); real progress depends on practice quality and consistency. / Ước tính theo số giờ học có hướng dẫn điển hình cho mỗi cấp CEFR; tiến độ thực tế phụ thuộc vào chất lượng và sự đều đặn.'

export interface RoadmapInput {
  displayName: string
  dailyMinutes: number
  targetCefr: Cefr
  targetIelts: number | null
  learningStyle: string
  interests: string[]
  purposes: string[]
  skills: { skill: Skill; cefr: Cefr; score: number }[]
  grammarTopics: { id: string; title: string; cefr: Cefr }[]
  overallCefr: Cefr
  projection: {
    currentCefr: Cefr
    hoursNeeded: number
    estimatedWeeks: number
    milestones: { cefr: Cefr; week: number }[]
  }
}

// Dữ liệu đầu vào bộ dựng lộ trình (RoadmapService.input)
export function roadmapInput(cache: SyncCache | null, grammarTopics: GrammarTopicLite[]): RoadmapInput {
  const p = profileOf(cache)
  const skills = skillLevelsOf(cache).map((x) => ({ skill: x.skill, cefr: x.cefr, score: x.score }))
  const current = averageCefr(skills.map((x) => x.cefr))
  const avg = skills.length ? skills.reduce((t, x) => t + x.score, 0) / skills.length : 0
  const pr = projectProgress({ current, currentScore: avg, target: p.targetCefr, dailyMinutes: p.dailyMinutes })
  return {
    displayName: p.displayName,
    dailyMinutes: p.dailyMinutes,
    targetCefr: p.targetCefr,
    targetIelts: p.targetIelts,
    learningStyle: p.learningStyle,
    interests: p.interests,
    purposes: p.purposes,
    skills,
    grammarTopics: grammarTopics.map((g) => ({ id: g.id, title: g.title, cefr: g.cefr })),
    overallCefr: overallCefrOf(cache),
    projection: {
      currentCefr: current,
      hoursNeeded: pr.hoursNeeded,
      estimatedWeeks: pr.estimatedWeeks,
      milestones: pr.milestones,
    },
  }
}

// Đầu vào gửi máy chủ ('journey.roadmap'): chỉ trường có cấu trúc
export function roadmapAiInput(input: RoadmapInput) {
  return {
    displayName: input.displayName,
    dailyMinutes: input.dailyMinutes,
    targetCefr: input.targetCefr,
    targetIelts: input.targetIelts,
    learningStyle: input.learningStyle,
    interests: input.interests,
    purposes: input.purposes,
    overallCefr: input.overallCefr,
    skills: input.skills,
    projection: input.projection,
    grammarTopics: input.grammarTopics.slice(0, 24).map((g) => `${g.cefr} ${g.title}`),
  }
}

export interface RoadmapAiOutput {
  summary: Omit<RoadmapSummary, 'projection'> & { projection: RoadmapSummary['projection'] }
  weeks: { weekIndex: number; theme: string; focusSkills: Skill[]; objectives: string[] }[]
}

export interface BuiltRoadmap {
  summary: RoadmapSummary
  weeks: Omit<RoadmapWeek, 'id' | 'status'>[]
  source: 'ai' | 'offline'
}

// Lộ trình cuối: AI nếu có (số liệu dự báo lấy từ bộ dựng xác định), không thì offline
export function buildRoadmap(input: RoadmapInput, ai: RoadmapAiOutput | null): BuiltRoadmap {
  const offline = buildOfflineRoadmap(input)
  if (ai)
    return {
      summary: {
        ...ai.summary,
        projection: { ...offline.summary.projection, note: PROJECTION_NOTE },
        milestones: ai.summary.milestones.length ? ai.summary.milestones : offline.summary.milestones,
      },
      weeks: [...ai.weeks].sort((a, b) => a.weekIndex - b.weekIndex).map((w, i) => ({ ...w, weekIndex: i + 1 })),
      source: 'ai',
    }
  return {
    summary: { ...offline.summary, projection: { ...offline.summary.projection, note: PROJECTION_NOTE } },
    weeks: offline.weeks.map(({ weekIndex, theme, focusSkills, objectives }) => ({
      weekIndex,
      theme,
      focusSkills,
      objectives,
    })),
    source: 'offline',
  }
}

// Dòng lộ trình mới: tắt lộ trình cũ, giữ ghi chú (RoadmapService.generate)
export function roadmapRows(
  cache: SyncCache | null,
  built: BuiltRoadmap,
  now: Date,
  uuid: Uuid = newKey,
): { key: string; rows: PushRow[] } {
  const prev = activeRoadmapRow(cache)
  const out: PushRow[] = []
  for (const r of liveRows(cache, 'roadmaps'))
    if (n(r.data.is_active, 1) === 1) out.push(rowOf('roadmaps', r.key, { ...r.data, is_active: 0 }, now))
  const key = uuid()
  out.push(
    rowOf(
      'roadmaps',
      key,
      {
        created_at: now.toISOString(),
        start_date: localDateKey(now),
        source: built.source,
        provider: built.source === 'ai' ? 'gemini' : null,
        is_active: 1,
        summary: JSON.stringify(built.summary),
        user_notes: prev ? s(prev.data.user_notes) : '',
      },
      now,
    ),
  )
  for (const w of built.weeks)
    out.push(
      rowOf(
        'roadmap_weeks',
        uuid(),
        {
          roadmap_key: key,
          week_index: w.weekIndex,
          theme: w.theme,
          focus_skills: JSON.stringify(w.focusSkills),
          objectives: JSON.stringify(w.objectives),
          status: 'upcoming',
        },
        now,
      ),
    )
  return { key, rows: out }
}

export interface RoadmapWeekView extends Omit<RoadmapWeek, 'id'> {
  key: string
}

export interface RoadmapView {
  key: string
  createdAt: string
  source: 'ai' | 'offline'
  summary: RoadmapSummary
  userNotes: string
  weeks: RoadmapWeekView[]
  startDate: string
  currentWeek: number
}

const strList = (v: unknown): string[] => {
  const x = jsonCol<unknown>(v, [])
  return Array.isArray(x) ? x.filter((i): i is string => typeof i === 'string') : []
}

// Lộ trình đang dùng kèm tuần hiện tại (RoadmapService.view)
export function roadmapView(cache: SyncCache | null, today: string): RoadmapView | null {
  const r = activeRoadmapRow(cache)
  if (!r) return null
  const start = s(r.data.start_date, today)
  const current = currentWeekIndex(start, today)
  const summary = jsonCol<Partial<RoadmapSummary>>(r.data.summary, {})
  const weeks = liveRows(cache, 'roadmap_weeks')
    .filter((w) => w.data.roadmap_key === r.key)
    .map((w) => {
      const idx = n(w.data.week_index)
      const stored = (
        ['upcoming', 'current', 'done'].includes(s(w.data.status)) ? s(w.data.status) : 'upcoming'
      ) as RoadmapWeek['status']
      return {
        key: w.key,
        weekIndex: idx,
        theme: s(w.data.theme),
        focusSkills: strList(w.data.focus_skills) as Skill[],
        objectives: strList(w.data.objectives),
        status: deriveWeekStatus(stored, idx, current),
      }
    })
    .sort((a, b) => a.weekIndex - b.weekIndex)
  const pr = summary.projection
  return {
    key: r.key,
    createdAt: s(r.data.created_at),
    source: r.data.source === 'ai' ? 'ai' : 'offline',
    summary: {
      headline: s(summary.headline),
      shortTermGoals: summary.shortTermGoals ?? [],
      longTermGoals: summary.longTermGoals ?? [],
      prioritySkills: summary.prioritySkills ?? [],
      milestones: summary.milestones ?? [],
      projection: {
        currentCefr: isCefr(pr?.currentCefr) ? pr.currentCefr : 'A1',
        targetCefr: isCefr(pr?.targetCefr) ? pr.targetCefr : 'B2',
        hoursNeeded: n(pr?.hoursNeeded),
        estimatedWeeks: n(pr?.estimatedWeeks),
        note: s(pr?.note),
      },
      dailyRoutine: summary.dailyRoutine ?? [],
      interestThemes: summary.interestThemes ?? [],
    },
    userNotes: s(r.data.user_notes),
    weeks,
    startDate: start,
    currentWeek: current,
  }
}

// Đổi trạng thái một tuần (chỉ 'done' hoặc 'upcoming' được lưu)
export function weekStatusRow(
  cache: SyncCache | null,
  weekKey: string,
  status: 'upcoming' | 'done',
  now: Date,
): PushRow | null {
  const d = raw(cache, 'roadmap_weeks', weekKey)
  return d ? rowOf('roadmap_weeks', weekKey, { ...d, status }, now) : null
}

// Lưu ghi chú lộ trình
export function roadmapNotesRow(cache: SyncCache | null, key: string, notes: string, now: Date): PushRow | null {
  const d = raw(cache, 'roadmaps', key)
  return d ? rowOf('roadmaps', key, { ...d, user_notes: notes.slice(0, 5000) }, now) : null
}

// =====================================================================
// Khóa học Sprigo (lesson_attempts module 'journey' / 'journey-unit-test')
// =====================================================================

export const UNIT_TEST_MODULE = 'journey-unit-test'
export const COURSE_ATTRIBUTION = 'Course outline adapted from Sprigo (MIT)'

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
  recommendedLevel: Cefr
  placedLevel: Cefr | null
  levels: CourseLevelView[]
  completed: number
  total: number
}

const journeyAttempts = (cache: SyncCache | null) =>
  liveRows(cache, 'lesson_attempts').filter((r) => r.data.module === 'journey' && r.data.content_ref != null)

// Bài đã xong: id → lần đầu
export function completedMap(cache: SyncCache | null): Map<string, string> {
  const out = new Map<string, string>()
  for (const r of journeyAttempts(cache)) {
    const ref = s(r.data.content_ref)
    const at = s(r.data.created_at)
    const prev = out.get(ref)
    if (!prev || at < prev) out.set(ref, at)
  }
  return out
}

// Bài đã qua bằng bài thi vượt
export function testedOut(cache: SyncCache | null): Set<string> {
  return new Set(
    journeyAttempts(cache)
      .filter((r) => jsonCol<{ kind?: string }>(r.data.details, {})?.kind === 'test-out')
      .map((r) => s(r.data.content_ref)),
  )
}

// Trình độ của bài xếp lớp gần nhất
export function placedLevel(cache: SyncCache | null): Cefr | null {
  const r = liveRows(cache, 'assessments')
    .filter((x) => x.data.completed_at && isCefr(x.data.overall_cefr))
    .sort((a, b) => s(b.data.completed_at).localeCompare(s(a.data.completed_at)))[0]
  return r ? (r.data.overall_cefr as Cefr) : null
}

function statusOf(
  id: string,
  cefr: Cefr,
  done: Map<string, string>,
  tested: Set<string>,
  placed: Cefr | null,
): CourseLessonStatus {
  if (tested.has(id)) return 'tested-out'
  if (done.has(id)) return 'done'
  if (placed && isBelow(CEFR_LEVELS, cefr, placed)) return 'placed'
  return 'todo'
}

// Tổng quan khóa học theo cấp và unit (CourseService.overview)
export function courseOverview(cache: SyncCache | null, syllabus: SyllabusPack): CourseOverview {
  const done = completedMap(cache)
  const tested = testedOut(cache)
  const placed = placedLevel(cache)
  const levels = syllabus.map((level) => {
    const units = level.units.map((u) => {
      const lessons = u.lessons.map((l) => {
        const status = statusOf(l.id, l.cefr, done, tested, placed)
        return {
          id: l.id,
          order: l.order,
          title: l.title,
          description: l.description,
          completed: status !== 'todo',
          status,
        }
      })
      return {
        id: u.id,
        order: u.order,
        cefr: u.cefr,
        title: u.title,
        description: u.description,
        icon: u.icon,
        lessons,
        completed: lessons.filter((l) => l.completed).length,
        total: lessons.length,
        testable: lessons.some((l) => l.status === 'todo'),
      }
    })
    return {
      cefr: level.cefr,
      title: level.title,
      canDo: level.canDo,
      checkpoint: level.checkpoint?.title ?? null,
      units,
      completed: units.reduce((t, u) => t + u.completed, 0),
      total: units.reduce((t, u) => t + u.total, 0),
      placed: !!placed && isBelow(CEFR_LEVELS, level.cefr, placed),
    }
  })
  return {
    recommendedLevel: overallCefrOf(cache),
    placedLevel: placed,
    levels,
    completed: levels.reduce((t, l) => t + l.completed, 0),
    total: levels.reduce((t, l) => t + l.total, 0),
  }
}

interface Located {
  lesson: SyllabusLesson
  levelIndex: number
  unitIndex: number
  flatIndex: number
}

const flatCache = new WeakMap<SyllabusPack, Located[]>()
function flatOf(syllabus: SyllabusPack): Located[] {
  let flat = flatCache.get(syllabus)
  if (!flat) {
    const out: Located[] = []
    syllabus.forEach((level, levelIndex) =>
      level.units.forEach((unit, unitIndex) =>
        unit.lessons.forEach((lesson) => out.push({ lesson, levelIndex, unitIndex, flatIndex: out.length })),
      ),
    )
    flat = out
    flatCache.set(syllabus, flat)
  }
  return flat
}

export function locate(syllabus: SyllabusPack, id: string): Located {
  const found = flatOf(syllabus).find((f) => f.lesson.id === id)
  if (!found) throw new JourneyError('Không tìm thấy bài học này trong giáo trình.')
  return found
}

export interface CourseWord {
  word: string
  ipa: string | null
  meaningVi: string | null
  saved: boolean
}

export interface CourseLessonDetail {
  id: string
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

const hasWord = (cache: SyncCache | null, word: string) => !!raw(cache, 'vocabulary', wordKeyOf(word))
export const wordKeyOf = (w: string) => w.trim().toLowerCase().replace(/\s+/g, ' ')

// Chi tiết một bài kèm bài trước/sau (CourseService.lesson)
export function lessonDetail(
  cache: SyncCache | null,
  syllabus: SyllabusPack,
  id: string,
  lookup: (w: string) => WordEntry | null,
  grammarTopics: GrammarTopicLite[],
): CourseLessonDetail {
  const loc = locate(syllabus, id)
  const level = syllabus[loc.levelIndex] as SyllabusPack[number]
  const unit = level.units[loc.unitIndex] as SyllabusPack[number]['units'][number]
  const l = loc.lesson
  const flat = flatOf(syllabus)
  const completedAt = completedMap(cache).get(l.id) ?? null
  return {
    id: l.id,
    cefr: l.cefr,
    title: l.title,
    description: l.description,
    order: l.order,
    unit: { id: unit.id, title: unit.title, icon: unit.icon, lessonCount: unit.lessons.length },
    levelTitle: level.title,
    canDo: level.canDo,
    grammar: l.grammar,
    vocabulary: l.vocabulary.map((word) => {
      const hit = lookup(word)
      return { word, ipa: hit?.ipa || null, meaningVi: hit?.meaningVi || null, saved: hasWord(cache, word) }
    }),
    activities: l.activities.map((a) => ({
      type: a.type,
      count: a.count,
      ...(a.scenario ? { scenario: a.scenario } : {}),
      ...(a.goal ? { goal: a.goal } : {}),
    })),
    completed: completedAt !== null,
    completedAt,
    prevId: flat[loc.flatIndex - 1]?.lesson.id ?? null,
    nextId: flat[loc.flatIndex + 1]?.lesson.id ?? null,
    relatedGrammar: relatedGrammarTopics(l, grammarTopics).map((g) => ({ id: g.id, title: g.title, cefr: g.cefr })),
  }
}

// Dòng vocabulary + lịch ôn mới cho một từ (đã có thì bỏ qua)
function vocabRows(
  cache: SyncCache | null,
  word: string,
  e: WordEntry | null,
  meta: { sourceRef: string; cefr: Cefr; topic: string },
  now: Date,
): PushRow[] {
  const w = word.trim().slice(0, 80)
  const key = wordKeyOf(w)
  if (!w || hasWord(cache, w)) return []
  const at = now.toISOString()
  const card = newCard(now)
  return [
    rowOf(
      'vocabulary',
      key,
      {
        word: w,
        word_key: key,
        ipa: e?.ipa ?? '',
        pos: e?.pos ?? '',
        meaning_vi: e?.meaningVi ?? '',
        meaning_en: e?.meaningEn ?? '',
        examples: JSON.stringify(e?.example ? [e.example] : []),
        context: '',
        source_module: 'manual',
        source_ref: meta.sourceRef,
        collocations: '[]',
        idioms: '[]',
        phrasal_verbs: '[]',
        cefr: e?.cefr ?? meta.cefr,
        topic: meta.topic,
        notes: '',
        is_favorite: 0,
        created_at: at,
        updated_at: at,
      },
      now,
    ),
    rowOf(
      'review_schedules',
      key,
      {
        word_key: key,
        state: card.state,
        due_at: card.dueAt,
        stability: card.stability,
        difficulty: card.difficulty,
        reps: card.reps,
        lapses: card.lapses,
        scheduled_days: card.scheduledDays,
        last_review_at: card.lastReviewAt,
        learning_steps: card.learningSteps ?? 0,
      },
      now,
    ),
  ]
}

// Hoàn thành / bỏ hoàn thành bài: lần học, XP, tiến bộ kỹ năng, đưa từ vào kho (CourseService.complete)
export function completeLessonRows(
  cache: SyncCache | null,
  syllabus: SyllabusPack,
  id: string,
  completed: boolean,
  lookup: (w: string) => WordEntry | null,
  now: Date,
  uuid: Uuid = newKey,
): { rows: PushRow[]; xp: number } {
  const loc = locate(syllabus, id)
  const lesson = loc.lesson
  const already = completedMap(cache).has(id)
  if (completed && !already) {
    const minutes = Math.max(
      5,
      Math.min(
        25,
        lesson.activities.reduce((t, a) => t + a.count, 0),
      ),
    )
    const rows: PushRow[] = [
      rowOf(
        'lesson_attempts',
        uuid(),
        {
          module: 'journey',
          content_ref: id,
          title: lesson.title,
          score: null,
          duration_sec: minutes * 60,
          details: JSON.stringify({ kind: 'course', cefr: lesson.cefr }),
          created_at: now.toISOString(),
        },
        now,
      ),
    ]
    const skill: Skill = lesson.grammar.length ? 'grammar' : 'vocabulary'
    const rec = recordRows(
      cache,
      { type: 'lesson_completed', module: 'journey', skill, minutes, ref: `course:${id}`, title: lesson.title },
      now,
      uuid,
    )
    rows.push(...rec.rows, ...skillProgressRows(cache, skill, 0.5, now))
    const unit = syllabus[loc.levelIndex]?.units[loc.unitIndex]
    const seen = new Set<string>()
    for (const word of lesson.vocabulary) {
      const e = lookup(word)
      if (!e?.meaningVi || seen.has(wordKeyOf(word))) continue
      seen.add(wordKeyOf(word))
      rows.push(
        ...vocabRows(
          cache,
          word,
          e,
          { sourceRef: `course:${id}`, cefr: e.cefr ?? lesson.cefr, topic: (unit?.title ?? '').slice(0, 60) },
          now,
        ),
      )
    }
    return { rows, xp: rec.xp }
  }
  if (!completed && already)
    return {
      rows: journeyAttempts(cache)
        .filter((r) => r.data.content_ref === id)
        .map((r) => rowOf('lesson_attempts', r.key, r.data, now, true)),
      xp: 0,
    }
  return { rows: [], xp: 0 }
}

// Lưu từ của bài vào kho từ; từ mới được XP word_saved (CourseService.saveWords)
export function saveLessonWordsRows(
  cache: SyncCache | null,
  syllabus: SyllabusPack,
  id: string,
  lookup: (w: string) => WordEntry | null,
  now: Date,
  uuid: Uuid = newKey,
): { rows: PushRow[]; saved: number; existing: number } {
  const loc = locate(syllabus, id)
  const unit = syllabus[loc.levelIndex]?.units[loc.unitIndex]
  const rows: PushRow[] = []
  let saved = 0
  let existing = 0
  let xp = 0
  const seen = new Set<string>()
  for (const word of loc.lesson.vocabulary) {
    const k = wordKeyOf(word)
    if (hasWord(cache, word) || seen.has(k)) {
      existing++
      continue
    }
    seen.add(k)
    const e = lookup(word)
    const vr = vocabRows(
      cache,
      word,
      e,
      { sourceRef: `course:${id}`, cefr: e?.cefr ?? loc.lesson.cefr, topic: (unit?.title ?? '').slice(0, 60) },
      now,
    )
    if (!vr.length) continue
    const rec = recordRows(
      cache,
      { type: 'word_saved', module: 'manual', skill: 'vocabulary', minutes: 0, ref: k, title: word },
      now,
      uuid,
    )
    // mục tiêu cộng dồn một lần ở cuối (mỗi recordRows chỉ thấy cache cũ)
    rows.push(...vr, ...rec.rows.filter((r) => r.tbl !== 'learning_goals'))
    xp += rec.xp
    saved++
  }
  if (saved) rows.push(...goalBumpRows(cache, { words: saved, xp }, now))
  return { rows, saved, existing }
}

// Số lần thi đã làm của unit/cấp
export function unitAttempts(cache: SyncCache | null, ref: string): number {
  return liveRows(cache, 'lesson_attempts').filter(
    (r) => r.data.module === UNIT_TEST_MODULE && r.data.content_ref === ref,
  ).length
}

export interface UnitTestView {
  unitId: string
  title: string
  cefr: Cefr
  attempt: number
  passScore: number
  questions: UnitTestQuestion[]
}

export interface TestContent {
  cefr: { words: CefrWord[]; lookup(word: string): CefrWord | null }
  grammar: AssessmentItem[]
}

function unitOrThrow(syllabus: SyllabusPack, unitId: string) {
  for (const level of syllabus) {
    const unit = level.units.find((u) => u.id === unitId)
    if (unit) return { unit, level }
  }
  throw new JourneyError('Không tìm thấy unit này trong khóa học.')
}

const levelWords = (c: TestContent, cefr: Cefr) => c.cefr.words.filter((w) => w.cefr === cefr && w.vi.length)
const levelGrammar = (c: TestContent, cefr: Cefr) => c.grammar.filter((i) => i.skill === 'grammar' && i.cefr === cefr)

// Bài thi vượt unit của lần thử hiện tại (CourseService.unitTest)
export function unitTestOf(
  cache: SyncCache | null,
  syllabus: SyllabusPack,
  unitId: string,
  c: TestContent,
): UnitTestView {
  const { unit } = unitOrThrow(syllabus, unitId)
  const attempt = unitAttempts(cache, unitId)
  const qs = buildUnitTest(unit, attempt, (w) => c.cefr.lookup(w), levelWords(c, unit.cefr), levelGrammar(c, unit.cefr))
  if (qs.length < 5) throw new JourneyError('Unit này chưa đủ câu hỏi để kiểm tra vượt bài.')
  return { unitId, title: unit.title, cefr: unit.cefr, attempt, passScore: UNIT_TEST_PASS, questions: qs }
}

// Bài kiểm tra cuối cấp: cả cấp coi như một unit (CourseService.levelTest)
export function levelTestOf(cache: SyncCache | null, syllabus: SyllabusPack, cefr: Cefr, c: TestContent): UnitTestView {
  const level = syllabus.find((l) => l.cefr === cefr)
  if (!level) throw new JourneyError('Không tìm thấy cấp độ này trong khóa học.')
  const ref = `checkpoint-${cefr.toLowerCase()}`
  const attempt = unitAttempts(cache, ref)
  const pseudo = { ...level.units[0]!, id: ref, cefr, lessons: level.units.flatMap((u) => u.lessons) }
  const qs = buildUnitTest(pseudo, attempt, (w) => c.cefr.lookup(w), levelWords(c, cefr), levelGrammar(c, cefr), {
    total: LEVEL_TEST_SIZE,
    vocab: LEVEL_TEST_VOCAB,
  })
  if (qs.length < 10) throw new JourneyError('Cấp này chưa đủ câu hỏi cho bài kiểm tra cuối cấp.')
  return {
    unitId: ref,
    title: level.checkpoint?.title ?? `${cefr} checkpoint`,
    cefr,
    attempt,
    passScore: UNIT_TEST_PASS,
    questions: qs,
  }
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

// Chấm bài thi unit/cấp; đạt thì các bài thành đã biết, cuối cấp thì từ vựng/ngữ pháp lên cấp
export function submitTestRows(
  cache: SyncCache | null,
  syllabus: SyllabusPack,
  test: UnitTestView,
  answers: Record<string, number>,
  now: Date,
  uuid: Uuid = newKey,
): { result: UnitTestResult; rows: PushRow[] } {
  if (test.attempt !== unitAttempts(cache, test.unitId))
    throw new JourneyError('Bài kiểm tra này đã cũ. Hãy mở lại để làm bài mới.')
  const isLevel = test.unitId.startsWith('checkpoint-')
  const results = test.questions.map((q) => ({ id: q.id, correct: answers[q.id] === q.answer, answer: q.answer }))
  const correct = results.filter((r) => r.correct).length
  const score = test.questions.length ? correct / test.questions.length : 0
  const passed = score >= UNIT_TEST_PASS
  const at = now.toISOString()
  const rows: PushRow[] = [
    rowOf(
      'lesson_attempts',
      uuid(),
      {
        module: UNIT_TEST_MODULE,
        content_ref: test.unitId,
        title: test.title,
        score,
        duration_sec: 0,
        details: JSON.stringify({ passed, correct, total: test.questions.length }),
        created_at: at,
      },
      now,
    ),
  ]
  rows.push(...evidenceRows(cache, unitAnswers(test.unitId, results), now, rows[0]!.row_key))
  let marked = 0
  if (passed) {
    const done = completedMap(cache)
    const lessons = isLevel
      ? (syllabus.find((l) => l.cefr === test.cefr)?.units.flatMap((u) => u.lessons) ?? [])
      : unitOrThrow(syllabus, test.unitId).unit.lessons
    for (const l of lessons) {
      if (done.has(l.id)) continue
      rows.push(
        rowOf(
          'lesson_attempts',
          uuid(),
          {
            module: 'journey',
            content_ref: l.id,
            title: l.title,
            score,
            duration_sec: 0,
            details: JSON.stringify({ kind: 'test-out', unitId: test.unitId, cefr: l.cefr }),
            created_at: at,
          },
          now,
        ),
      )
      marked++
    }
    if (isLevel) {
      const up = nextCefr(test.cefr) ?? test.cefr
      const levels = skillLevelsOf(cache)
      const bump: SkillLevelInput[] = (['vocabulary', 'grammar'] as const)
        .filter((skill) => {
          const cur = levels.find((x) => x.skill === skill)
          return !cur || isBelow(CEFR_LEVELS, cur.cefr, up)
        })
        .map((skill) => ({ skill, cefr: up, score: 10, source: 'assessment', estimated: false }))
      if (bump.length) rows.push(...skillLevelRows(cache, bump, now))
    }
  }
  return {
    result: {
      unitId: test.unitId,
      score,
      correct,
      total: test.questions.length,
      passed,
      markedLessons: marked,
      results,
    },
    rows,
  }
}

// Các bài tiếp theo cần học, bỏ bài đã biết (CourseService.nextLessons)
export function nextLessons(
  cache: SyncCache | null,
  syllabus: SyllabusPack,
  count = 1,
): { id: string; title: string; cefr: Cefr; minutes: number }[] {
  const ov = courseOverview(cache, syllabus)
  const all = ov.levels.flatMap((l) => l.units.flatMap((u) => u.lessons.map((x) => ({ ...x, cefr: l.cefr }))))
  const todo = all.filter((x) => x.status === 'todo')
  const atLevel = todo.filter((x) => !isBelow(CEFR_LEVELS, x.cefr, ov.recommendedLevel))
  return (atLevel.length ? atLevel : todo).slice(0, count).map((x) => {
    const lesson = locate(syllabus, x.id).lesson
    const minutes = Math.max(
      8,
      Math.min(
        15,
        lesson.activities.reduce((t, a) => t + a.count, 0),
      ),
    )
    return { id: x.id, title: x.title, cefr: x.cefr, minutes }
  })
}

// =====================================================================
// Tạo kế hoạch hôm nay (PlanService.create)
// =====================================================================

// Nội dung đã xong để kế hoạch đưa cái mới (PlanService.completedRefs)
export function planCompletedRefs(cache: SyncCache | null): Set<string> {
  const out = new Set<string>()
  const add = (v: unknown) => {
    if (v != null && v !== '') out.add(String(v))
  }
  for (const { data } of liveRows(cache, 'reading_history')) add(data.passage_id)
  for (const { data } of liveRows(cache, 'listening_history')) add(data.track_id)
  for (const { data } of liveRows(cache, 'writing_submissions')) add(data.prompt_id)
  for (const { data } of liveRows(cache, 'speaking_sessions')) add(data.prompt_id)
  for (const { data } of liveRows(cache, 'story_progress')) if (data.completed_at) add(data.story_id)
  for (const { data } of liveRows(cache, 'lesson_attempts')) if (data.module === 'grammar') add(data.content_ref)
  return out
}

// Kỹ năng ưu tiên: trọng tâm tuần của lộ trình + kỹ năng yếu nhất
export function focusSkills(cache: SyncCache | null, today: string): { skills: Skill[]; roadmapKey: string | null } {
  const levels = skillLevelsOf(cache)
  const weakest = weakestSkills(levels, 3)
  const rm = roadmapView(cache, today)
  if (rm) {
    const week = rm.weeks.find((w) => w.weekIndex === rm.currentWeek) ?? rm.weeks[rm.weeks.length - 1]
    const focus = week?.focusSkills.length ? week.focusSkills : rm.summary.prioritySkills
    return { skills: [...new Set([...focus, ...weakest])].slice(0, 4), roadmapKey: rm.key }
  }
  return { skills: weakest, roadmapKey: null }
}

export interface PlanContent {
  library: LibraryItem[]
  syllabus: SyllabusPack | null
  voa: { id: string; title: string; cefr?: string }[]
}

// Dòng kế hoạch hôm nay: ôn thẻ, trục khóa học (+ VOA cho A1–A2), rồi luyện tập; đã có thì không tạo
export function createPlanRows(
  cache: SyncCache | null,
  content: PlanContent,
  dueCards: number,
  now: Date,
  selected?: SessionMinutes,
): PushRow[] {
  const date = localDateKey(now)
  const existing = planItems(cache, date)
  if (existing.length && !selected) return []
  const minutes = selected ?? minutesOf(cache, date)
  const level = overallCefrOf(cache)
  const levels: Partial<Record<Skill, Cefr>> = {}
  for (const x of skillLevelsOf(cache)) levels[x.skill] = x.cefr
  const { skills, roadmapKey } = focusSkills(cache, date)
  const course = content.syllabus ? nextLessons(cache, content.syllabus, 1)[0] : undefined
  let voa
  if (minutes === 40 && cefrIndex(level) <= cefrIndex('A2')) {
    const done = new Set(
      liveRows(cache, 'lesson_attempts')
        .filter((r) => r.data.module === 'voa')
        .map((r) => s(r.data.content_ref)),
    )
    voa = content.voa.find((x) => (!x.cefr || x.cefr === level) && !done.has(x.id))
  }
  const plan = buildDailyPlan({
    course,
    voa,
    dateKey: date,
    dailyMinutes: minutes,
    fixed: existing.filter((r) => r.status !== 'todo') as PlannedLesson[],
    checkStarted: liveRows(cache, 'evidence_events').some((r) => r.key.startsWith('session-check:' + date + ':')),
    focusSkills: skills,
    levels,
    library: content.library,
    completedRefs: planCompletedRefs(cache),
    dueCards,
  })
  const seen = new Set<string>()
  const out: PushRow[] = []
  plan.forEach((p, i) => {
    const key = lessonKey(date, p.module, p.contentRef, p.title)
    if (seen.has(key)) return
    seen.add(key)
    const old = existing.find((r) => r.key === key)
    if (old && (old.status !== 'todo' || (old.position === i && old.estimatedMinutes === p.estimatedMinutes))) return
    out.push(
      lessonChange(
        cache,
        key,
        {
          roadmap_id: null,
          roadmap_key: roadmapKey,
          date,
          module: p.module,
          title: p.title,
          description: p.description,
          content_ref: p.contentRef,
          estimated_minutes: Math.max(1, Math.round(p.estimatedMinutes)),
          status: 'todo',
          completed_at: null,
          position: i,
        },
        now,
      ),
    )
  })
  for (const r of existing)
    if (r.status === 'todo' && !seen.has(r.key)) out.push(lessonChange(cache, r.key, {}, now, true))
  return out
}
