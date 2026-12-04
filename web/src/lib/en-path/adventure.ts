// Phiêu lưu trên điện thoại: tính lại XP, cấp, vùng bản đồ, nhiệm vụ, thành tích, thống kê từ các dòng đã sync
// Bảng quests/achievements/daily_stats không đồng bộ: suy ra từ activity_log, xp_events như luật desktop (ProgressService)
import { addDays, isoWeekKey, localDateKey, weekStart } from '@core/dates'
import {
  ACHIEVEMENTS,
  computeRegions,
  computeStreak,
  evaluateAchievements,
  generateDailyQuests,
  generateWeeklyQuests,
  levelFromXp,
  levelTitle,
  unlockedAccents,
  type AchievementStats,
  type GeneratedQuest,
} from '@core/game'
import { weakestSkills } from '@core/roadmap'
import { CEFR_LEVELS, type Cefr } from '@shared/content'
import {
  SKILLS,
  type Achievement,
  type GameState,
  type Quest,
  type QuestMetric,
  type Skill,
  type SkillLevel,
} from '@shared/types'
import type { SyncCache } from '../sync'
import { phoneRoute } from './adventure-meta'

// ===== Đọc dòng thô từ cache =====

export interface ActRow {
  key: string
  module: string
  action: string
  title: string
  ref: string
  skill: string | null
  minutes: number
  xp: number
  score: number | null
  date: string
  createdAt: string
}

export interface XpRow {
  amount: number
  source: string
  skill: string | null
  ref: string
  date: string
  createdAt: string
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const numOr = (v: unknown, d = 0) => {
  if (v == null || v === '') return d
  const n = Number(v)
  return Number.isFinite(n) ? n : d
}
const strOf = (v: unknown) => (v == null ? '' : String(v))
const dayOf = (data: Record<string, unknown>): string | null => {
  const d = strOf(data.date)
  if (DATE.test(d)) return d
  const t = Date.parse(strOf(data.created_at))
  return Number.isFinite(t) ? localDateKey(new Date(t)) : null
}

// Các dòng chưa xoá của một bảng
function live(cache: SyncCache | null, tbl: string): [string, Record<string, unknown>][] {
  return Object.entries(cache?.rows[tbl] ?? {})
    .filter(([, r]) => !r.deleted)
    .map(([k, r]) => [k, r.data])
}

// Nhật ký hoạt động (activity_log)
export function activityRows(cache: SyncCache | null): ActRow[] {
  const out: ActRow[] = []
  for (const [key, d] of live(cache, 'activity_log')) {
    const date = dayOf(d)
    if (!date) continue
    out.push({
      key,
      module: strOf(d.module),
      action: strOf(d.action),
      title: strOf(d.title),
      ref: strOf(d.ref),
      skill: d.skill == null || d.skill === '' ? null : String(d.skill),
      minutes: Math.max(0, numOr(d.minutes)),
      xp: numOr(d.xp),
      score: d.score == null || d.score === '' ? null : numOr(d.score),
      date,
      createdAt: strOf(d.created_at) || `${date}T00:00:00.000Z`,
    })
  }
  return out
}

// Sự kiện XP (xp_events)
export function xpRows(cache: SyncCache | null): XpRow[] {
  const out: XpRow[] = []
  for (const [, d] of live(cache, 'xp_events')) {
    const date = dayOf(d)
    if (!date) continue
    out.push({
      amount: numOr(d.amount),
      source: strOf(d.source),
      skill: d.skill == null || d.skill === '' ? null : String(d.skill),
      ref: strOf(d.ref),
      date,
      createdAt: strOf(d.created_at),
    })
  }
  return out
}

const isCefr = (v: unknown): v is Cefr => typeof v === 'string' && (CEFR_LEVELS as readonly string[]).includes(v)
const isSkill = (v: unknown): v is Skill => typeof v === 'string' && (SKILLS as readonly string[]).includes(v)

// Trình độ từng kỹ năng (skill_levels, khoá = tên kỹ năng)
export function skillLevelsOf(cache: SyncCache | null): SkillLevel[] {
  const out: SkillLevel[] = []
  for (const [key, d] of live(cache, 'skill_levels')) {
    const skill = isSkill(d.skill) ? d.skill : isSkill(key) ? key : null
    if (!skill || !isCefr(d.cefr)) continue
    out.push({
      skill,
      cefr: d.cefr,
      score: Math.max(0, Math.min(100, numOr(d.score))),
      source: d.source === 'assessment' || d.source === 'progress' ? d.source : 'self',
      estimated: d.estimated === true || numOr(d.estimated) === 1,
      updatedAt: strOf(d.updated_at),
    })
  }
  return SKILLS.map((s) => out.find((l) => l.skill === s)).filter((l): l is SkillLevel => !!l)
}

// Số phút học mỗi ngày trong hồ sơ
export function dailyMinutesOf(cache: SyncCache | null): number {
  const p = live(cache, 'user_profile')[0]?.[1]
  const n = numOr(p?.daily_minutes, 20)
  return n > 0 ? n : 20
}

const countRows = (cache: SyncCache | null, tbl: string) => live(cache, tbl).length

// ===== Trạng thái trò chơi =====

// XP, cấp, streak, vùng bản đồ như ProgressService.gameState
export function gameState(cache: SyncCache | null, now: Date): GameState {
  const today = localDateKey(now)
  const xp = xpRows(cache)
  const acts = activityRows(cache)
  const total = xp.reduce((s, e) => s + e.amount, 0)
  const lvl = levelFromXp(total)
  const xpBySkill = Object.fromEntries(SKILLS.map((s) => [s, 0])) as Record<Skill, number>
  for (const e of xp) if (e.skill && isSkill(e.skill)) xpBySkill[e.skill] += e.amount
  const days = [...new Set(acts.map((a) => a.date))].sort()
  return {
    totalXp: total,
    level: lvl.level,
    levelTitle: levelTitle(lvl.level),
    xpIntoLevel: lvl.xpIntoLevel,
    xpForNextLevel: lvl.xpForNextLevel,
    streak: computeStreak(days, today),
    totalActiveDays: days.length,
    todayXp: xp.filter((e) => e.date === today).reduce((s, e) => s + e.amount, 0),
    regions: computeRegions(xpBySkill),
    unlockedAccents: unlockedAccents(lvl.level),
  }
}

// Phút đã học hôm nay
export function minutesOn(acts: ActRow[], date: string): number {
  return Math.round(acts.filter((a) => a.date === date).reduce((s, a) => s + a.minutes, 0) * 10) / 10
}

// ===== Nhiệm vụ =====

// Loại hoạt động → chỉ số nhiệm vụ (EVENT_METRICS của desktop)
const EVENT_METRICS: Record<string, QuestMetric> = {
  word_saved: 'words_saved',
  review_done: 'reviews_done',
  listening_done: 'listening_done',
  reading_done: 'reading_done',
  writing_submitted: 'writing_done',
  grammar_done: 'grammar_done',
  cinema_scene: 'cinema_scenes',
  tutor_message: 'tutor_messages',
  lesson_completed: 'lessons_done',
}

// Lượng một hoạt động cộng vào chỉ số (như ProgressService.recordInTx)
export function metricAmount(a: Pick<ActRow, 'action' | 'minutes' | 'xp'>, metric: QuestMetric): number {
  if (metric === 'minutes') return a.minutes
  if (metric === 'xp') return a.xp
  if (metric === 'speaking_seconds') return a.action === 'speaking_done' ? Math.round(a.minutes * 60) : 0
  return EVENT_METRICS[a.action] === metric ? 1 : 0
}

// Tiến độ một nhiệm vụ trong kỳ: cộng dồn theo thứ tự thời gian, ghi lúc đạt mục tiêu
export function questProgress(
  q: GeneratedQuest,
  acts: ActRow[],
  questXp: XpRow[],
): { progress: number; completedAt: string | null } {
  // Desktop đã trao thưởng nhiệm vụ này (xp_events nguồn quest) thì coi như xong
  const granted = questXp.find((e) => e.ref === q.key)
  if (q.metric === 'active_days') {
    const days = [...new Set(acts.map((a) => a.date))].sort()
    const hit = days.length >= q.target ? (days[q.target - 1] as string) : null
    const at = hit ? acts.filter((a) => a.date === hit).sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0] : null
    return {
      progress: days.length,
      completedAt: at?.createdAt ?? (hit ? `${hit}T00:00:00.000Z` : null) ?? granted?.createdAt ?? null,
    }
  }
  let progress = 0
  let completedAt: string | null = null
  for (const a of [...acts].sort((x, y) => x.createdAt.localeCompare(y.createdAt))) {
    const n = metricAmount(a, q.metric)
    if (!n) continue
    progress += n
    if (!completedAt && Math.round(progress) >= q.target) completedAt = a.createdAt
  }
  return { progress: Math.round(progress), completedAt: completedAt ?? granted?.createdAt ?? null }
}

export interface QuestInput {
  now: Date
  dailyMinutes: number
  dueCards: number
  levels: SkillLevel[]
  /** Bộ nhiệm vụ ngày đã chốt từ trước (giữ ổn định trong ngày khi số thẻ đến hạn đổi). */
  pinnedDaily?: GeneratedQuest[] | null
}

// Nhiệm vụ ngày + tuần của kỳ hiện tại, tiến độ tính lại từ nhật ký
export function questsOf(
  acts: ActRow[],
  xp: XpRow[],
  input: QuestInput,
): { daily: Quest[]; weekly: Quest[]; dailyTemplates: GeneratedQuest[] } {
  const today = localDateKey(input.now)
  const weekKey = isoWeekKey(input.now)
  const start = weekStart(today)
  const end = addDays(start, 6)
  const dailyTemplates =
    input.pinnedDaily && input.pinnedDaily.length
      ? input.pinnedDaily
      : generateDailyQuests({
          dateKey: today,
          dailyMinutes: input.dailyMinutes,
          dueCards: input.dueCards,
          weakestSkills: weakestSkills(input.levels, 2),
        })
  const weekly = generateWeeklyQuests({ weekKey, dailyMinutes: input.dailyMinutes })
  const todayActs = acts.filter((a) => a.date === today)
  const weekActs = acts.filter((a) => a.date >= start && a.date <= end)
  const questXp = xp.filter((e) => e.source === 'quest')
  const build = (period: 'daily' | 'weekly', key: string, list: GeneratedQuest[], from: ActRow[], base: number) =>
    list.map((q, i): Quest => {
      const p = questProgress(
        q,
        from,
        questXp.filter((e) => (period === 'daily' ? e.date === today : e.date >= start && e.date <= end)),
      )
      return {
        id: base + i,
        period,
        periodKey: key,
        key: q.key,
        metric: q.metric,
        title: q.title,
        titleVi: q.titleVi,
        target: q.target,
        progress: Math.min(p.progress, q.target),
        xpReward: q.xpReward,
        completedAt: p.completedAt,
        route: phoneRoute(q.route),
      }
    })
  return {
    daily: build('daily', today, dailyTemplates, todayActs, 1),
    weekly: build('weekly', weekKey, weekly, weekActs, 101),
    dailyTemplates,
  }
}

// ===== Thành tích =====

// Số liệu thành tích như ProgressService.achievementStats
export function achievementStats(cache: SyncCache | null, now: Date): AchievementStats {
  const acts = activityRows(cache)
  const xp = xpRows(cache)
  const count = (action: string) => acts.filter((a) => a.action === action).length
  const days = [...new Set(acts.map((a) => a.date))].sort()
  return {
    words: countRows(cache, 'vocabulary'),
    reviews: countRows(cache, 'review_logs'),
    listening: count('listening_done'),
    reading: count('reading_done'),
    writing: count('writing_submitted'),
    speakingSeconds: Math.round(
      acts.filter((a) => a.action === 'speaking_done').reduce((s, a) => s + a.minutes, 0) * 60,
    ),
    cinemaScenes: count('cinema_scene'),
    storiesCompleted: count('story_completed'),
    goodEndings: acts.filter((a) => a.action === 'story_completed' && (a.score ?? 0) >= 1).length,
    longestStreak: computeStreak(days, localDateKey(now)).longest,
    level: levelFromXp(xp.reduce((s, e) => s + e.amount, 0)).level,
    assessments: count('assessment_done'),
    tutorMessages: count('tutor_message'),
    grammar: count('grammar_done'),
    activeDays: days.length,
    perfectQuizzes: acts.filter((a) => (a.score ?? 0) >= 1).length,
    // Bảng quests không đồng bộ: đếm thưởng nhiệm vụ desktop đã ghi vào xp_events
    questsCompleted: xp.filter((e) => e.source === 'quest').length,
  }
}

// Thời điểm (ước lượng) đạt chỉ tiêu: lúc hoạt động thứ target của loại đó
function unlockTime(acts: ActRow[], stat: keyof AchievementStats, target: number): string | null {
  const ACTION: Partial<Record<keyof AchievementStats, (a: ActRow) => boolean>> = {
    listening: (a) => a.action === 'listening_done',
    reading: (a) => a.action === 'reading_done',
    writing: (a) => a.action === 'writing_submitted',
    cinemaScenes: (a) => a.action === 'cinema_scene',
    storiesCompleted: (a) => a.action === 'story_completed',
    goodEndings: (a) => a.action === 'story_completed' && (a.score ?? 0) >= 1,
    assessments: (a) => a.action === 'assessment_done',
    tutorMessages: (a) => a.action === 'tutor_message',
    grammar: (a) => a.action === 'grammar_done',
    perfectQuizzes: (a) => (a.score ?? 0) >= 1,
  }
  const pred = ACTION[stat]
  if (!pred || target < 1) return null
  const hits = acts.filter(pred).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  return hits[target - 1]?.createdAt ?? null
}

/** Thành tích kèm tiến độ; unlockedAt là lúc ước lượng (hoặc chuỗi rỗng → đã mở, không rõ ngày). */
export function achievementsOf(cache: SyncCache | null, now: Date): Achievement[] {
  const stats = achievementStats(cache, now)
  const acts = activityRows(cache)
  const evals = new Map(evaluateAchievements(stats, new Set()).map((e) => [e.key, e]))
  return ACHIEVEMENTS.map((a) => {
    const e = evals.get(a.key)
    const done = (e?.current ?? 0) >= a.target
    return {
      key: a.key,
      title: a.title,
      titleVi: a.titleVi,
      description: a.description,
      descriptionVi: a.descriptionVi,
      icon: a.icon,
      tier: a.tier,
      progress: done ? 1 : (e?.progress ?? 0),
      current: e?.current ?? 0,
      target: a.target,
      unlockedAt: done ? (unlockTime(acts, a.stat, a.target) ?? '') : null,
    }
  })
}

// ===== Thống kê =====

export interface DayStat {
  date: string
  minutes: number
  xp: number
  wordsSaved: number
  reviews: number
  lessons: number
}

export interface PhoneStats {
  today: DayStat
  last7: DayStat[]
  last30: DayStat[]
  totals: {
    xp: number
    minutes: number
    words: number
    reviews: number
    listening: number
    reading: number
    writing: number
    speakingMinutes: number
    cinemaScenes: number
    storiesCompleted: number
    activeDays: number
  }
  skillMinutes: Record<Skill, number>
  skillLevels: SkillLevel[]
  readingWpm: { date: string; wpm: number }[]
  listeningAccuracy: { date: string; accuracy: number }[]
  writingScores: { date: string; score: number }[]
}

// Số liệu theo ngày như daily_stats: phút, từ, lượt ôn, bài học từ activity_log; XP từ xp_events
export function dailyRange(acts: ActRow[], xp: XpRow[], today: string, days: number): DayStat[] {
  const from = addDays(today, -(days - 1))
  const map = new Map<string, DayStat>()
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i)
    map.set(date, { date, minutes: 0, xp: 0, wordsSaved: 0, reviews: 0, lessons: 0 })
  }
  for (const a of acts) {
    const d = map.get(a.date)
    if (!d) continue
    d.minutes += a.minutes
    if (a.action === 'word_saved') d.wordsSaved++
    if (a.action === 'review_done') d.reviews++
    if (a.action === 'lesson_completed') d.lessons++
  }
  for (const e of xp) {
    const d = map.get(e.date)
    if (d) d.xp += e.amount
  }
  return [...map.values()].map((d) => ({ ...d, minutes: Math.round(d.minutes * 10) / 10 }))
}

// Trung bình theo ngày của một chuỗi (30 ngày có dữ liệu gần nhất, cũ trước)
function perDay(rows: { date: string; v: number }[]): { date: string; v: number }[] {
  const m = new Map<string, number[]>()
  for (const r of rows) m.set(r.date, [...(m.get(r.date) ?? []), r.v])
  return [...m.entries()]
    .map(([date, vs]) => ({ date, v: vs.reduce((a, b) => a + b, 0) / vs.length }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-30)
}

// Điểm trung bình (0..10) trong feedback bài viết
export function writingScore(feedback: unknown): number | null {
  let fb: unknown = feedback
  if (typeof fb === 'string') {
    try {
      fb = JSON.parse(fb)
    } catch {
      return null
    }
  }
  const scores = (fb as { scores?: Record<string, unknown> } | null)?.scores
  if (!scores || typeof scores !== 'object') return null
  const vals = Object.values(scores).map(Number).filter(Number.isFinite)
  return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null
}

const createdDay = (d: Record<string, unknown>) => strOf(d.created_at).slice(0, 10)

// Tổng quan thống kê như ProgressService.stats
export function statsOf(cache: SyncCache | null, now: Date): PhoneStats {
  const today = localDateKey(now)
  const acts = activityRows(cache)
  const xp = xpRows(cache)
  const last30 = dailyRange(acts, xp, today, 30)
  const count = (action: string) => acts.filter((a) => a.action === action).length
  const skillMinutes = Object.fromEntries(SKILLS.map((s) => [s, 0])) as Record<Skill, number>
  for (const a of acts) if (a.skill && isSkill(a.skill)) skillMinutes[a.skill] += a.minutes
  for (const s of SKILLS) skillMinutes[s] = Math.round(skillMinutes[s])
  return {
    today: last30[last30.length - 1] as DayStat,
    last7: last30.slice(-7),
    last30,
    totals: {
      xp: xp.reduce((s, e) => s + e.amount, 0),
      minutes: Math.round(acts.reduce((s, a) => s + a.minutes, 0)),
      words: countRows(cache, 'vocabulary'),
      reviews: countRows(cache, 'review_logs'),
      listening: count('listening_done'),
      reading: count('reading_done'),
      writing: count('writing_submitted'),
      speakingMinutes: Math.round(acts.filter((a) => a.action === 'speaking_done').reduce((s, a) => s + a.minutes, 0)),
      cinemaScenes: count('cinema_scene'),
      storiesCompleted: count('story_completed'),
      activeDays: new Set(acts.map((a) => a.date)).size,
    },
    skillMinutes,
    skillLevels: skillLevelsOf(cache),
    readingWpm: perDay(
      live(cache, 'reading_history')
        .map(([, d]) => ({ date: createdDay(d), v: numOr(d.wpm, NaN) }))
        .filter((r) => DATE.test(r.date) && Number.isFinite(r.v)),
    ).map((r) => ({ date: r.date, wpm: Math.round(r.v) })),
    listeningAccuracy: perDay(
      live(cache, 'listening_history')
        .filter(([, d]) => d.accuracy != null && d.accuracy !== '')
        .map(([, d]) => ({ date: createdDay(d), v: numOr(d.accuracy, NaN) }))
        .filter((r) => DATE.test(r.date) && Number.isFinite(r.v)),
    ).map((r) => ({ date: r.date, accuracy: Math.round(r.v * 100) / 100 })),
    writingScores: live(cache, 'writing_submissions')
      .map(([, d]) => ({ date: createdDay(d), at: strOf(d.created_at), score: writingScore(d.feedback) }))
      .filter((r): r is { date: string; at: string; score: number } => DATE.test(r.date) && r.score !== null)
      .sort((a, b) => a.at.localeCompare(b.at))
      .slice(-30)
      .map((r) => ({ date: r.date, score: r.score })),
  }
}

// Phút và XP mỗi ngày cho bản đồ nhiệt
export function calendarOf(
  acts: ActRow[],
  xp: XpRow[],
  from: string,
  to: string,
): { date: string; minutes: number; xp: number }[] {
  const map = new Map<string, { date: string; minutes: number; xp: number }>()
  const get = (date: string) => {
    let d = map.get(date)
    if (!d) map.set(date, (d = { date, minutes: 0, xp: 0 }))
    return d
  }
  for (const a of acts) if (a.date >= from && a.date <= to) get(a.date).minutes += a.minutes
  for (const e of xp) if (e.date >= from && e.date <= to) get(e.date).xp += e.amount
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date))
}

// ===== Mục tiêu =====

export interface GoalView {
  key: string
  kind: 'short' | 'long' | 'custom'
  title: string
  metric: string
  targetValue: number
  currentValue: number
  targetDate: string | null
  status: 'active' | 'done' | 'archived'
}

// Mục tiêu học (learning_goals), đang làm trước, bỏ mục lưu trữ
export function goalsOf(cache: SyncCache | null): GoalView[] {
  return live(cache, 'learning_goals')
    .map(([key, d]): GoalView => ({
      key,
      kind: d.kind === 'long' || d.kind === 'custom' ? d.kind : 'short',
      title: strOf(d.title),
      metric: strOf(d.metric) || 'none',
      targetValue: numOr(d.target_value),
      currentValue: numOr(d.current_value),
      targetDate: d.target_date ? strOf(d.target_date) : null,
      status: d.status === 'done' || d.status === 'archived' ? d.status : 'active',
    }))
    .filter((g) => g.title && g.status !== 'archived')
    .sort((a, b) => (a.status === b.status ? 0 : a.status === 'active' ? -1 : 1))
}

// Mục tiêu đã xong (trạng thái done hoặc đạt chỉ tiêu)
export const goalDone = (g: GoalView) =>
  g.status === 'done' || (g.metric !== 'none' && g.targetValue > 0 && g.currentValue >= g.targetValue)

// Hoạt động gần đây, mới nhất trước
export function recentActivity(acts: ActRow[], limit: number): ActRow[] {
  return [...acts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit)
}
