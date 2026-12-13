// Thẻ “Hôm nay” cá nhân hóa theo tài khoản: đếm ngược ngày thi, mục tiêu câu mỗi ngày, chuỗi ngày học,
// và một việc nên làm ngay. Lần đầu vào chế độ thì hiện bước thiết lập ngắn thay vì thẻ trống.
import { CalendarDays, Flame, Settings2, Target } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { localDay, streakOf, studyDays } from '../lib/daily'
import { DAILY_CHOICES, daysUntil, type AccountPrefs } from '../lib/prefs'
import { useApp } from '../store'
import { usePrefs } from '../usePrefs'
import { countdownText, paceHint } from '@shared/nextStep'
import { examDateItem, STATUS_EDIT_LABEL, todayItem } from '@shared/istqbHome'
import { Button, Card, Input, ProgressBar, Segmented, Sheet, cx } from './ui'

export type GoalMode = 'istqb' | 'code'

const EXAM_LABEL: Record<GoalMode, string> = { istqb: 'thi ISTQB CTFL', code: 'thi Java 1Z0-830' }
const dateKey = (m: GoalMode) => (m === 'istqb' ? 'istqbExamDate' : 'certExamDate')

// Đếm ngược và nhịp học dùng chung hai nền tảng (PLAN UX 2.2): src/shared/nextStep.ts
export { countdownText, paceHint }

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
        <div className="mb-1.5 text-body font-medium">Mỗi ngày bạn muốn làm bao nhiêu câu?</div>
        <Segmented
          value={daily}
          options={choices.map((n) => ({ value: String(n), label: `${n} câu` }))}
          onChange={setDaily}
        />
        <p className="mt-1 text-caption text-faint">5 câu mất khoảng 5 phút. Đặt vừa sức để giữ được chuỗi ngày học.</p>
      </div>
      {mode === 'istqb' && (
        // Ngôn ngữ đề thi chỉ chọn một nơi: trang Luyện thi, ngay trước khi bắt đầu bài (PLAN 2.4)
        <p className="text-caption text-muted">Ngôn ngữ đề thi chọn ở trang Luyện thi, ngay trước khi bắt đầu bài.</p>
      )}
      <Button
        variant="primary"
        className="w-full"
        onClick={() =>
          onSave({
            [dateKey(mode)]: date || null,
            dailyQuestions: Number(daily),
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
  compact = false,
}: {
  mode: GoalMode
  answeredByDay: Map<string, number>
  /** Việc nên làm ngay, đã cá nhân hóa theo dữ liệu của người học */
  next: NextStep | null
  /**
   * Trang đã có NextStepCard (PLAN UX 2.2): thẻ chỉ còn số liệu (không nút chính, nhịp học nằm ở NextStepCard);
   * chưa thiết lập thì là một dải gọn "Thiết lập lộ trình · 30 giây" với nút phụ mở Sheet, không chiếm màn đầu.
   */
  compact?: boolean
}) {
  const cache = useApp((s) => s.cache)
  const [prefs, update] = usePrefs()
  const [edit, setEdit] = useState(false)
  const now = new Date()
  const streak = useMemo(() => streakOf(studyDays(cache), new Date()), [cache])
  const done = answeredByDay.get(localDay(now)) ?? 0
  const goal = prefs.dailyQuestions
  const days = daysUntil(prefs[dateKey(mode)], now)
  const pace = compact ? null : paceHint(days, mode)
  const [setupOpen, setSetupOpen] = useState(false)

  if (!prefs.setup[mode] && compact)
    return (
      <Card padding="sm">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2" data-testid={`setup-${mode}`}>
          <Target className="size-5 shrink-0 text-accent" />
          <div className="min-w-32 flex-1">
            <div className="text-body font-semibold">Thiết lập lộ trình · 30 giây</div>
            <div className="text-caption text-muted">Ngày thi và số câu mỗi ngày để app gợi ý đúng nhịp.</div>
          </div>
          <Button size="sm" className="ml-auto" onClick={() => setSetupOpen(true)} data-testid={`setup-open-${mode}`}>
            Thiết lập
          </Button>
        </div>
        <Sheet open={setupOpen} onClose={() => setSetupOpen(false)} title="Thiết lập lộ trình">
          <div data-testid={`setup-sheet-${mode}`}>
            <p className="mb-3 text-body text-muted">
              Thiết lập được lưu theo tài khoản và đổi lại được bất cứ lúc nào.
            </p>
            <SetupForm
              mode={mode}
              prefs={prefs}
              onSave={(p) => {
                update(p)
                setSetupOpen(false)
              }}
            />
            <Button
              variant="ghost"
              className="mt-2 w-full"
              onClick={() => {
                update({ setup: { ...prefs.setup, [mode]: true } })
                setSetupOpen(false)
              }}
            >
              Bỏ qua, để sau
            </Button>
          </div>
        </Sheet>
      </Card>
    )

  if (!prefs.setup[mode])
    return (
      <Card tone="accent">
        <div data-testid={`setup-${mode}`}>
          <div className="mb-1 flex items-center gap-2">
            <Target className="size-5 text-accent" />
            <h2 className="font-semibold">Thiết lập lộ trình của bạn</h2>
          </div>
          <p className="mb-3 text-body text-muted">
            Mất 30 giây để app gợi ý đúng nhịp học cho riêng bạn. Thiết lập được lưu theo tài khoản và đổi lại được bất
            cứ lúc nào.
          </p>
          <SetupForm mode={mode} prefs={prefs} onSave={update} saveLabel="Bắt đầu" />
          <button
            type="button"
            className="mt-2 min-h-11 w-full text-caption text-faint"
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
              <span className="text-body text-muted">/ {goal} câu</span>
              {done >= goal && <span className="text-body font-semibold text-success">· Đạt mục tiêu!</span>}
            </div>
          </div>
          <div
            className={cx(
              'flex items-center gap-1 rounded-full px-2.5 py-1 text-body font-semibold',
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
            className="inline-flex size-11 items-center justify-center rounded-control text-muted active:bg-surface-2"
          >
            <Settings2 className="size-5" />
          </button>
        </div>
        <ProgressBar
          value={Math.min(1, done / Math.max(1, goal))}
          tone={done >= goal ? 'success' : 'accent'}
          className="mt-2"
        />
        <div className="mt-3 flex items-center gap-2 text-body">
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

/**
 * Hàng trạng thái của trang chủ (PLAN UX 2.3, khối 2). Dòng 1: "Thi 15/01 · còn 38 ngày", "Hôm nay 6/10 câu",
 * chuỗi ngày (mỗi mục không bị bẻ giữa chừng, chật thì xuống dòng giữa các mục). Dòng 2: mục riêng của chế độ
 * (`children`, ví dụ "Sẵn sàng: Sát ngưỡng [?]") và nút phụ "Sửa" mở Sheet đặt ngày thi và mục tiêu ngày.
 * Chưa thiết lập thì mục ngày và số câu thay bằng "Thiết lập lộ trình · 30 giây" và nút "Thiết lập".
 */
export function GoalStatusRow({
  mode,
  answeredByDay,
  children,
}: {
  mode: GoalMode
  answeredByDay: Map<string, number>
  /** Mục riêng của chế độ ở dòng 2, cạnh nút Sửa (ví dụ mức sẵn sàng). */
  children?: ReactNode
}) {
  const cache = useApp((s) => s.cache)
  const [prefs, update] = usePrefs()
  const [edit, setEdit] = useState(false)
  const now = new Date()
  const streak = useMemo(() => streakOf(studyDays(cache), new Date()), [cache])
  const done = answeredByDay.get(localDay(now)) ?? 0
  const goal = prefs.dailyQuestions
  const date = prefs[dateKey(mode)]
  const exam = examDateItem(date, daysUntil(date, now))
  const setup = prefs.setup[mode]
  const item = 'inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap'
  return (
    <Card padding="sm">
      <div data-testid={setup ? `today-${mode}` : `setup-${mode}`}>
        {setup ? (
          <div className="flex flex-wrap items-center gap-x-3 text-body">
            <span className={cx(item, exam.soon && 'font-semibold text-warning')} data-testid={`status-date-${mode}`}>
              {exam.text}
            </span>
            <span
              className={cx(item, done >= goal && 'font-semibold text-success')}
              data-testid={`status-today-${mode}`}
            >
              {todayItem(done, goal)}
            </span>
            {streak.days > 0 && (
              <span
                className={cx(item, streak.todayDone ? 'font-semibold text-warning' : 'text-muted')}
                aria-label={`Chuỗi ${streak.days} ngày học liên tiếp`}
                title={`Chuỗi ${streak.days} ngày học liên tiếp`}
              >
                <Flame className="size-4 shrink-0" />
                {streak.days}
              </span>
            )}
          </div>
        ) : (
          <div className="text-body">
            <div className="font-semibold">Thiết lập lộ trình · 30 giây</div>
            <div className="text-caption text-muted">Ngày thi và số câu mỗi ngày để app gợi ý đúng nhịp.</div>
          </div>
        )}
        {/* Dòng 2: mục riêng của chế độ (mức sẵn sàng) và nút phụ Sửa / Thiết lập ở mép phải */}
        <div className="mt-1 flex items-center gap-2">
          <div className="min-w-0 flex-1">{children}</div>
          <Button
            size="sm"
            className="shrink-0"
            onClick={() => setEdit(true)}
            data-testid={setup ? `status-edit-${mode}` : `setup-open-${mode}`}
            aria-label={setup ? 'Sửa ngày thi và mục tiêu ngày' : undefined}
          >
            {setup ? STATUS_EDIT_LABEL : 'Thiết lập'}
          </Button>
        </div>
      </div>
      <Sheet open={edit} onClose={() => setEdit(false)} title={setup ? 'Mục tiêu của bạn' : 'Thiết lập lộ trình'}>
        <div data-testid={setup ? `status-sheet-${mode}` : `setup-sheet-${mode}`}>
          {!setup && (
            <p className="mb-3 text-body text-muted">
              Thiết lập được lưu theo tài khoản và đổi lại được bất cứ lúc nào.
            </p>
          )}
          <SetupForm
            mode={mode}
            prefs={prefs}
            onSave={(p) => {
              update(p)
              setEdit(false)
            }}
          />
          {!setup && (
            <Button
              variant="ghost"
              className="mt-2 w-full"
              onClick={() => {
                update({ setup: { ...prefs.setup, [mode]: true } })
                setEdit(false)
              }}
            >
              Bỏ qua, để sau
            </Button>
          )}
        </div>
      </Sheet>
    </Card>
  )
}
