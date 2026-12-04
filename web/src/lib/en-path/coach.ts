// AI Coach trên điện thoại: thống kê thói quen tính từ các dòng đã sync, dòng ghi lên như desktop
// Logic phân tích và lời khuyên offline dùng chung với desktop (coach/main/analytics, advice là file thuần)
import type { Cefr } from '@shared/content'
import type { Skill } from '@shared/types'
import { SKILLS } from '@shared/types'
import { averageCefr, cefrIndex, SELF_LEVEL_TO_CEFR } from '@core/cefr'
import { addDays, hashString, localDateKey, parseDateKey } from '@core/dates'
import {
  computeHabitStats,
  hourLabel,
  periodRange,
  planDates,
  skillForModule,
  withDeltas,
  type HabitInput,
  type PeriodRange,
  type RawActivity,
  type RawSession,
  type RawView,
} from '@modules/coach/main/analytics'
import { offlineAdvice, offlineHabitAnswer, sanitizeRoute, type AdviceContext } from '@modules/coach/main/advice'
import { defaultSchedules, mergeSchedule, nextRuns, SCHEDULE_KINDS } from '@modules/coach/main/scheduler'
import type { TrackPayload } from '@modules/coach/shared/tracker'
import type {
  CoachAdvice,
  CoachPeriod,
  CoachPlanDay,
  HabitStats,
  PlanModule,
  ScheduleKind,
  ScheduleMap,
} from '@modules/coach/types'
import { buildDeck, countDue } from '../review'
import { newKey, rowOf } from '../progress'
import type { PushRow, SyncCache } from '../sync'

export type { CoachAdvice, CoachPeriod, HabitStats, ScheduleKind, ScheduleMap }

type Raw = Record<string, unknown>

// Các dòng chưa xoá của một bảng (dữ liệu thô)
function rows(cache: SyncCache | null, tbl: string): { key: string; data: Raw }[] {
  const out: { key: string; data: Raw }[] = []
  for (const [key, r] of Object.entries(cache?.rows[tbl] ?? {})) if (!r.deleted) out.push({ key, data: r.data })
  return out
}

const s = (v: unknown) => (v == null ? '' : String(v))
const n = (v: unknown, fallback = 0) => {
  const x = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(x) ? x : fallback
}
const DATE = /^\d{4}-\d{2}-\d{2}$/

// Giá trị cột JSON (chuỗi hoặc đã parse)
function json<T>(v: unknown, fallback: T): T {
  if (v == null) return fallback
  if (typeof v !== 'string') return v as T
  try {
    return JSON.parse(v) as T
  } catch {
    return fallback
  }
}

// ---------- Hồ sơ người học ----------

export interface CoachProfile {
  displayName: string
  dailyMinutes: number
  targetIelts: number | null
  overallCefr: Cefr
  skills: { skill: Skill; cefr: Cefr; score: number }[]
}

const CEFRS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const
const isCefr = (v: unknown): v is Cefr => typeof v === 'string' && (CEFRS as readonly string[]).includes(v)

// Hồ sơ, trình độ từng kỹ năng (thiếu thì lấy trình độ tự khai như desktop)
export function coachProfile(cache: SyncCache | null): CoachProfile {
  const p = rows(cache, 'user_profile')[0]?.data ?? {}
  const self = SELF_LEVEL_TO_CEFR[s(p.self_reported_level) as keyof typeof SELF_LEVEL_TO_CEFR] ?? 'A1'
  const byKey = new Map(rows(cache, 'skill_levels').map((r) => [s(r.data.skill) || r.key, r.data]))
  const skills = SKILLS.map((skill) => {
    const r = byKey.get(skill)
    return r && isCefr(r.cefr) ? { skill, cefr: r.cefr, score: n(r.score) } : { skill, cefr: self as Cefr, score: 0 }
  })
  const target = p.target_ielts == null || p.target_ielts === '' ? null : n(p.target_ielts, NaN)
  return {
    displayName: s(p.display_name),
    dailyMinutes: Math.max(5, n(p.daily_minutes, 20)),
    targetIelts: target !== null && Number.isFinite(target) ? target : null,
    overallCefr: isCefr(p.overall_cefr)
      ? p.overall_cefr
      : byKey.size
        ? averageCefr(skills.map((x) => x.cefr))
        : (self as Cefr),
    skills,
  }
}

// ---------- Tín hiệu thói quen ----------

export interface CoachSignals {
  activities: RawActivity[]
  sessions: RawSession[]
  views: RawView[]
  reviews: { reviewedAt: string; rating: number }[]
  plan: { date: string; status: 'todo' | 'done' | 'skipped' }[]
  activeDays: string[]
  backlog: number
  profile: CoachProfile
}

const localDateOf = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : localDateKey(d)
}

// Gom mọi tín hiệu cần cho phân tích từ cache
export function coachSignals(cache: SyncCache | null, now: Date): CoachSignals {
  const activities: RawActivity[] = rows(cache, 'activity_log')
    .map(({ data: r }) => ({
      createdAt: s(r.created_at),
      date: DATE.test(s(r.date)) ? s(r.date) : localDateOf(s(r.created_at)),
      module: s(r.module),
      action: s(r.action),
      skill: (SKILLS as readonly string[]).includes(s(r.skill)) ? (s(r.skill) as Skill) : null,
      minutes: n(r.minutes),
      score: r.score == null || r.score === '' ? null : n(r.score, NaN),
    }))
    .map((a) => (a.score !== null && !Number.isFinite(a.score) ? { ...a, score: null } : a))
    .filter((a) => a.date && a.createdAt)
  const sessions: RawSession[] = rows(cache, 'coach_sessions')
    .map(({ data: r }) => ({
      id: s(r.id),
      startedAt: s(r.started_at),
      lastActiveAt: s(r.last_active_at),
      date: s(r.date),
      activeSeconds: n(r.active_seconds),
    }))
    .filter((x) => DATE.test(x.date))
  const views: RawView[] = rows(cache, 'coach_views')
    .map(({ data: r }) => ({
      module: s(r.module) || 'other',
      date: s(r.date),
      hour: n(r.hour),
      activeSeconds: n(r.active_seconds),
    }))
    .filter((x) => DATE.test(x.date) && x.hour >= 0 && x.hour < 24)
  const reviews = rows(cache, 'review_logs')
    .map(({ data: r }) => ({ reviewedAt: s(r.reviewed_at), rating: n(r.rating, 3) }))
    .filter((r) => r.reviewedAt)
  const plan = rows(cache, 'lessons')
    .map(({ data: r }) => ({
      date: s(r.date),
      status: (['todo', 'done', 'skipped'].includes(s(r.status)) ? s(r.status) : 'todo') as 'todo' | 'done' | 'skipped',
    }))
    .filter((p) => DATE.test(p.date))
  return {
    activities,
    sessions,
    views,
    reviews,
    plan,
    activeDays: [...new Set(activities.map((a) => a.date))].sort(),
    backlog: cache ? countDue(buildDeck(cache, now), now) : 0,
    profile: coachProfile(cache),
  }
}

// Đầu vào phân tích của một khoảng ngày (như HabitService.input của desktop)
export function habitInput(sig: CoachSignals, range: PeriodRange, today: string): HabitInput {
  const inRange = (d: string) => d >= range.from && d <= range.to
  const isoFrom = parseDateKey(range.from).getTime()
  const isoTo = parseDateKey(addDays(range.to, 1)).getTime()
  // Hoạt động ngay sau kỳ vẫn tính là theo nhắc muộn
  const after = sig.activities
    .filter((a) => {
      const t = new Date(a.createdAt).getTime()
      return t >= isoTo && t < isoTo + 2 * 3_600_000
    })
    .map((a) => ({ ...a, date: '9999-12-31', module: '', action: '', skill: null, minutes: 0, score: null }))
  return {
    range,
    today,
    activities: [...sig.activities.filter((a) => inRange(a.date)), ...after],
    sessions: sig.sessions.filter((x) => inRange(x.date)),
    views: sig.views.filter((v) => inRange(v.date)),
    reviews: sig.reviews.filter((r) => {
      const t = new Date(r.reviewedAt).getTime()
      return t >= isoFrom && t < isoTo
    }),
    plan: sig.plan.filter((p) => inRange(p.date)),
    // Nhiệm vụ ngày và nhắc nhở không đồng bộ: điện thoại không tính
    quests: [],
    reminders: [],
    allActiveDays: sig.activeDays.filter((d) => d <= range.to),
    reviewBacklog: sig.backlog,
    skillLevels: sig.profile.skills,
    dailyGoalMinutes: sig.profile.dailyMinutes,
  }
}

// Thống kê một kỳ kèm chênh lệch với kỳ trước
export function habitStats(sig: CoachSignals, period: CoachPeriod, offset: number, today: string): HabitStats {
  const cur = computeHabitStats(habitInput(sig, periodRange(period, today, offset), today))
  const prev = computeHabitStats(habitInput(sig, periodRange(period, today, offset - 1), today))
  return withDeltas(cur, prev)
}

// Hồ sơ thói quen 28 ngày gần nhất
export function habitProfile(sig: CoachSignals, today: string): HabitStats {
  return computeHabitStats(
    habitInput(
      sig,
      {
        period: 'month',
        key: `last28:${today}`,
        from: addDays(today, -27),
        to: today,
        label: { en: 'Last 28 days', vi: '28 ngày qua' },
      },
      today,
    ),
  )
}

// Số phút học và XP mỗi ngày (bản đồ nhiệt), cũ nhất trước
export function heatmapDays(
  cache: SyncCache | null,
  from: string,
  to: string,
): { date: string; minutes: number; xp: number }[] {
  const map = new Map<string, { date: string; minutes: number; xp: number }>()
  for (let d = from; d <= to && map.size < 800; d = addDays(d, 1)) map.set(d, { date: d, minutes: 0, xp: 0 })
  for (const { data: r } of rows(cache, 'activity_log')) {
    const b = map.get(s(r.date))
    if (b) b.minutes += n(r.minutes)
  }
  for (const { data: r } of rows(cache, 'xp_events')) {
    const b = map.get(s(r.date))
    if (b) b.xp += n(r.amount)
  }
  return [...map.values()].map((b) => ({ ...b, minutes: Math.round(b.minutes * 10) / 10 }))
}

// ---------- Lời khuyên và báo cáo ----------

// Ngữ cảnh lời khuyên (như CoachService.adviceContext)
export function adviceContext(sig: CoachSignals, period: CoachPeriod, today: string): AdviceContext {
  return {
    planDates: planDates(period, today),
    overallCefr: sig.profile.overallCefr,
    targetIelts: sig.profile.targetIelts,
    dailyGoalMinutes: sig.profile.dailyMinutes,
    dueCards: sig.backlog,
  }
}

export { offlineAdvice, offlineHabitAnswer }

// Thống kê gọn gửi lên server (giống compactStats của desktop)
export function compactStats(st: HabitStats) {
  return {
    period: st.period,
    label: st.label.en,
    from: st.from,
    to: st.to,
    elapsedDays: st.elapsedDays,
    activeDays: st.activeDays,
    studyMinutes: st.studyMinutes,
    appMinutes: st.appMinutes,
    dailyGoalMinutes: st.dailyGoalMinutes,
    goalRate: st.goalRate,
    studySessions: { count: st.studySessions.count, medianMinutes: st.studySessions.medianMinutes },
    appSessions: { count: st.appSessions.count, medianMinutes: st.appSessions.medianMinutes },
    preferredHours: st.preferredHours.map(hourLabel),
    preferredWeekdays: st.preferredWeekdays.map((d) => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][d] ?? ''),
    skillMix: Object.fromEntries(st.skillMix.map((m) => [m.skill, m.minutes])),
    moduleMix: st.moduleMix
      .slice(0, 8)
      .map((m) => `${m.module}: ${m.studyMinutes} min studied, ${m.appMinutes} min open`),
    weakestSkills: st.weakestSkills,
    weakSkillShare: st.weakSkillShare,
    avgScore: st.avgScore,
    reviews: st.reviews,
    reviewAccuracy: st.reviewAccuracy,
    wordsSaved: st.wordsSaved,
    reviewBacklog: st.reviewBacklog,
    plan: st.plan,
    quests: st.quests,
    streak: st.streak,
    consistency: st.consistency,
    reminders: st.reminders,
    anomalies: st.anomalies.map((a) => a.en),
    deltas: st.deltas
      ? Object.fromEntries(Object.entries(st.deltas).map(([k, d]) => [k, `${d.previous} → ${d.current}`]))
      : null,
  }
}

// Đầu vào việc AI 'coach.advice'
export function adviceRequest(st: HabitStats, ctx: AdviceContext, sig: CoachSignals, offline: CoachAdvice) {
  return {
    stats: compactStats(st),
    planDates: ctx.planDates,
    targetIelts: ctx.targetIelts,
    dailyGoalMinutes: ctx.dailyGoalMinutes,
    overallCefr: ctx.overallCefr,
    skills: sig.profile.skills.map((x) => ({ skill: x.skill, cefr: x.cefr })),
    draft: { headline: offline.headline, concerns: offline.concerns },
  }
}

// Chuẩn hoá lời khuyên AI như desktop: route hợp lệ, kế hoạch đúng ngày; thiếu thì lấy bản offline
export function mergeAdvice(ai: CoachAdvice, ctx: AdviceContext, offline: CoachAdvice): CoachAdvice {
  const seen = new Set<string>()
  const plan = ai.nextPeriodPlan
    .filter((d) => ctx.planDates.includes(d.day) && !seen.has(d.day) && seen.add(d.day))
    .map((d) => ({ ...d, modules: [...new Set(d.modules)] }))
    .sort((a, b) => (a.day < b.day ? -1 : 1))
  return {
    ...ai,
    recommendations: ai.recommendations.map((r) => ({ ...r, route: sanitizeRoute(r.route) })),
    nextPeriodPlan: plan.length ? plan : offline.nextPeriodPlan,
    motivation: ai.motivation || offline.motivation,
    ieltsOutlook: ai.ieltsOutlook || offline.ieltsOutlook,
  }
}

/** Báo cáo đọc từ cache (dòng của desktop hoặc điện thoại). */
export interface CoachReportView {
  key: string
  period: CoachPeriod
  periodKey: string
  label: { en: string; vi: string }
  stats: HabitStats | null
  advice: CoachAdvice
  source: 'ai' | 'offline'
  provider: string | null
  fallbackReason: string | null
  delivered: string[]
  appliedAt: string | null
  createdAt: string
}

const strArr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [])

// Lời khuyên lỏng → đủ trường (dòng hỏng vẫn hiện được)
export function normalizeAdvice(v: unknown): CoachAdvice | null {
  const a = json<Raw | null>(v, null)
  if (!a || typeof a !== 'object') return null
  const objs = (x: unknown) => (Array.isArray(x) ? x.filter((o): o is Raw => !!o && typeof o === 'object') : [])
  return {
    headline: s(a.headline),
    summary: s(a.summary),
    strengths: strArr(a.strengths),
    concerns: strArr(a.concerns),
    recommendations: objs(a.recommendations).map((r) => ({
      title: s(r.title),
      why: s(r.why),
      action: s(r.action),
      route: s(r.route) || '/journey',
      minutes: n(r.minutes),
    })),
    bestStudyTimes: strArr(a.bestStudyTimes),
    nextPeriodPlan: objs(a.nextPeriodPlan)
      .map((d) => ({
        day: s(d.day),
        focus: s(d.focus),
        modules: strArr(d.modules) as PlanModule[],
        activities: strArr(d.activities),
        minutes: n(d.minutes),
      }))
      .filter((d) => DATE.test(d.day)),
    motivation: s(a.motivation),
    ieltsOutlook: s(a.ieltsOutlook),
  }
}

// Mọi báo cáo coach trong cache, mới nhất trước
export function coachReportList(cache: SyncCache | null): CoachReportView[] {
  const out: CoachReportView[] = []
  for (const { key, data: r } of rows(cache, 'coach_reports')) {
    const advice = normalizeAdvice(r.advice)
    if (!advice) continue
    const period = (['day', 'week', 'month'].includes(s(r.period)) ? s(r.period) : 'day') as CoachPeriod
    const label = json<Raw>(r.label, {})
    const stats = json<HabitStats | null>(r.stats, null)
    out.push({
      key,
      period,
      periodKey: s(r.period_key),
      label: { en: s(label.en) || s(r.period_key), vi: s(label.vi) || s(r.period_key) },
      stats: stats && typeof stats === 'object' && typeof stats.studyMinutes === 'number' ? stats : null,
      advice,
      source: r.source === 'ai' ? 'ai' : 'offline',
      provider: r.provider == null ? null : s(r.provider),
      fallbackReason: r.fallback_reason == null ? null : s(r.fallback_reason),
      delivered: strArr(json(r.delivered, [])),
      appliedAt: r.applied_at == null || r.applied_at === '' ? null : s(r.applied_at),
      createdAt: s(r.created_at),
    })
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export const reportKey = (period: CoachPeriod, periodKey: string) => `${period}:${periodKey}`

// Dòng coach_reports (khoá tự nhiên period:period_key) như desktop lưu
export function reportRow(
  stats: HabitStats,
  advice: CoachAdvice,
  meta: { source: 'ai' | 'offline'; provider: string | null; fallbackReason: string | null },
  now: Date,
): PushRow {
  return rowOf(
    'coach_reports',
    reportKey(stats.period, stats.key),
    {
      period: stats.period,
      period_key: stats.key,
      label: JSON.stringify(stats.label),
      stats: JSON.stringify(stats),
      advice: JSON.stringify(advice),
      source: meta.source,
      provider: meta.provider,
      fallback_reason: meta.fallbackReason,
      delivered: '[]',
      applied_at: null,
      created_at: now.toISOString(),
    },
    now,
  )
}

// Dòng coach_qa
export function qaRow(
  q: { question: string; answer: string; source: 'ai' | 'offline'; provider: string | null },
  now: Date,
  key: string = newKey(),
): PushRow {
  return rowOf(
    'coach_qa',
    key,
    {
      question: q.question.slice(0, 500),
      answer: q.answer.slice(0, 4000),
      source: q.source,
      provider: q.provider,
      created_at: now.toISOString(),
    },
    now,
  )
}

export interface QaItem {
  key: string
  question: string
  answer: string
  source: 'ai' | 'offline'
  createdAt: string
}

// Lịch sử hỏi đáp, mới nhất trước
export function qaHistory(cache: SyncCache | null, limit = 30): QaItem[] {
  return rows(cache, 'coach_qa')
    .map(({ key, data: r }) => ({
      key,
      question: s(r.question),
      answer: s(r.answer),
      source: (r.source === 'ai' ? 'ai' : 'offline') as 'ai' | 'offline',
      createdAt: s(r.created_at),
    }))
    .filter((x) => x.question)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit)
}

// ---------- Áp dụng kế hoạch ----------

export interface PlanCandidate {
  id: string
  title: string
  cefr: Cefr
}

// Các bài đã làm để không gợi ý lại (như CoachService.completedRefs)
export function completedRefs(cache: SyncCache | null): Set<string> {
  const out = new Set<string>()
  const add = (v: unknown) => {
    const x = s(v)
    if (x) out.add(x)
  }
  for (const { data } of rows(cache, 'reading_history')) add(data.passage_id)
  for (const { data } of rows(cache, 'listening_history')) add(data.track_id)
  for (const { data } of rows(cache, 'writing_submissions')) add(data.prompt_id)
  for (const { data } of rows(cache, 'speaking_sessions')) add(data.prompt_id)
  for (const { data } of rows(cache, 'story_progress')) if (data.completed_at) add(data.story_id)
  for (const { data } of rows(cache, 'lesson_attempts')) if (data.module === 'grammar') add(data.content_ref)
  for (const { data } of rows(cache, 'lessons')) if (data.status !== 'skipped') add(data.content_ref)
  return out
}

// Chọn nội dung chưa dùng, sát trình độ nhất, cố định theo ngày
export function pickContent(
  module: PlanModule,
  date: string,
  used: Set<string>,
  items: PlanCandidate[],
  level: Cefr,
): { ref: string | null; title: string } {
  if (module === 'vocabulary') return { ref: null, title: 'Review due flashcards' }
  if (module === 'tutor') return { ref: null, title: 'Conversation practice with the AI tutor' }
  const fresh = items.filter((i) => !used.has(i.id))
  const pool = fresh.length ? fresh : items
  const best = [...pool].sort(
    (a, b) =>
      Math.abs(cefrIndex(a.cefr) - cefrIndex(level)) - Math.abs(cefrIndex(b.cefr) - cefrIndex(level)) ||
      hashString(`${date}:${a.id}`) - hashString(`${date}:${b.id}`),
  )[0]
  return best ? { ref: best.id, title: best.title } : { ref: null, title: module }
}

export interface ApplyResult {
  rows: PushRow[]
  created: number
  skipped: number
  dates: string[]
}

// Dòng lessons của kế hoạch trong báo cáo, kèm đánh dấu đã áp dụng (như CoachService.applyPlan)
export function applyPlanRows(
  cache: SyncCache | null,
  report: { key: string; plan: CoachPlanDay[] },
  candidates: (m: PlanModule) => PlanCandidate[],
  now: Date,
): ApplyResult {
  const today = localDateKey(now)
  const days = report.plan.filter((d) => d.day >= today)
  const used = completedRefs(cache)
  const profile = coachProfile(cache)
  const lessons = rows(cache, 'lessons')
  const out: PushRow[] = []
  let created = 0
  let skipped = 0
  const dates: string[] = []
  for (const day of days) {
    const existing = lessons
      .filter((l) => l.data.date === day.day)
      .map((l) => ({ module: s(l.data.module), position: n(l.data.position) }))
    let position = existing.reduce((m, r) => Math.max(m, r.position + 1), 0)
    const modules = [...new Set(day.modules)].slice(0, 3)
    const minutes = Math.max(5, Math.round(day.minutes / Math.max(1, modules.length)))
    for (const m of modules) {
      // Mỗi module một mục mỗi ngày: không trùng lộ trình hay lần áp dụng trước
      if (existing.some((r) => r.module === m)) {
        skipped++
        continue
      }
      const skill: Skill = skillForModule(m) ?? 'listening'
      const level = profile.skills.find((x) => x.skill === skill)?.cefr ?? profile.overallCefr
      const { ref, title } = pickContent(m, day.day, used, candidates(m), level)
      if (ref) used.add(ref)
      out.push(
        rowOf(
          'lessons',
          `${day.day}:${m}:${ref ?? title.slice(0, 200)}`,
          {
            roadmap_id: null,
            roadmap_key: null,
            date: day.day,
            module: m,
            title: title.slice(0, 200),
            description: `AI Coach · ${day.focus} · ${day.activities.join(' · ')}`.slice(0, 500),
            content_ref: ref,
            estimated_minutes: minutes,
            status: 'todo',
            completed_at: null,
            position: position++,
          },
          now,
        ),
      )
      existing.push({ module: m, position })
      created++
    }
    dates.push(day.day)
  }
  const raw = cache?.rows.coach_reports?.[report.key]
  if (raw && !raw.deleted && days.length)
    out.push(rowOf('coach_reports', report.key, { ...raw.data, applied_at: now.toISOString() }, now))
  return { rows: out, created, skipped, dates }
}

// Route desktop (lời khuyên, kế hoạch) → màn tương ứng trên điện thoại
export function phoneRoute(route: string): string {
  const r = sanitizeRoute(route)
  const map: Record<string, string> = {
    '/vocabulary': '/vocab',
    '/vocabulary/review': '/review',
    '/cinema': '/stories',
    '/coach/schedule': '/coach/schedule',
  }
  return map[r] ?? r
}

// ---------- Lịch thông báo (chỉ xem) ----------

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

// Lịch desktop đẩy lên notification_schedules, trộn với mặc định (như server)
export function parsePushedSchedules(data: unknown): ScheduleMap {
  const d = (data && typeof data === 'object' ? data : {}) as Raw
  const stored = (d.schedules && typeof d.schedules === 'object' ? d.schedules : d) as Raw
  const defaults = defaultSchedules(
    typeof d.reminderTime === 'string' && TIME.test(d.reminderTime) ? d.reminderTime : '20:00',
  )
  const out = { ...defaults }
  for (const kind of SCHEDULE_KINDS) out[kind] = mergeSchedule(defaults[kind], stored[kind] as never)
  return out
}

export { defaultSchedules, nextRuns, SCHEDULE_KINDS }

// ---------- Theo dõi thói quen ----------

/** Module (theo tên desktop) của một route điện thoại. */
export function phoneModuleForRoute(route: string): string {
  const seg = (route.split('?')[0] ?? '').split('/').filter(Boolean)[0]?.toLowerCase() ?? ''
  const map: Record<string, string> = {
    '': 'dashboard',
    learn: 'dashboard',
    journey: 'journey',
    onboarding: 'journey',
    assessment: 'journey',
    listening: 'listening',
    voa: 'listening',
    speaking: 'speaking',
    reading: 'reading',
    writing: 'writing',
    ielts: 'writing',
    grammar: 'grammar',
    vocab: 'vocabulary',
    review: 'vocabulary',
    stories: 'cinema',
    tutor: 'tutor',
    adventure: 'game',
    stats: 'game',
    coach: 'coach',
    reports: 'coach',
    settings: 'settings',
  }
  return map[seg] ?? 'other'
}

// Độ lệch đồng hồ cho phép
const SKEW_MS = 5 * 60_000

// Snapshot của bộ theo dõi → dòng coach_sessions/coach_views (id có tiền tố web- để không trùng máy tính)
export function trackRows(payload: TrackPayload, now: Date): PushRow[] {
  const nowMs = now.getTime()
  const out: PushRow[] = []
  for (const x of payload.sessions) {
    const start = new Date(x.startedAt).getTime()
    const last = new Date(x.lastActiveAt).getTime()
    if (!(start <= last) || last > nowMs + SKEW_MS) continue
    const active = Math.min(Math.round(x.activeSeconds), Math.ceil((last - start) / 1000) + 60)
    const idle = Math.min(Math.round(x.idleSeconds), Math.ceil((nowMs - start) / 1000) + 60)
    const sd = new Date(start)
    const id = `web-${x.id}`
    out.push(
      rowOf(
        'coach_sessions',
        `web:${id}`,
        {
          id,
          started_at: sd.toISOString(),
          last_active_at: new Date(last).toISOString(),
          date: localDateKey(sd),
          start_hour: sd.getHours(),
          active_seconds: Math.max(0, active),
          idle_seconds: Math.max(0, idle),
          ended: x.ended ? 1 : 0,
        },
        now,
      ),
    )
  }
  for (const v of payload.views) {
    const start = new Date(v.startedAt).getTime()
    const end = new Date(v.endedAt).getTime()
    if (!(start <= end) || end > nowMs + SKEW_MS) continue
    const active = Math.max(0, Math.min(Math.round(v.activeSeconds), Math.ceil((end - start) / 1000) + 60))
    const sd = new Date(start)
    const id = `web-${v.id}`
    out.push(
      rowOf(
        'coach_views',
        `web:${id}`,
        {
          id,
          session_id: `web-${v.sessionId}`,
          route: v.route.split('?')[0] ?? '/',
          module: phoneModuleForRoute(v.route),
          started_at: sd.toISOString(),
          ended_at: new Date(end).toISOString(),
          date: localDateKey(sd),
          hour: sd.getHours(),
          active_seconds: active,
        },
        now,
      ),
    )
  }
  return out
}
