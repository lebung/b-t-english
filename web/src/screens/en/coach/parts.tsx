// Thành phần dùng chung của các màn Huấn luyện AI trên điện thoại
import { ArrowRight, Sparkles } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { localDateKey } from '@core/dates'
import type { CoachRecommendation, Delta } from '@modules/coach/types'
import { Chip, cx, SubTabLinks } from '../../../components/ui'
import { askAi, aiErrorText } from '../../../lib/ai'
import {
  adviceContext,
  adviceRequest,
  coachSignals,
  habitStats,
  mergeAdvice,
  normalizeAdvice,
  offlineAdvice,
  phoneRoute,
  reportKey,
  reportRow,
  type CoachAdvice,
  type CoachPeriod,
} from '../../../lib/en-path/coach'
import { client, useApp } from '../../../store'
import { NAMES } from '@shared/names'

export const PERIODS: { value: CoachPeriod; label: string }[] = [
  { value: 'day', label: 'Ngày' },
  { value: 'week', label: 'Tuần' },
  { value: 'month', label: 'Tháng' },
]
export const PERIOD_VI: Record<CoachPeriod, string> = { day: 'Ngày', week: 'Tuần', month: 'Tháng' }

const TABS = [
  { to: '/coach', label: NAMES.english.coachHabits.vi, end: true },
  { to: '/coach/reports', label: NAMES.english.coachReports.vi, end: false },
  { to: '/coach/ask', label: 'Hỏi AI', end: false },
  { to: '/coach/schedule', label: NAMES.english.coachSchedule.vi, end: false },
]

// Trang con của Huấn luyện AI: tab gạch chân (SubTabLinks), khác hẳn chip lọc (PLAN UX 4.3, p-en-b-13)
export function CoachTabs() {
  return <SubTabLinks label={NAMES.english.coach.vi} items={TABS} testId="coach-tabs" />
}

// Chênh lệch so với kỳ trước
export function DeltaText({ delta, unit = '' }: { delta: Delta | undefined; unit?: string }) {
  if (!delta) return null
  const up = delta.change > 0
  const down = delta.change < 0
  return (
    <span className={cx(up && 'text-success', down && 'text-danger')}>
      {up ? '+' : ''}
      {Math.round(delta.change * 10) / 10}
      {unit}
      {delta.pct !== null && delta.change !== 0 && ` (${up ? '+' : ''}${delta.pct}%)`} so với kỳ trước
    </span>
  )
}

// Nhãn nguồn lời khuyên
export function SourceChip({ source }: { source: 'ai' | 'offline' }) {
  return source === 'ai' ? (
    <Chip tone="accent">
      <Sparkles className="size-3" /> AI phân tích
    </Chip>
  ) : (
    <Chip>Theo quy tắc</Chip>
  )
}

// Danh sách khuyến nghị, mỗi mục có nút đi tới màn học tương ứng
export function RecommendationList({ items }: { items: CoachRecommendation[] }) {
  const navigate = useNavigate()
  return (
    <ul className="space-y-2">
      {items.map((r, i) => (
        <li key={`${r.title}-${i}`} className="rounded-card border border-line bg-surface-2 p-3">
          <div className="font-semibold">{r.title}</div>
          {r.why && <p className="mt-0.5 text-body text-muted">{r.why}</p>}
          {r.action && <p className="mt-1 text-body">{r.action}</p>}
          <button
            type="button"
            onClick={() => navigate(phoneRoute(r.route))}
            className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-body font-semibold text-accent"
          >
            Bắt đầu{r.minutes > 0 ? ` · ${r.minutes} phút` : ''} <ArrowRight className="size-4" />
          </button>
        </li>
      ))}
    </ul>
  )
}

// Thanh ngang đơn giản (phút theo mục, theo kỹ năng)
export function HBars({
  data,
  empty = 'Chưa có dữ liệu',
}: {
  data: { key: string; label: string; value: number; sub?: string; mark?: boolean }[]
  empty?: string
}) {
  const max = Math.max(1, ...data.map((d) => d.value))
  if (!data.some((d) => d.value > 0)) return <p className="text-body text-faint">{empty}</p>
  return (
    <ul className="space-y-2.5">
      {data.map((d) => (
        <li key={d.key}>
          <div className="flex items-baseline justify-between gap-2 text-body">
            <span className={cx('truncate', d.mark && 'font-semibold')}>{d.label}</span>
            <span className="shrink-0 font-mono text-caption text-muted">{Math.round(d.value)} phút</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-3">
            <div
              className={cx('h-full rounded-full', d.mark ? 'bg-warning' : 'bg-accent')}
              style={{ width: `${Math.round((d.value / max) * 100)}%` }}
            />
          </div>
          {d.sub && <div className="mt-0.5 text-caption text-faint">{d.sub}</div>}
        </li>
      ))}
    </ul>
  )
}

const AdviceOut = z.unknown().transform((v, ctx) => {
  const a = normalizeAdvice(v)
  if (!a || !a.headline || !a.recommendations.length) {
    ctx.addIssue({ code: 'custom', message: 'bad advice' })
    return z.NEVER
  }
  return a as CoachAdvice
})

// Tạo báo cáo một kỳ (AI, lỗi thì theo quy tắc) và lưu vào coach_reports như desktop
export async function createReport(
  period: CoachPeriod,
  offset: number,
): Promise<{ key: string; warning: string | null }> {
  const { cache, online, commit } = useApp.getState()
  const now = new Date()
  const today = localDateKey(now)
  const sig = coachSignals(cache, now)
  const stats = habitStats(sig, period, offset, today)
  const ctx = adviceContext(sig, period, today)
  const offline = offlineAdvice(stats, ctx)
  let advice = offline
  let source: 'ai' | 'offline' = 'offline'
  let provider: string | null = null
  let fallbackReason: string | null = null
  if (!online) fallbackReason = 'Không có mạng – đang dùng lời khuyên theo quy tắc (offline).'
  else {
    try {
      const ai = await askAi(client, 'coach.advice', adviceRequest(stats, ctx, sig, offline), AdviceOut)
      advice = mergeAdvice(ai, ctx, offline)
      source = 'ai'
      provider = 'gemini'
    } catch (e) {
      fallbackReason = aiErrorText(e)
    }
  }
  commit([reportRow(stats, advice, { source, provider, fallbackReason }, now)])
  return { key: reportKey(period, stats.key), warning: fallbackReason }
}

export const reportPath = (key: string) => `/coach/reports/${encodeURIComponent(key)}`
