// Màn /session/check (máy tính): dùng lại CheckQuestionView, đáp án đúng/sai không chỉ phân biệt bằng màu,
// hiện giải thích sau khi chọn, hỗ trợ bàn phím phím 1–4 để chọn và Enter để sang câu tiếp.
import { CheckCircle2, ClipboardCheck, XCircle } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { sessionCheckStats, SESSION_UI_TEXT } from '@shared/sessionUi'
import { BackLink, Button, EmptyState, ErrorState, LoadingBlock } from '@/components/ui'
import { useDay } from '@shared/useDay'
import { api, toApiError, useApi } from '@/lib/api'
import { useSessionUi } from '@/lib/sessionContext'
import { useApp, useLang } from '@/lib/store'
import { CheckQuestionView } from '../components/CheckQuestionView'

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
  const doneHeadingRef = useRef<HTMLHeadingElement>(null)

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

  useEffect(() => {
    if (reviewingDone) {
      window.setTimeout(() => doneHeadingRef.current?.focus(), 0)
    }
  }, [reviewingDone])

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
          <h1 ref={doneHeadingRef} tabIndex={-1} className="font-display text-title font-semibold outline-none">
            {T.checkDoneTitle}
          </h1>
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

  return (
    <div data-testid="session-check" className="max-w-page-reading space-y-6">
      <BackLink to="/session" label={T.barBack} />

      <CheckQuestionView
        item={item}
        index={index}
        total={items.length}
        chosen={chosen}
        submitting={submitting}
        submitError={submitError}
        onAnswer={(choice) => void answer(choice)}
        onNext={goNext}
        nextLabel={isLast ? T.checkFinish : T.checkNext}
        progressLabel={T.checkProgress(index + 1, items.length)}
        testIdPrefix="session-check"
        extraActions={
          stats.complete ? (
            <Button variant="ghost" onClick={() => setReviewingDone(true)}>
              {T.checkReviewHeading}
            </Button>
          ) : undefined
        }
      />

      {checkQuery.error && <ErrorState error={checkQuery.error} onRetry={checkQuery.reload} compact />}
    </div>
  )
}
