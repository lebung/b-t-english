// Lộ trình học trên điện thoại: hồ sơ, trình độ kỹ năng, mục tiêu, kế hoạch hôm nay (chỉ dữ liệu đã sync)
// File nhẹ: Today (màn tải sẵn) dùng được; nội dung lớn nằm ở journeyContent.ts và các màn journey
import type { Cefr } from '@shared/content'
import { CEFR_LEVELS } from '@shared/content'
import type { LearningGoal, LearningStyle, SelfLevel, Skill, SkillLevel } from '@shared/types'
import { SKILLS } from '@shared/types'
import { averageCefr, SELF_LEVEL_TO_CEFR } from '@core/cefr'
import { lessonDone } from '@core/roadmap'
import { localDateKey } from '@core/dates'
import { xpForActivity } from '@core/game'
import type { ActivityType } from '@shared/types'
import { currentWeekIndex, routeForPlanItem, skillForModule, tipForDate } from '@modules/journey/main/logic'
import { lessonNaturalKey, normalizeSessionMinutes } from '@shared/session'
import { activityRows, jsonCol, newKey, rowOf } from '../progress'
import type { PushRow, SyncCache } from '../sync'

export { currentWeekIndex, tipForDate }

type Data = Record<string, unknown>

const s = (v: unknown, fallback = ''): string => (v == null ? fallback : String(v))
const n = (v: unknown, fallback = 0): number => {
  const x = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(x) ? x : fallback
}
const isCefr = (v: unknown): v is Cefr => typeof v === 'string' && (CEFR_LEVELS as readonly string[]).includes(v)
const cefrOr = (v: unknown, fallback: Cefr): Cefr => (isCefr(v) ? v : fallback)

// Các dòng chưa xóa của một bảng
export function liveRows(cache: SyncCache | null, tbl: string): { key: string; data: Data }[] {
  const out: { key: string; data: Data }[] = []
  for (const [key, r] of Object.entries(cache?.rows[tbl] ?? {})) if (!r.deleted) out.push({ key, data: r.data })
  return out
}

const raw = (cache: SyncCache | null, tbl: string, key: string): Data | null => {
  const r = cache?.rows[tbl]?.[key]
  return r && !r.deleted ? r.data : null
}

// ===== Hồ sơ người học (user_profile, singleton) =====

export interface ProfileView {
  displayName: string
  selfReportedLevel: SelfLevel
  overallCefr: Cefr | null
  targetCefr: Cefr
  targetIelts: number | null
  dailyMinutes: number
  purposes: string[]
  interests: string[]
  learningStyle: LearningStyle
  onboardingCompletedAt: string | null
  createdAt: string
}

const SELF_LEVELS: SelfLevel[] = ['beginner', 'elementary', 'intermediate', 'upper', 'advanced']
const STYLES: LearningStyle[] = ['visual', 'auditory', 'reading', 'kinesthetic', 'mixed']
const strList = (v: unknown): string[] => {
  const x = jsonCol<unknown>(v, [])
  return Array.isArray(x) ? x.filter((i): i is string => typeof i === 'string') : []
}

// Hồ sơ như LearnerService.profile (thiếu dòng thì giá trị mặc định của desktop)
export function profileOf(cache: SyncCache | null): ProfileView {
  const d = raw(cache, 'user_profile', 'singleton') ?? {}
  const level = SELF_LEVELS.includes(d.self_reported_level as SelfLevel)
    ? (d.self_reported_level as SelfLevel)
    : 'beginner'
  const ielts = d.target_ielts == null || d.target_ielts === '' ? null : n(d.target_ielts, NaN)
  return {
    displayName: s(d.display_name),
    selfReportedLevel: level,
    overallCefr: isCefr(d.overall_cefr) ? d.overall_cefr : null,
    targetCefr: cefrOr(d.target_cefr, 'B2'),
    targetIelts: ielts !== null && Number.isFinite(ielts) ? ielts : null,
    dailyMinutes: Math.round(Math.min(240, Math.max(5, n(d.daily_minutes, 20)))),
    purposes: strList(d.purposes),
    interests: strList(d.interests),
    learningStyle: STYLES.includes(d.learning_style as LearningStyle) ? (d.learning_style as LearningStyle) : 'mixed',
    onboardingCompletedAt: d.onboarding_completed_at ? s(d.onboarding_completed_at) : null,
    createdAt: s(d.created_at),
  }
}

export type ProfilePatch = Partial<Omit<ProfileView, 'createdAt' | 'onboardingCompletedAt'>> & {
  onboardingCompleted?: boolean
}

// Dòng user_profile sau khi vá (giữ cột lạ của desktop), như LearnerService.updateProfile
export function profileRow(cache: SyncCache | null, patch: ProfilePatch, now: Date): PushRow {
  const cur = profileOf(cache)
  const at = now.toISOString()
  const base = raw(cache, 'user_profile', 'singleton') ?? {}
  const next = { ...cur, ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) }
  const completedAt =
    patch.onboardingCompleted === true
      ? (cur.onboardingCompletedAt ?? at)
      : patch.onboardingCompleted === false
        ? null
        : cur.onboardingCompletedAt
  return rowOf(
    'user_profile',
    'singleton',
    {
      ...base,
      id: 1,
      display_name: next.displayName.replace(/\s+/g, ' ').trim().slice(0, 60),
      self_reported_level: next.selfReportedLevel,
      overall_cefr: next.overallCefr,
      target_cefr: next.targetCefr,
      target_ielts: next.targetIelts,
      daily_minutes: Math.round(Math.min(240, Math.max(5, next.dailyMinutes))),
      purposes: JSON.stringify(next.purposes.slice(0, 12)),
      interests: JSON.stringify(next.interests.slice(0, 20)),
      learning_style: next.learningStyle,
      onboarding_completed_at: completedAt,
      created_at: cur.createdAt || at,
      updated_at: at,
    },
    now,
  )
}

// ===== Trình độ kỹ năng (skill_levels, khóa = tên kỹ năng) =====

// Trình độ mọi kỹ năng; kỹ năng chưa có dữ liệu lấy theo mức tự đánh giá (như desktop)
export function skillLevelsOf(cache: SyncCache | null): SkillLevel[] {
  const fallback = SELF_LEVEL_TO_CEFR[profileOf(cache).selfReportedLevel]
  return SKILLS.map((skill) => {
    const d = raw(cache, 'skill_levels', skill)
    return d
      ? {
          skill,
          cefr: cefrOr(d.cefr, fallback),
          score: Math.min(100, Math.max(0, n(d.score))),
          source: (['assessment', 'progress', 'self'].includes(s(d.source))
            ? s(d.source)
            : 'self') as SkillLevel['source'],
          estimated: n(d.estimated) === 1 || d.estimated === true,
          updatedAt: s(d.updated_at),
        }
      : { skill, cefr: fallback, score: 0, source: 'self' as const, estimated: true, updatedAt: '' }
  })
}

// CEFR tổng; chưa tính thì suy từ mức tự đánh giá
export function overallCefrOf(cache: SyncCache | null): Cefr {
  const p = profileOf(cache)
  return p.overallCefr ?? SELF_LEVEL_TO_CEFR[p.selfReportedLevel]
}

export type SkillLevelInput = Omit<SkillLevel, 'updatedAt'>

// Ghi trình độ nhiều kỹ năng rồi tính lại CEFR tổng (setSkillLevel + refreshOverall)
export function skillLevelRows(
  cache: SyncCache | null,
  levels: SkillLevelInput[],
  now: Date,
  profilePatch: ProfilePatch = {},
): PushRow[] {
  const at = now.toISOString()
  const rows = levels.map((l) =>
    rowOf(
      'skill_levels',
      l.skill,
      {
        skill: l.skill,
        cefr: l.cefr,
        score: Math.min(100, Math.max(0, l.score)),
        source: l.source,
        estimated: l.estimated ? 1 : 0,
        updated_at: at,
      },
      now,
    ),
  )
  const byKey = new Map(levels.map((l) => [l.skill, l.cefr]))
  const all = skillLevelsOf(cache).map((x) => byKey.get(x.skill) ?? x.cefr)
  rows.push(profileRow(cache, { ...profilePatch, overallCefr: averageCefr(all) }, now))
  return rows
}

// Cộng điểm tiến bộ trong bậc hiện tại; đủ 100 thì lên bậc kế (addSkillProgress)
export function skillProgressRows(cache: SyncCache | null, skill: Skill, delta: number, now: Date): PushRow[] {
  const cur = skillLevelsOf(cache).find((x) => x.skill === skill) as SkillLevel
  let score = cur.score + delta
  let cefr = cur.cefr
  if (score >= 100 && cefr !== 'C2') {
    cefr = CEFR_LEVELS[CEFR_LEVELS.indexOf(cefr) + 1] as Cefr
    score -= 100
  }
  return skillLevelRows(
    cache,
    [{ skill, cefr, score: Math.min(100, Math.max(0, score)), source: 'progress', estimated: true }],
    now,
  )
}

// ===== Mục tiêu học (learning_goals, khóa thiết bị) =====

export interface GoalView extends Omit<LearningGoal, 'id'> {
  key: string
}

const GOAL_KINDS: LearningGoal['kind'][] = ['short', 'long', 'custom']
const GOAL_METRICS: LearningGoal['metric'][] = ['minutes', 'words', 'lessons', 'xp', 'none']
const GOAL_STATUS: LearningGoal['status'][] = ['active', 'done', 'archived']

// Mục tiêu chưa lưu trữ, đang làm trước rồi mới nhất trước (như LearnerService.goals)
export function goalsOf(cache: SyncCache | null): GoalView[] {
  return liveRows(cache, 'learning_goals')
    .map(({ key, data: d }) => ({
      key,
      kind: GOAL_KINDS.includes(d.kind as LearningGoal['kind']) ? (d.kind as LearningGoal['kind']) : 'custom',
      title: s(d.title),
      metric: GOAL_METRICS.includes(d.metric as LearningGoal['metric']) ? (d.metric as LearningGoal['metric']) : 'none',
      targetValue: n(d.target_value),
      currentValue: n(d.current_value),
      targetDate: d.target_date ? s(d.target_date) : null,
      status: GOAL_STATUS.includes(d.status as LearningGoal['status'])
        ? (d.status as LearningGoal['status'])
        : 'active',
      createdAt: s(d.created_at),
    }))
    .filter((g) => g.status !== 'archived' && g.title)
    .sort((a, b) => a.status.localeCompare(b.status) || b.createdAt.localeCompare(a.createdAt))
}

export interface GoalDraft {
  key?: string
  kind: LearningGoal['kind']
  title: string
  metric: LearningGoal['metric']
  targetValue: number
  targetDate: string | null
  status: LearningGoal['status']
}

// Tạo hoặc sửa mục tiêu (không đụng giá trị hiện tại), như saveGoal
export function goalRow(cache: SyncCache | null, g: GoalDraft, now: Date, uuid: () => string = newKey): PushRow {
  const key = g.key ?? uuid()
  const base = (g.key && raw(cache, 'learning_goals', g.key)) || { current_value: 0, created_at: now.toISOString() }
  return rowOf(
    'learning_goals',
    key,
    {
      ...base,
      kind: g.kind,
      title: g.title.replace(/\s+/g, ' ').trim().slice(0, 200),
      metric: g.metric,
      target_value: g.metric === 'none' ? 0 : Math.max(0, g.targetValue),
      target_date: g.targetDate && /^\d{4}-\d{2}-\d{2}/.test(g.targetDate) ? g.targetDate.slice(0, 10) : null,
      status: g.status,
    },
    now,
  )
}

export const goalDeleteRow = (cache: SyncCache | null, key: string, now: Date): PushRow =>
  rowOf('learning_goals', key, raw(cache, 'learning_goals', key) ?? {}, now, true)

// Cộng tiến độ mục tiêu đang làm theo metric; đạt đích thì 'done' (bumpGoals)
export function goalBumpRows(
  cache: SyncCache | null,
  bumps: Partial<Record<LearningGoal['metric'], number>>,
  now: Date,
): PushRow[] {
  const out: PushRow[] = []
  for (const { key, data } of liveRows(cache, 'learning_goals')) {
    const metric = s(data.metric) as LearningGoal['metric']
    const amount = bumps[metric] ?? 0
    if (amount <= 0 || metric === 'none' || data.status !== 'active') continue
    const current = n(data.current_value) + amount
    const target = n(data.target_value)
    out.push(
      rowOf(
        'learning_goals',
        key,
        { ...data, current_value: current, status: target > 0 && current >= target ? 'done' : 'active' },
        now,
      ),
    )
  }
  return out
}

export interface RecordEvent {
  type: ActivityType
  module: string
  skill: Skill | null
  minutes: number
  ref: string
  title: string
  score?: number
}

// Ghi nhận như ProgressService.record: activity_log + xp_events + mục tiêu
export function recordRows(
  cache: SyncCache | null,
  e: RecordEvent,
  now: Date,
  uuid: () => string = newKey,
): { rows: PushRow[]; xp: number } {
  const xp = xpForActivity(e.type, { score: e.score, minutes: e.minutes })
  const rows = activityRows(
    {
      module: e.module,
      action: e.type,
      title: e.title,
      ref: e.ref,
      skill: e.skill,
      minutes: e.minutes,
      xp,
      score: e.score ?? null,
    },
    now,
    uuid,
  )
  // Phút 0 (mục kế hoạch module đã tự ghi): giữ 0 như desktop
  if (e.minutes <= 0) {
    const a = rows[0]
    if (a) a.data = { ...a.data, minutes: 0 }
  }
  rows.push(
    ...goalBumpRows(
      cache,
      {
        minutes: Math.max(0, e.minutes),
        xp,
        lessons: e.type === 'lesson_completed' ? 1 : 0,
        words: e.type === 'word_saved' ? 1 : 0,
      },
      now,
    ),
  )
  return { rows, xp }
}

// ===== Đường dẫn trên điện thoại =====

// Route desktop của mục kế hoạch → màn điện thoại
export function phonePlanRoute(module: string, contentRef: string | null, title = ''): string {
  return phoneRoute(routeForPlanItem(module, contentRef, title))
}

export function phoneRoute(desktop: string): string {
  if (desktop === '/vocabulary/review') return '/review'
  if (desktop.startsWith('/vocabulary')) return '/vocab'
  if (desktop.startsWith('/cinema')) return desktop.replace('/cinema', '/stories')
  if (desktop.startsWith('/writing?prompt=')) return `/writing/write?prompt=${desktop.slice('/writing?prompt='.length)}`
  if (desktop.startsWith('/speaking?prompt=')) return `/speaking/practice/${desktop.slice('/speaking?prompt='.length)}`
  if (desktop === '/') return '/journey'
  return desktop
}

// ===== Kế hoạch hôm nay (lessons, khóa tự nhiên date:module:ref|title) =====

export type PlanStatus = 'todo' | 'done' | 'skipped'

export interface PlanItem {
  key: string
  date: string
  module: string
  title: string
  description: string
  contentRef: string | null
  estimatedMinutes: number
  status: PlanStatus
  completedAt: string | null
  position: number
  route: string
  skill: Skill | null
  autoDone: boolean
}

export interface TodayPlan {
  date: string
  lessons: PlanItem[]
  doneCount: number
  totalMinutes: number
  doneMinutes: number
}

export const lessonKey = lessonNaturalKey
export function minutesOf(cache: SyncCache | null, date: string) {
  const local = cache?.sessionMinutes
  return normalizeSessionMinutes(local?.date === date ? local.minutes : profileOf(cache).dailyMinutes)
}

// Cùng một mili giây vẫn phân biệt được xóa và thêm lại.
export function lessonChange(cache: SyncCache | null, key: string, data: Data, now: Date, deleted = false) {
  const prior = cache?.rows.lessons?.[key]
  const at =
    prior && Date.parse(prior.client_updated_at) >= now.getTime()
      ? new Date(Date.parse(prior.client_updated_at) + 1)
      : now
  return rowOf('lessons', key, data, at, deleted)
}

// Các mục kế hoạch của một ngày theo thứ tự
export function planItems(cache: SyncCache | null, date: string): PlanItem[] {
  return liveRows(cache, 'lessons')
    .filter((r) => r.data.date === date && s(r.data.title))
    .map(({ key, data: d }) => {
      const module = s(d.module)
      const ref = d.content_ref == null || d.content_ref === '' ? null : s(d.content_ref)
      const status = (['todo', 'done', 'skipped'].includes(s(d.status)) ? s(d.status) : 'todo') as PlanStatus
      return {
        key,
        date,
        module,
        title: s(d.title),
        description: s(d.description),
        contentRef: ref,
        estimatedMinutes: Math.max(1, Math.round(n(d.estimated_minutes, 10))),
        status,
        completedAt: d.completed_at ? s(d.completed_at) : null,
        position: n(d.position),
        route: phonePlanRoute(module, ref, s(d.title)),
        skill: skillForModule(module),
        autoDone: d.auto_done === 1 || d.auto_done === true,
      }
    })
    .sort((a, b) => a.position - b.position || a.key.localeCompare(b.key))
}

// Tổng hợp kế hoạch như PlanService.todayPlan
export function summarizePlan(date: string, lessons: PlanItem[]): TodayPlan {
  const done = lessons.filter((l) => l.status === 'done')
  return {
    date,
    lessons,
    doneCount: done.length,
    totalMinutes: lessons.filter((l) => l.status !== 'skipped').reduce((t, l) => t + l.estimatedMinutes, 0),
    doneMinutes: done.reduce((t, l) => t + l.estimatedMinutes, 0),
  }
}

// Mục kế hoạch mà hôm nay đã làm ở module của nó: đánh dấu xong (không XP), như autoComplete
export function autoCompleteRows(cache: SyncCache | null, now: Date, dueCards: number): PushRow[] {
  const date = localDateKey(now)
  const todo = planItems(cache, date).filter((l) => l.status === 'todo')
  if (!todo.length) return []
  const activity = liveRows(cache, 'activity_log')
    .filter((r) => r.data.date === date)
    .map((r) => ({ module: s(r.data.module), action: s(r.data.action), ref: s(r.data.ref) }))
  for (const module of ['writing', 'speaking']) {
    for (const { data } of liveRows(cache, module === 'writing' ? 'writing_submissions' : 'speaking_sessions')) {
      if (data.prompt_id && localDateKey(new Date(s(data.created_at))) === date)
        activity.push({ module, action: 'practice', ref: s(data.prompt_id) })
    }
  }
  const attempts = new Set(liveRows(cache, 'lesson_attempts').map((r) => r.data.module + ':' + r.data.content_ref))
  const out: PushRow[] = []
  for (const l of todo) {
    const done = lessonDone(l.module, l.contentRef, l.title, activity, dueCards, attempts)
    if (done) {
      const d = raw(cache, 'lessons', l.key) ?? {}
      out.push(lessonChange(cache, l.key, { ...d, status: 'done', completed_at: now.toISOString(), auto_done: 1 }, now))
    }
  }
  return out
}

// Đổi trạng thái một mục; xong thì ghi lesson_completed (phút 0 nếu module đã tự ghi), như setStatus
export function planStatusRows(
  cache: SyncCache | null,
  key: string,
  status: PlanStatus,
  now: Date,
  uuid: () => string = newKey,
): { rows: PushRow[]; xp: number } {
  const d = raw(cache, 'lessons', key)
  if (!d) return { rows: [], xp: 0 }
  const at = now.toISOString()
  if (status === 'done' && d.status !== 'done') {
    const date = localDateKey(now)
    const module = s(d.module)
    const ref = d.content_ref == null ? '' : s(d.content_ref)
    if (d.status === 'todo' && d.date === date) {
      const auto = autoCompleteRows(cache, now, Number.POSITIVE_INFINITY).find((r) => r.row_key === key)
      if (auto) return { rows: [auto], xp: 0 }
    }
    const logged = liveRows(cache, 'activity_log').some(
      (r) => r.data.date === date && r.data.module === module && s(r.data.ref) === ref,
    )
    const rec = recordRows(
      cache,
      {
        type: 'lesson_completed',
        module: 'journey',
        skill: skillForModule(module),
        minutes: logged ? 0 : Math.max(1, n(d.estimated_minutes, 10)),
        ref: `plan:${key}`,
        title: s(d.title),
      },
      now,
      uuid,
    )
    return {
      rows: [lessonChange(cache, key, { ...d, status: 'done', completed_at: at }, now), ...rec.rows],
      xp: rec.xp,
    }
  }
  if (status === d.status) return { rows: [], xp: 0 }
  return {
    rows: [lessonChange(cache, key, { ...d, status, completed_at: null, auto_done: 0 }, now)],
    xp: 0,
  }
}

// ===== Tiếp tục học: hoạt động gần nhất còn mở lại được =====

export interface ContinueItem {
  module: string
  title: string
  route: string
  at: string
}

const OPEN_MODULES = new Set(['writing', 'speaking', 'tutor'])
const REF_MODULES = new Set(['reading', 'listening', 'grammar', 'cinema', 'voa', 'story'])

// Mục "tiếp tục học" như PlanService.continueItem (không kiểm tra nội dung còn tồn tại)
export function continueItem(cache: SyncCache | null): ContinueItem | null {
  const acts = liveRows(cache, 'activity_log')
    .map((r) => ({
      module: s(r.data.module),
      action: s(r.data.action),
      ref: s(r.data.ref),
      title: s(r.data.title),
      at: s(r.data.created_at),
    }))
    .filter((a) => !['word_saved', 'review_done', 'assessment_done'].includes(a.action))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 20)
  for (const a of acts) {
    if (a.module === 'reading' && a.ref.startsWith('book:')) continue
    if (a.module === 'journey') {
      if (a.ref.startsWith('plan:') || a.ref.startsWith('assessment:')) continue
      const lessonId = a.ref.startsWith('course:') ? a.ref.slice(7) : null
      return { module: 'journey', title: a.title || 'Khóa học', route: phonePlanRoute('journey', lessonId), at: a.at }
    }
    if (OPEN_MODULES.has(a.module))
      return { module: a.module, title: a.title || a.module, route: `/${a.module}`, at: a.at }
    if (REF_MODULES.has(a.module) && a.ref && /^[a-z0-9][a-z0-9-]*$/.test(a.ref)) {
      const module = a.module === 'story' ? 'cinema' : a.module
      return { module, title: a.title || a.module, route: phonePlanRoute(module, a.ref), at: a.at }
    }
  }
  return null
}

// ===== Bài xếp lớp gần nhất (chỉ cần cho thẻ ở trang chủ) =====

export interface AssessmentSummary {
  key: string
  completedAt: string
  overall: Cefr
}

// Các lần xếp lớp đã xong, mới nhất trước
export function assessmentHistory(cache: SyncCache | null): AssessmentSummary[] {
  return liveRows(cache, 'assessments')
    .filter((r) => r.data.completed_at && isCefr(r.data.overall_cefr))
    .map((r) => ({ key: r.key, completedAt: s(r.data.completed_at), overall: r.data.overall_cefr as Cefr }))
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
}

// ===== Lộ trình đang dùng (đọc gọn cho trang chủ) =====

export interface RoadmapBrief {
  key: string
  headline: string
  currentWeek: number
  totalWeeks: number
  weekTheme: string | null
  weekObjectives: string[]
  weekFocus: Skill[]
  prioritySkills: Skill[]
}

// Lộ trình is_active mới nhất
export function activeRoadmapRow(cache: SyncCache | null): { key: string; data: Data } | null {
  return (
    liveRows(cache, 'roadmaps')
      .filter((r) => n(r.data.is_active, 1) === 1)
      .sort((a, b) => s(b.data.created_at).localeCompare(s(a.data.created_at)))[0] ?? null
  )
}

const skillList = (v: unknown): Skill[] =>
  strList(v).filter((x): x is Skill => (SKILLS as readonly string[]).includes(x))

// Tóm tắt lộ trình cho trang chủ
export function roadmapBrief(cache: SyncCache | null, today: string): RoadmapBrief | null {
  const r = activeRoadmapRow(cache)
  if (!r) return null
  const summary = jsonCol<Data>(r.data.summary, {})
  const current = currentWeekIndex(s(r.data.start_date, today), today)
  const weeks = liveRows(cache, 'roadmap_weeks')
    .filter((w) => w.data.roadmap_key === r.key)
    .sort((a, b) => n(a.data.week_index) - n(b.data.week_index))
  const week = weeks.find((w) => n(w.data.week_index) === current) ?? null
  return {
    key: r.key,
    headline: s(summary.headline),
    currentWeek: current,
    totalWeeks: weeks.length,
    weekTheme: week ? s(week.data.theme) : null,
    weekObjectives: week ? strList(week.data.objectives) : [],
    weekFocus: week ? skillList(week.data.focus_skills) : [],
    prioritySkills: skillList(summary.prioritySkills),
  }
}

// ===== Bài dở cho "Làm tiếp" ở Today (PLAN UX 4.2) =====

// Bài giáo trình đã đánh dấu học xong (ở bất kỳ máy nào)
export function courseCompletedIds(cache: SyncCache | null): Set<string> {
  return new Set(
    liveRows(cache, 'lesson_attempts')
      .filter((r) => r.data.module === 'journey' && r.data.content_ref != null)
      .map((r) => s(r.data.content_ref)),
  )
}

// Bài xếp lớp đã bắt đầu mà chưa nộp (mới nhất), kèm số câu đã trả lời; chưa trả lời câu nào thì coi như chưa dở
export function openAssessmentBrief(cache: SyncCache | null): { key: string; answered: number } | null {
  const open = liveRows(cache, 'assessments')
    .filter((r) => !r.data.completed_at)
    .sort((a, b) => s(b.data.started_at).localeCompare(s(a.data.started_at)))[0]
  if (!open) return null
  const answered = liveRows(cache, 'assessment_answers').filter((r) => r.data.assessment_key === open.key).length
  return answered > 0 ? { key: open.key, answered } : null
}

// ===== Bước tiếp theo cho Today =====

export interface NextStep {
  kind: 'onboarding' | 'assessment' | 'plan' | 'roadmap' | 'done' | 'create-plan'
  title: string
  body: string
  route: string
  item?: PlanItem
}

// Một bước rõ ràng tiếp theo trên lộ trình (Today hiển thị)
export function nextStep(cache: SyncCache | null, now: Date): NextStep {
  const profile = profileOf(cache)
  const today = localDateKey(now)
  const plan = planItems(cache, today)
  const todo = plan.find((l) => l.status === 'todo')
  if (!profile.onboardingCompletedAt && !plan.length && !assessmentHistory(cache).length)
    return {
      kind: 'onboarding',
      title: 'Thiết lập kế hoạch học',
      body: 'Trả lời vài câu (2 phút) để có kế hoạch hằng ngày hợp với bạn.',
      route: '/journey/onboarding',
    }
  if (todo)
    return {
      kind: 'plan',
      title: todo.title,
      body: `Mục tiếp theo trong kế hoạch hôm nay · ${todo.estimatedMinutes} phút`,
      route: todo.route,
      item: todo,
    }
  if (plan.length)
    return {
      kind: 'done',
      title: 'Đã xong kế hoạch hôm nay',
      body: 'Tuyệt vời! Luyện thêm bây giờ là điểm cộng.',
      route: '/journey',
    }
  if (!assessmentHistory(cache).length)
    return {
      kind: 'assessment',
      title: 'Làm bài xếp lớp',
      body: 'Bài kiểm tra thích ứng khoảng 15 phút xếp lớp từng kỹ năng.',
      route: '/journey/assessment',
    }
  return {
    kind: 'create-plan',
    title: 'Mở kế hoạch hôm nay',
    body: 'Chọn bài theo trình độ và kế hoạch 12 tuần của bạn.',
    route: '/journey',
  }
}

// ===== Nhãn tiếng Việt =====

export const SKILL_VI: Record<Skill, string> = {
  vocabulary: 'Từ vựng',
  grammar: 'Ngữ pháp',
  reading: 'Đọc',
  listening: 'Nghe',
  writing: 'Viết',
  speaking: 'Nói',
}

export const MODULE_VI: Record<string, string> = {
  vocabulary: 'Thẻ từ',
  grammar: 'Ngữ pháp',
  reading: 'Đọc',
  listening: 'Nghe',
  writing: 'Viết',
  speaking: 'Nói',
  cinema: 'Truyện',
  voa: 'Khóa video VOA',
  tutor: 'Gia sư AI',
  journey: 'Giáo trình',
  review: 'Ôn tập',
}
