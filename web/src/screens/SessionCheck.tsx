// Màn /session/check trên điện thoại: từng câu một, đích chạm ≥ 44px,
// đúng/sai không chỉ phân biệt bằng màu (có icon + chữ + giải thích).
import { ArrowRight, CheckCircle2, ClipboardCheck, XCircle } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { sessionCheckStats, SESSION_UI_TEXT } from '@shared/sessionUi'
import { useDay } from '@shared/useDay'
import { ActionBar, Button, cx, Empty, LoadingState, ProgressBar } from '../components/ui'
import { sessionCheckAnswerRows, sessionCheckOf } from '../lib/en-path/session'
import { useApp } from '../store'

// Qua ngày mới thì dựng lại màn với bộ câu của hôm đó
export default function SessionCheck() {
  return <DayCheck key={useDay()} />
}

function DayCheck() {
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const lang = useApp((s) => s.lang)
  const commit = useApp((s) => s.commit)
  const T = SESSION_UI_TEXT[lang]

  const check = useMemo(() => (cache ? sessionCheckOf(cache, new Date()) : null), [cache])
  const [index, setIndex] = useState(0)
  const [reviewingDone, setReviewingDone] = useState(false)
  const initRef = useRef(false)

  // Mở lại thì tự nhảy tới câu đầu chưa trả lời; đã trả lời hết thì mở danh sách xem lại
  useEffect(() => {
    if (!check || initRef.current) return
    initRef.current = true
    if (check.items.length === 0) return
    const first = check.items.findIndex((it) => !Object.prototype.hasOwnProperty.call(check.answers, it.id))
    if (first >= 0) setIndex(first)
    else setReviewingDone(true)
  }, [check])

  if (!check) return <LoadingState cards={1} />

  const items = check.items
  const stats = sessionCheckStats(check)

  if (items.length === 0) {
    return (
      <div data-testid="session-check">
        <Empty
          icon={<ClipboardCheck className="size-8" />}
          title={T.checkEmptyTitle}
          description={T.checkEmptyBody}
          primary={
            <Button variant="primary" size="lg" onClick={() => navigate('/session')}>
              {T.barBack}
            </Button>
          }
        />
      </div>
    )
  }

  if (reviewingDone) {
    return (
      <div data-testid="session-check" className="space-y-4 pb-6">
        <header className="space-y-1 border-b border-line pb-3">
          <h2 className="font-display text-title font-semibold">{T.checkDoneTitle}</h2>
          <p className="text-body text-muted">{T.checkDoneSub(stats.correct, stats.total)}</p>
        </header>
        <ol className="divide-y divide-line border-b border-line">
          {items.map((it, i) => {
            const ans = check.answers[it.id]
            const ok = ans === it.answer
            return (
              <li key={it.id} className="space-y-1 py-3">
                <div className="flex items-start gap-2.5">
                  {ok ? (
                    <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-label={T.checkCorrect} />
                  ) : (
                    <XCircle className="mt-0.5 size-5 shrink-0 text-danger" aria-label={T.checkWrong} />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-body font-semibold">
                      {i + 1}. {it.prompt}
                    </p>
                    <p className="text-caption text-muted">
                      {ok ? T.checkCorrect : `${T.checkWrong} · ${T.checkRightAnswer}: ${it.options[it.answer] ?? ''}`}
                    </p>
                    <p className="text-body text-muted">{it.explain[lang]}</p>
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
        <ActionBar>
          <Button
            variant="primary"
            size="lg"
            className="flex-1"
            onClick={() => navigate('/session')}
            data-testid="session-check-next"
          >
            {T.checkFinish}
          </Button>
        </ActionBar>
      </div>
    )
  }

  const item = items[index]
  if (!item) return null
  const chosen = Object.prototype.hasOwnProperty.call(check.answers, item.id) ? check.answers[item.id] : undefined
  const answered = chosen !== undefined
  const isCorrect = answered && chosen === item.answer
  const isLast = index >= items.length - 1

  const choose = (choice: number) => {
    if (answered) return
    const rows = sessionCheckAnswerRows(useApp.getState().cache, item.id, choice, new Date())
    if (rows.length) commit(rows)
  }

  const next = () => {
    if (isLast) {
      navigate('/session')
      return
    }
    setIndex((i) => Math.min(items.length - 1, i + 1))
  }

  return (
    <div data-testid="session-check" className="space-y-4 pb-4">
      <div className="flex items-center justify-between gap-2 text-body">
        <span className="font-semibold text-muted tabular-nums">{T.checkProgress(index + 1, items.length)}</span>
        {stats.complete && (
          <Button size="sm" variant="ghost" onClick={() => setReviewingDone(true)}>
            {T.checkReviewHeading}
          </Button>
        )}
      </div>

      <ProgressBar value={(index + (answered ? 1 : 0)) / items.length} />

      <section aria-live="polite" className="space-y-4">
        <h2 className="font-display text-subtitle leading-relaxed font-semibold [overflow-wrap:anywhere]">
          {item.prompt}
        </h2>

        <div className="space-y-2" role="group" aria-label={item.prompt}>
          {item.options.map((opt, i) => {
            const picked = chosen === i
            const rightOpt = i === item.answer
            return (
              <button
                key={`${item.id}-${i}`}
                type="button"
                disabled={answered}
                aria-pressed={picked}
                data-testid={`session-check-option-${i}`}
                data-state={answered ? (rightOpt ? 'correct' : picked ? 'wrong' : 'idle') : 'idle'}
                onClick={() => choose(i)}
                className={cx(
                  'flex min-h-12 w-full flex-wrap items-center gap-2.5 rounded-card border px-3.5 py-2.5 text-left text-body-lg transition-colors focus-visible:outline-2 focus-visible:outline-text',
                  !answered && 'border-line bg-surface text-text active:bg-surface-2',
                  answered && rightOpt && 'border-success bg-success/10 font-semibold text-text',
                  answered && picked && !rightOpt && 'border-danger bg-danger/10 text-text',
                  answered && !picked && !rightOpt && 'border-line bg-surface/60 text-muted',
                )}
              >
                <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-line-strong text-caption font-semibold tabular-nums">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{opt}</span>
                {answered && rightOpt && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-caption font-semibold text-success">
                    <CheckCircle2 className="size-4" aria-hidden />
                    <span>{T.checkRightAnswer}</span>
                  </span>
                )}
                {answered && picked && !rightOpt && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-caption font-semibold text-danger">
                    <XCircle className="size-4" aria-hidden />
                    <span>{T.checkYourChoice}</span>
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {answered && (
          <div
            data-testid="session-check-explain"
            className={cx(
              'flex gap-2.5 rounded-card border p-3.5 text-body',
              isCorrect ? 'border-success/40 bg-success/10' : 'border-danger/40 bg-danger/10',
            )}
          >
            {isCorrect ? (
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
            ) : (
              <XCircle className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden />
            )}
            <div className="min-w-0 flex-1 space-y-1">
              <div className="font-semibold">{isCorrect ? T.checkCorrect : T.checkWrong}</div>
              <p className="leading-relaxed text-text">{item.explain[lang]}</p>
            </div>
          </div>
        )}
      </section>

      <ActionBar>
        <Button
          variant="primary"
          size="lg"
          className="flex-1"
          disabled={!answered}
          icon={<ArrowRight className="size-4" />}
          onClick={next}
          data-testid="session-check-next"
        >
          {isLast ? T.checkFinish : T.checkNext}
        </Button>
      </ActionBar>
    </div>
  )
}
