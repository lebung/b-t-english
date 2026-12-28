// Màn /session/check (máy tính): câu hỏi kiểm tra từng câu một, đáp án đúng/sai không chỉ phân biệt bằng màu,
// hiện giải thích sau khi chọn, hỗ trợ bàn phím phím 1–4 để chọn và Enter để sang câu tiếp.
import { ArrowRight, CheckCircle2, ClipboardCheck, XCircle } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { sessionCheckStats, SESSION_UI_TEXT } from '@shared/sessionUi'
import { Callout, BackLink, Button, EmptyState, ErrorState, Kbd, LoadingBlock, ProgressBar, cx } from '@/components/ui'
import { useDay } from '@shared/useDay'
import { api, toApiError, useApi } from '@/lib/api'
import { useSessionUi } from '@/lib/sessionContext'
import { useApp, useLang } from '@/lib/store'

// Qua ngày mới thì dựng lại màn với bộ câu của hôm đó
export default function SessionCheckPage() {
  return <DayCheck key={useDay()} />
}

function DayCheck() {
  const lang = useLang()
  const T = SESSION_UI_TEXT[lang]
  const navigate = useNavigate()
  const toast = useApp((s) => s.toast)
  const bumpSession = useSessionUi((s) => s.bumpSession)

  // Gọi đúng kênh journey:sessionCheck của GPT
  const checkQuery = useApi('journey:sessionCheck', undefined)
  const check = checkQuery.data

  const [index, setIndex] = useState<number>(0)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [reviewingDone, setReviewingDone] = useState(false)
  const initializedRef = useRef(false)
  const nextBtnRef = useRef<HTMLButtonElement>(null)

  // Mở lại màn thì tự đặt ở câu đầu tiên chưa trả lời; đã trả lời hết thì mở màn xem lại ngay
  useEffect(() => {
    if (!check || initializedRef.current) return
    initializedRef.current = true
    if (check.items.length === 0) return
    const firstUnanswered = check.items.findIndex((it) => !Object.prototype.hasOwnProperty.call(check.answers, it.id))
    if (firstUnanswered >= 0) {
      setIndex(firstUnanswered)
    } else {
      setReviewingDone(true)
    }
  }, [check])

  const stats = sessionCheckStats(check ?? null)
  const items = check?.items ?? []
  const item = items[index]
  const chosen =
    item && check && Object.prototype.hasOwnProperty.call(check.answers, item.id) ? check.answers[item.id] : undefined
  const answeredCurrent = chosen !== undefined
  const isLast = index >= items.length - 1

  const answer = useCallback(
    async (choice: number) => {
      if (!item || answeredCurrent || submitting) return
      if (choice < 0 || choice >= item.options.length) return
      setSubmitting(true)
      setSubmitError(null)
      try {
        const next = await api('journey:sessionCheckAnswer', {
          id: item.id,
          choice,
        })
        checkQuery.setData(next)
        bumpSession()
        window.setTimeout(() => nextBtnRef.current?.focus(), 0)
      } catch (err) {
        const msg = toApiError(err).message
        setSubmitError(msg)
        toast({ kind: 'error', title: msg })
      } finally {
        setSubmitting(false)
      }
    },
    [item, answeredCurrent, submitting, checkQuery, bumpSession, toast],
  )

  const goNext = useCallback(() => {
    if (!item || !answeredCurrent) return
    if (isLast) {
      bumpSession()
      navigate('/session')
      return
    }
    setSubmitError(null)
    setIndex((i) => Math.min(items.length - 1, i + 1))
  }, [item, answeredCurrent, isLast, items.length, bumpSession, navigate])

  // Bàn phím máy tính: phím 1–4 chọn đáp án, Enter sang câu tiếp / về tổng kết buổi
  useEffect(() => {
    if (!item || reviewingDone) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (!answeredCurrent && /^[1-4]$/.test(e.key)) {
        const choice = Number(e.key) - 1
        if (choice < item.options.length) {
          e.preventDefault()
          void answer(choice)
        }
      } else if (answeredCurrent && e.key === 'Enter') {
        if (target?.tagName === 'BUTTON') return
        e.preventDefault()
        goNext()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [item, reviewingDone, answeredCurrent, answer, goNext])

  if (checkQuery.loading && !check) {
    return (
      <div data-testid="session-check" className="max-w-page-reading space-y-4">
        <BackLink to="/session" label={T.barBack} />
        <LoadingBlock rows={4} />
      </div>
    )
  }

  if (checkQuery.error && !check) {
    return (
      <div data-testid="session-check" className="max-w-page-reading space-y-4">
        <BackLink to="/session" label={T.barBack} />
        <ErrorState error={checkQuery.error} onRetry={checkQuery.reload} />
      </div>
    )
  }

  if (!check || items.length === 0) {
    return (
      <div data-testid="session-check" className="max-w-page-reading space-y-4">
        <BackLink to="/session" label={T.barBack} />
        <EmptyState
          icon={<ClipboardCheck />}
          title={T.checkEmptyTitle}
          body={T.checkEmptyBody}
          action={
            <Button variant="primary" onClick={() => navigate('/session')}>
              {T.barBack}
            </Button>
          }
        />
      </div>
    )
  }

  if (reviewingDone) {
    return (
      <div data-testid="session-check" className="max-w-page-reading space-y-6">
        <BackLink to="/session" label={T.barBack} />
        <header className="space-y-2 border-b border-line pb-4">
          <h1 className="font-display text-title font-semibold">{T.checkDoneTitle}</h1>
          <p className="text-body text-muted">{T.checkDoneSub(stats.correct, stats.total)}</p>
        </header>
        <ol className="divide-y divide-line border-b border-line">
          {items.map((it, i) => {
            const ans = check.answers[it.id]
            const ok = ans === it.answer
            return (
              <li key={it.id} className="space-y-1.5 py-4">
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
        <Button variant="primary" size="lg" onClick={() => navigate('/session')} data-testid="session-check-next">
          {T.checkFinish}
        </Button>
      </div>
    )
  }

  if (!item) return null
  const isCorrect = answeredCurrent && chosen === item.answer

  return (
    <div data-testid="session-check" className="max-w-page-reading space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <BackLink to="/session" label={T.barBack} />
        <span className="text-body font-semibold text-muted tabular-nums">
          {T.checkProgress(index + 1, items.length)}
        </span>
      </div>

      <ProgressBar value={index + (answeredCurrent ? 1 : 0)} max={items.length} />

      <section aria-live="polite" className="space-y-5">
        <h1 className="font-display text-subtitle leading-relaxed font-semibold [overflow-wrap:anywhere]">
          {item.prompt}
        </h1>

        <div className="grid gap-2.5" role="group" aria-label={item.prompt}>
          {item.options.map((opt, i) => {
            const picked = chosen === i
            const rightOpt = i === item.answer
            return (
              <button
                key={`${item.id}-${i}`}
                type="button"
                disabled={answeredCurrent || submitting}
                onClick={() => void answer(i)}
                data-testid={`session-check-option-${i}`}
                data-state={answeredCurrent ? (rightOpt ? 'correct' : picked ? 'wrong' : 'idle') : 'idle'}
                aria-pressed={picked}
                className={cx(
                  'flex min-h-12 w-full items-center gap-3 rounded-card border px-4 py-3 text-left text-body-lg transition-colors focus-visible:outline-2 focus-visible:outline-text',
                  !answeredCurrent &&
                    'border-line bg-surface text-text hover:border-line-strong hover:bg-surface-2 disabled:opacity-60',
                  answeredCurrent && rightOpt && 'border-success bg-success/10 font-semibold text-text',
                  answeredCurrent && picked && !rightOpt && 'border-danger bg-danger/10 text-text',
                  answeredCurrent && !picked && !rightOpt && 'border-line bg-surface/60 text-muted',
                )}
              >
                <span className="shrink-0">
                  <Kbd>{i + 1}</Kbd>
                </span>
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{opt}</span>
                {answeredCurrent && rightOpt && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-caption font-semibold text-success">
                    <CheckCircle2 className="size-4" aria-hidden />
                    <span>{T.checkRightAnswer}</span>
                  </span>
                )}
                {answeredCurrent && picked && !rightOpt && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-caption font-semibold text-danger">
                    <XCircle className="size-4" aria-hidden />
                    <span>{T.checkYourChoice}</span>
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {submitError && <ErrorState error={submitError} compact />}

        {answeredCurrent && (
          <div data-testid="session-check-explain">
            <Callout
              tone={isCorrect ? 'success' : 'danger'}
              icon={isCorrect ? CheckCircle2 : XCircle}
              title={isCorrect ? T.checkCorrect : T.checkWrong}
            >
              <p className="text-body leading-relaxed text-text">{item.explain[lang]}</p>
            </Callout>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-caption text-muted">{T.checkKeyHint}</span>
          <div className="flex flex-wrap items-center gap-2">
            {stats.complete && (
              <Button variant="ghost" onClick={() => setReviewingDone(true)}>
                {T.checkReviewHeading}
              </Button>
            )}
            <Button
              ref={nextBtnRef}
              variant="primary"
              size="lg"
              disabled={!answeredCurrent}
              icon={<ArrowRight className="size-4" />}
              onClick={goNext}
              data-testid="session-check-next"
            >
              {isLast ? T.checkFinish : T.checkNext}
            </Button>
          </div>
        </div>
      </section>

      {checkQuery.error && <ErrorState error={checkQuery.error} onRetry={checkQuery.reload} compact />}
    </div>
  )
}
