// Thành phần dùng chung của các màn Huấn luyện AI trên điện thoại
import { ArrowRight, Sparkles } from 'lucide-react'
import { useMemo } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { addDays, localDateKey, weekStart } from '@core/dates'
import type { CoachRecommendation, Delta } from '@modules/coach/types'
import { Chip, cx } from '../../../components/ui'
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

// Thanh chuyển giữa các phần của Huấn luyện AI (cuộn ngang nếu chật)
export function CoachTabs() {
  return (
    <nav className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1" aria-label={NAMES.english.coach.vi}>
      {TABS.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          end={t.end}
          replace
          className={({ isActive }) =>
            cx(
              'inline-flex min-h-11 shrink-0 items-center rounded-full border px-3.5 text-sm',
              isActive ? 'border-accent bg-accent/15 font-semibold text-accent' : 'border-line bg-surface text-muted',
            )
          }
        >
          {t.label}
        </NavLink>
      ))}
    </nav>
  )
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
          {r.why && <p className="mt-0.5 text-sm text-muted">{r.why}</p>}
          {r.action && <p className="mt-1 text-sm">{r.action}</p>}
          <button
            type="button"
            onClick={() => navigate(phoneRoute(r.route))}
            className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent"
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
  if (!data.some((d) => d.value > 0)) return <p className="text-sm text-faint">{empty}</p>
  return (
    <ul className="space-y-2.5">
      {data.map((d) => (
        <li key={d.key}>
          <div className="flex items-baseline justify-between gap-2 text-sm">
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

const WD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

// Bản đồ nhiệt số phút học mỗi ngày (cột = tuần, hàng = thứ), vừa màn 375px
export function Heatmap({
  days,
  end,
  weeks = 17,
  goal,
}: {
  days: { date: string; minutes: number }[]
  end: string
  weeks?: number
  goal: number
}) {
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d.minutes])), [days])
  const first = addDays(weekStart(end), -7 * (weeks - 1))
  const level = (m: number) => (m <= 0 ? 0 : m < goal * 0.5 ? 1 : m < goal ? 2 : m < goal * 1.5 ? 3 : 4)
  const shade = ['bg-surface-3', 'bg-accent/25', 'bg-accent/50', 'bg-accent/75', 'bg-accent']
  return (
    <div>
      <div className="flex gap-1">
        <div className="grid shrink-0 grid-rows-7 gap-[3px] pr-0.5 text-caption leading-none text-muted">
          {WD.map((w, i) => (
            <span key={w} className="flex items-center">
              {i % 2 === 0 ? w : ''}
            </span>
          ))}
        </div>
        <div
          className="grid min-w-0 flex-1 gap-[3px]"
          style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }}
          role="img"
          aria-label="Lịch học: số phút mỗi ngày"
        >
          {Array.from({ length: weeks }, (_, w) => (
            <div key={w} className="grid grid-rows-7 gap-[3px]">
              {Array.from({ length: 7 }, (_, d) => {
                const date = addDays(first, w * 7 + d)
                const future = date > end
                const m = byDate.get(date) ?? 0
                return (
                  <span
                    key={date}
                    title={`${date}: ${Math.round(m)} phút`}
                    className={cx('aspect-square rounded-xs', future ? 'bg-transparent' : shade[level(m)])}
                  />
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-end gap-1 text-caption text-muted">
        Ít
        {shade.map((c) => (
          <span key={c} className={cx('size-2.5 rounded-xs', c)} />
        ))}
        Nhiều
      </div>
    </div>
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
