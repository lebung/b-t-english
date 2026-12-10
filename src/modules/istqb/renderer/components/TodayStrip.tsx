// Dải “Hôm nay” trên máy tính: ngày thi, mục tiêu câu mỗi ngày, số câu đã làm hôm nay, ngôn ngữ đề.
// Lưu trên máy (bản máy tính một người dùng); bản điện thoại lưu theo tài khoản.
import { CalendarDays, Languages, Target } from 'lucide-react'
import { useState } from 'react'
import { cx } from '@/components/ui'
import { useApi } from '@/lib/api'
import type { AttemptSummary } from '../../shared/analysis'
import { daysLeft, localDay } from '../../shared/days'
import { QUESTION_LANGS } from '../../shared/lang'
import { useQuestionLang } from '../lang'

const DATE_KEY = 'lq.istqb.examDate'
const GOAL_KEY = 'lq.istqb.dailyGoal'
const GOALS = [5, 10, 20, 40]

const read = (k: string) => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
const write = (k: string, v: string | null) => {
  try {
    if (v) localStorage.setItem(k, v)
    else localStorage.removeItem(k)
  } catch {
    // Không lưu được thì chỉ dùng trong phiên này
  }
}

export function TodayStrip() {
  const [lang, setLang] = useQuestionLang()
  const [date, setDate] = useState(() => read(DATE_KEY) ?? '')
  const [goal, setGoal] = useState(() => {
    const n = Number(read(GOAL_KEY))
    return GOALS.includes(n) ? n : 10
  })
  const { data } = useApi('istqb:history', {}, [])
  const now = new Date()
  const today = localDay(now)
  const done = (data ?? [])
    .filter((a: AttemptSummary) => a.submittedAt && localDay(new Date(a.submittedAt)) === today)
    .reduce((s: number, a: AttemptSummary) => s + a.correct + a.wrong, 0)
  const left = daysLeft(date || null, now)
  const pct = Math.min(100, Math.round((done / goal) * 100))

  return (
    <section
      className="grid gap-4 rounded-card border border-line bg-surface p-4 shadow-card sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto]"
      data-testid="istqb-today"
    >
      <div>
        <div className="flex items-center gap-2 text-caption font-semibold uppercase tracking-wide text-faint">
          <Target className="size-4" /> Hôm nay
        </div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="font-display text-2xl font-semibold tabular-nums">{done}</span>
          <span className="text-body text-muted">/ {goal} câu</span>
          {done >= goal && <span className="text-body font-semibold text-success">· Đạt mục tiêu!</span>}
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2">
          <div
            className={cx('h-full rounded-full', done >= goal ? 'bg-success' : 'bg-accent')}
            style={{ width: `${pct}%` }}
          />
        </div>
        <label className="mt-2 flex items-center gap-2 whitespace-nowrap text-caption text-muted">
          Mục tiêu
          <select
            value={goal}
            onChange={(e) => {
              setGoal(Number(e.target.value))
              write(GOAL_KEY, e.target.value)
            }}
            className="rounded-control border border-line bg-surface px-1.5 py-0.5 text-caption text-text"
          >
            {GOALS.map((g) => (
              <option key={g} value={g}>
                {g} câu/ngày
              </option>
            ))}
          </select>
        </label>
      </div>
      <div>
        <div className="flex items-center gap-2 text-caption font-semibold uppercase tracking-wide text-faint">
          <CalendarDays className="size-4" /> Ngày thi
        </div>
        <div
          className={cx(
            'mt-1 text-lg font-semibold',
            left !== null && left >= 0 && left <= 7 ? 'text-warning' : 'text-text',
          )}
        >
          {left === null
            ? 'Chưa đặt'
            : left > 1
              ? `Còn ${left} ngày`
              : left === 1
                ? 'Ngày mai'
                : left === 0
                  ? 'Hôm nay'
                  : 'Đã qua'}
        </div>
        <input
          type="date"
          value={date}
          min={today}
          onChange={(e) => {
            setDate(e.target.value)
            write(DATE_KEY, e.target.value || null)
          }}
          aria-label="Ngày thi dự kiến"
          className="mt-2 rounded-control border border-line bg-surface px-2 py-1 text-body"
        />
      </div>
      <div className="sm:col-span-2 lg:col-span-1">
        <div className="flex items-center gap-2 text-caption font-semibold uppercase tracking-wide text-faint">
          <Languages className="size-4" /> Ngôn ngữ đề
        </div>
        <div className="mt-2 inline-flex rounded-control border border-line p-0.5" role="tablist">
          {QUESTION_LANGS.map((l) => (
            <button
              key={l.value}
              type="button"
              role="tab"
              aria-selected={lang === l.value}
              onClick={() => setLang(l.value)}
              className={cx(
                'whitespace-nowrap rounded-control px-2.5 py-1 text-body',
                lang === l.value ? 'bg-surface-2 font-semibold text-text' : 'text-muted hover:text-text',
              )}
            >
              {l.label}
            </button>
          ))}
        </div>
        <p className="mt-1 text-caption text-muted">{QUESTION_LANGS.find((l) => l.value === lang)?.hint}</p>
      </div>
    </section>
  )
}
