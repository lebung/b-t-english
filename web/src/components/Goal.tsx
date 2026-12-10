// Thẻ “Hôm nay” cá nhân hoá theo tài khoản: đếm ngược ngày thi, mục tiêu câu mỗi ngày, chuỗi ngày học,
// và một việc nên làm ngay. Lần đầu vào chế độ thì hiện bước thiết lập ngắn thay vì thẻ trống.
import { CalendarDays, Flame, Settings2, Target } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { QUESTION_LANGS } from '@modules/istqb/shared/lang'
import { localDay, streakOf, studyDays } from '../lib/daily'
import { DAILY_CHOICES, daysUntil, type AccountPrefs } from '../lib/prefs'
import { useApp } from '../store'
import { usePrefs } from '../usePrefs'
import { Button, Card, Input, ProgressBar, Segmented, Sheet, Toggle, cx } from './ui'

export type GoalMode = 'istqb' | 'code'

const EXAM_LABEL: Record<GoalMode, string> = { istqb: 'thi ISTQB CTFL', code: 'thi Java 1Z0-830' }
const dateKey = (m: GoalMode) => (m === 'istqb' ? 'istqbExamDate' : 'certExamDate')

export function countdownText(days: number | null): string {
  if (days === null) return 'Chưa đặt ngày thi'
  if (days > 1) return `Còn ${days} ngày tới ngày thi`
  if (days === 1) return 'Thi ngày mai'
  if (days === 0) return 'Thi hôm nay, chúc bạn may mắn!'
  return 'Ngày thi đã qua, đặt ngày mới?'
}

// Gợi ý nhịp học theo số ngày còn lại: càng gần ngày thi càng nên làm đề chuẩn
export function paceHint(days: number | null, mode: GoalMode): string | null {
  if (days === null || days < 0) return null
  if (mode === 'istqb') {
    if (days <= 3) return 'Sát ngày thi: làm 1 đề chuẩn mỗi ngày, xem lại câu sai, nghỉ ngơi đủ.'
    if (days <= 14) return 'Hai tuần cuối: xen kẽ đề chuẩn 40 câu và luyện LO yếu.'
    return 'Còn nhiều thời gian: học theo LO, luyện thích ứng mỗi ngày, mỗi tuần 1 đề chuẩn.'
  }
  if (days <= 3) return 'Sát ngày thi: làm lại câu sai và 1 bài thi thử.'
  if (days <= 14) return 'Hai tuần cuối: cứ 2–3 ngày làm một bài thi thử 50 câu.'
  return 'Còn nhiều thời gian: học hết 11 bài và luyện theo từng mảng.'
}

export function SetupForm({
  mode,
  prefs,
  onSave,
  saveLabel = 'Lưu',
}: {
  mode: GoalMode
  prefs: AccountPrefs
  onSave: (patch: Partial<AccountPrefs>) => void
  saveLabel?: string
}) {
  const [date, setDate] = useState(prefs[dateKey(mode)] ?? '')
  const [daily, setDaily] = useState(String(prefs.dailyQuestions))
  const [lang, setLang] = useState(prefs.istqbLang)
  const [nonNative, setNonNative] = useState(prefs.nonNative)
  const choices: number[] = DAILY_CHOICES.includes(prefs.dailyQuestions as (typeof DAILY_CHOICES)[number])
    ? [...DAILY_CHOICES]
    : [...DAILY_CHOICES, prefs.dailyQuestions].sort((a, b) => a - b)
  return (
    <div className="space-y-3">
      <Input
        label={`Ngày dự kiến ${EXAM_LABEL[mode]} (bỏ trống nếu chưa biết)`}
        type="date"
        min={localDay(new Date())}
        value={date}
        onChange={(e) => setDate(e.target.value)}
        data-testid={`setup-date-${mode}`}
      />
      <div>
        <div className="mb-1.5 text-sm font-medium">Mỗi ngày bạn muốn làm bao nhiêu câu?</div>
        <Segmented
          value={daily}
          options={choices.map((n) => ({ value: String(n), label: `${n} câu` }))}
          onChange={setDaily}
        />
        <p className="mt-1 text-caption text-faint">5 câu mất khoảng 5 phút. Đặt vừa sức để giữ được chuỗi ngày học.</p>
      </div>
      {mode === 'istqb' && (
        <>
          <div>
            <div className="mb-1.5 text-sm font-medium">Ngôn ngữ đề</div>
            <Segmented
              value={lang}
              options={QUESTION_LANGS.map((l) => ({ value: l.value, label: l.label }))}
              onChange={setLang}
            />
            <p className="mt-1 text-caption text-faint">{QUESTION_LANGS.find((l) => l.value === lang)?.hint}</p>
          </div>
          <Toggle
            checked={nonNative}
            onChange={setNonNative}
            label="Sẽ thi bằng tiếng Anh (không phải tiếng mẹ đẻ)"
            hint="ISTQB cho thêm 25% thời gian: 75 thay vì 60 phút"
          />
        </>
      )}
      <Button
        variant="primary"
        className="w-full"
        onClick={() =>
          onSave({
            [dateKey(mode)]: date || null,
            dailyQuestions: Number(daily),
            ...(mode === 'istqb' ? { istqbLang: lang, nonNative } : {}),
            setup: { ...prefs.setup, [mode]: true },
          })
        }
        data-testid={`setup-save-${mode}`}
      >
        {saveLabel}
      </Button>
    </div>
  )
}

export interface NextStep {
  label: string
  hint?: string
  icon?: ReactNode
  onClick: () => void
}

export function TodayCard({
  mode,
  answeredByDay,
  next,
}: {
  mode: GoalMode
  answeredByDay: Map<string, number>
  /** Việc nên làm ngay, đã cá nhân hoá theo dữ liệu của người học */
  next: NextStep | null
}) {
  const cache = useApp((s) => s.cache)
  const [prefs, update] = usePrefs()
  const [edit, setEdit] = useState(false)
  const now = new Date()
  const streak = useMemo(() => streakOf(studyDays(cache), new Date()), [cache])
  const done = answeredByDay.get(localDay(now)) ?? 0
  const goal = prefs.dailyQuestions
  const days = daysUntil(prefs[dateKey(mode)], now)
  const pace = paceHint(days, mode)

  if (!prefs.setup[mode])
    return (
      <Card className="border-accent/40">
        <div data-testid={`setup-${mode}`}>
          <div className="mb-1 flex items-center gap-2">
            <Target className="size-5 text-accent" />
            <h2 className="font-semibold">Thiết lập lộ trình của bạn</h2>
          </div>
          <p className="mb-3 text-sm text-muted">
            Mất 30 giây để app gợi ý đúng nhịp học cho riêng bạn. Thiết lập được lưu theo tài khoản và đổi lại được bất
            cứ lúc nào.
          </p>
          <SetupForm mode={mode} prefs={prefs} onSave={update} saveLabel="Bắt đầu" />
          <button
            type="button"
            className="mt-2 min-h-10 w-full text-caption text-faint"
            onClick={() => update({ setup: { ...prefs.setup, [mode]: true } })}
          >
            Bỏ qua, để sau
          </button>
        </div>
      </Card>
    )

  return (
    <Card>
      <div data-testid={`today-${mode}`}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-caption font-semibold uppercase tracking-wide text-faint">Hôm nay</div>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
              <span className="font-display text-title font-semibold">{done}</span>
              <span className="text-sm text-muted">/ {goal} câu</span>
              {done >= goal && <span className="text-sm font-semibold text-success">· Đạt mục tiêu!</span>}
            </div>
          </div>
          <div
            className={cx(
              'flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold',
              streak.todayDone ? 'bg-warning/15 text-warning' : 'bg-surface-2 text-muted',
            )}
            aria-label={`Chuỗi ${streak.days} ngày học liên tiếp`}
          >
            <Flame className="size-4" /> {streak.days}
          </div>
          <button
            type="button"
            aria-label="Đổi mục tiêu và ngày thi"
            onClick={() => setEdit(true)}
            className="inline-flex size-9 items-center justify-center rounded-control text-muted active:bg-surface-2"
          >
            <Settings2 className="size-5" />
          </button>
        </div>
        <ProgressBar
          value={Math.min(1, done / Math.max(1, goal))}
          tone={done >= goal ? 'success' : 'accent'}
          className="mt-2"
        />
        <div className="mt-3 flex items-center gap-2 text-sm">
          <CalendarDays className="size-4 shrink-0 text-faint" />
          <span className={cx(days !== null && days >= 0 && days <= 7 && 'font-semibold text-warning')}>
            {countdownText(days)}
          </span>
        </div>
        {pace && <p className="mt-1 text-caption text-muted">{pace}</p>}
        {!streak.todayDone && streak.days > 0 && (
          <p className="mt-1 text-caption text-warning">Học một chút hôm nay để giữ chuỗi {streak.days} ngày.</p>
        )}
        {next && (
          <Button variant="primary" className="mt-3 w-full" icon={next.icon} onClick={next.onClick}>
            {next.label}
          </Button>
        )}
        {next?.hint && <p className="mt-1 text-center text-caption text-faint">{next.hint}</p>}
      </div>
      <Sheet open={edit} onClose={() => setEdit(false)} title="Mục tiêu của bạn">
        <SetupForm
          mode={mode}
          prefs={prefs}
          onSave={(p) => {
            update(p)
            setEdit(false)
          }}
        />
      </Sheet>
    </Card>
  )
}
