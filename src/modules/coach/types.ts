// Kiểu đầu ra của module coach dùng chung main/renderer
import type { ProviderId, Skill } from '@shared/types'

export type CoachPeriod = 'day' | 'week' | 'month'

export type ScheduleKind = 'morningBrief' | 'eveningReminder' | 'dailyReport' | 'weeklyReport' | 'monthlyReport'

// Kênh nhận của một lịch
export interface ScheduleChannels {
  app: boolean
  telegram: boolean
}

// Cấu hình một lịch thông báo
export interface ScheduleConfig {
  enabled: boolean
  time: string
  channels: ScheduleChannels
  // Chỉ báo cáo tuần: 0 = Chủ nhật … 6 = Thứ bảy
  weekday?: number
  // Chỉ báo cáo tháng: ngày 1–28
  dayOfMonth?: number
}

export type ScheduleMap = Record<ScheduleKind, ScheduleConfig>

// Chuỗi song ngữ
export interface Bilingual {
  en: string
  vi: string
}

// Chênh lệch so với kỳ trước
export interface Delta {
  current: number
  previous: number
  change: number
  // Phần trăm thay đổi, null khi giá trị trước là 0
  pct: number | null
}

export type DeltaKey =
  | 'studyMinutes'
  | 'appMinutes'
  | 'activeDays'
  | 'studySessions'
  | 'avgScore'
  | 'consistency'
  | 'wordsSaved'
  | 'reviews'
  | 'planRate'

export type AnomalyCode =
  | 'long_gap'
  | 'cramming'
  | 'skipping_weak_skill'
  | 'late_night'
  | 'low_plan_completion'
  | 'review_backlog'
  | 'app_without_study'
  | 'no_activity'

// Một bất thường phát hiện được
export interface HabitAnomaly {
  code: AnomalyCode
  severity: 'info' | 'warning'
  en: string
  vi: string
}

// Một buổi học đã gom
export interface StudySession {
  start: string
  end: string
  minutes: number
  activities: number
}

// Số liệu thói quen của một ngày
export interface DailyHabit {
  date: string
  studyMinutes: number
  appMinutes: number
  activities: number
}

// Thống kê thói quen của một kỳ
export interface HabitStats {
  period: CoachPeriod
  key: string
  label: Bilingual
  from: string
  to: string
  elapsedDays: number
  activeDays: number
  studyMinutes: number
  appMinutes: number
  avgMinutesPerActiveDay: number
  dailyGoalMinutes: number
  // Phút học / (mục tiêu × số ngày đã qua)
  goalRate: number
  appSessions: { count: number; medianMinutes: number; totalMinutes: number }
  studySessions: { count: number; medianMinutes: number; longestMinutes: number; list: StudySession[] }
  firstStudyAt: string | null
  lastStudyAt: string | null
  hourHistogram: number[]
  appHourHistogram: number[]
  weekdayMinutes: number[]
  preferredHours: number[]
  // Thứ Hai = 0 … Chủ nhật = 6
  preferredWeekdays: number[]
  moduleMix: { module: string; studyMinutes: number; appMinutes: number; activities: number }[]
  skillMix: { skill: Skill; minutes: number; share: number }[]
  weakestSkills: Skill[]
  weakSkillShare: number
  avgScore: number | null
  scoreTrend: { date: string; score: number }[]
  reviews: number
  reviewAccuracy: number | null
  wordsSaved: number
  reviewBacklog: number
  plan: { done: number; total: number; skipped: number; rate: number | null }
  quests: { completed: number; total: number }
  streak: { current: number; longest: number }
  // 0..100: tỷ lệ ngày hoạt động cộng độ đều giờ bắt đầu
  consistency: number
  daily: DailyHabit[]
  reminders: { sent: number; followed: number; rate: number | null }
  anomalies: HabitAnomaly[]
  deltas: Record<DeltaKey, Delta> | null
}

export type PlanModule =
  'listening' | 'speaking' | 'reading' | 'writing' | 'grammar' | 'vocabulary' | 'cinema' | 'tutor'

// Một khuyến nghị
export interface CoachRecommendation {
  title: string
  why: string
  action: string
  route: string
  minutes: number
}

// Kế hoạch của một ngày
export interface CoachPlanDay {
  day: string
  focus: string
  modules: PlanModule[]
  activities: string[]
  minutes: number
}

// Lời khuyên (AI hoặc offline)
export interface CoachAdvice {
  headline: string
  summary: string
  strengths: string[]
  concerns: string[]
  recommendations: CoachRecommendation[]
  bestStudyTimes: string[]
  nextPeriodPlan: CoachPlanDay[]
  motivation: string
  ieltsOutlook: string
}

export type DeliveryChannel = 'app' | 'telegram'

// Báo cáo dạng tóm tắt
export interface CoachReportSummary {
  id: number
  period: CoachPeriod
  periodKey: string
  label: Bilingual
  headline: string
  source: 'ai' | 'offline'
  provider: ProviderId | null
  createdAt: string
  delivered: DeliveryChannel[]
  appliedAt: string | null
}

// Báo cáo đầy đủ
export interface CoachReport extends CoachReportSummary {
  stats: HabitStats
  advice: CoachAdvice
  // Lý do dùng lời khuyên offline dù đã yêu cầu AI
  fallbackReason: string | null
}

// Dữ liệu trang tổng quan
export interface CoachOverview {
  stats: HabitStats
  latestReport: CoachReportSummary | null
  heatmap: { date: string; minutes: number; xp: number }[]
  aiAvailable: boolean
  today: string
}

// Trạng thái lịch thông báo
export interface ScheduleState {
  schedules: ScheduleMap
  lastSent: Partial<Record<ScheduleKind, string>>
  nextRuns: { kind: ScheduleKind; at: string }[]
  telegramConnected: boolean
  notificationsEnabled: boolean
}

// Kết quả một câu hỏi đáp
export interface AskResult {
  id: number
  question: string
  answer: string
  source: 'ai' | 'offline'
  provider: ProviderId | null
  createdAt: string
}

// Kết quả áp dụng kế hoạch
export interface ApplyPlanResult {
  created: number
  skipped: number
  dates: string[]
}

// Kết quả gửi thử
export interface SendTestResult {
  ok: boolean
  message: string
}

// Kết quả ghi tracking
export interface TrackResult {
  sessions: number
  views: number
}
