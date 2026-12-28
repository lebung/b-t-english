// Trang /progress/retry/:id (máy tính): dùng lại CheckQuestionView của Kiểm tra nhanh.
// Xong thì kiểm tra lại kênh journey:mastery để nói rõ lỗi đã gỡ hay chưa và gợi ý một việc nên làm tiếp.
// Đọc `id` từ useParams (đã tự giải mã, không giải mã lần hai).
import { ArrowRight, CheckCircle2, ClipboardCheck, Info, XCircle } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { MASTERY_PATH, type Mistake } from '@shared/mastery'
import { MASTERY_UI_TEXT, masterySkillLabel } from '@shared/masteryUi'
import {
  BackLink,
  Badge,
  Button,
  Callout,
  Card,
  EmptyState,
  ErrorState,
  LoadingBlock,
  NotFoundState,
} from '@/components/ui'
import { api, toApiError, useApi } from '@/lib/api'
import { useApp, useLang } from '@/lib/store'
import { CheckQuestionView } from '../components/CheckQuestionView'
import { useOnlineRetry } from '../components/MasteryParts'

type ClearedState = 'checking' | 'cleared' | 'open' | 'unknown'

export default function ProgressRetryPage() {
  const { id = '' } = useParams()
  return <RetryRunner key={id} id={id} />
}

function RetryRunner({ id }: { id: string }) {
  const lang = useLang()
  const T = MASTERY_UI_TEXT[lang]
  const navigate = useNavigate()
  const toast = useApp((s) => s.toast)

  // Gọi đúng kênh journey:retry của GPT
  const query = useApi('journey:retry', id ? { id } : null, [id])
  useOnlineRetry(!!query.error, () => void query.reload())
  const quiz = query.data

  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [cleared, setCleared] = useState<ClearedState>('checking')
  const [nextMistake, setNextMistake] = useState<Mistake | null>(null)
  const doneHeadingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (done) {
      window.setTimeout(() => doneHeadingRef.current?.focus(), 0)
    }
  }, [done])

  const items = quiz?.items ?? []
  const item = items[index]
  const chosen = item && Object.prototype.hasOwnProperty.call(answers, item.id) ? answers[item.id] : undefined
  const isLast = index >= items.length - 1

  const finish = useCallback(async () => {
    setDone(true)
    setCleared('checking')
    try {
      const fresh = await api('journey:mastery', undefined)
      const stillOpen = fresh.mistakes.some((m) => m.id === id)
      setCleared(stillOpen ? 'open' : 'cleared')
      const next = fresh.mistakes.find((m) => m.id !== id && m.retry) ?? null
      setNextMistake(next)
    } catch {
      setCleared('unknown')
      setNextMistake(null)
    }
  }, [id])

  const onAnswer = useCallback(
    async (choice: number) => {
      if (!quiz || !item || chosen !== undefined || submitting) return
      if (choice < 0 || choice >= item.options.length) return
      setSubmitting(true)
      setSubmitError(null)
      try {
        // Gọi đúng kênh journey:retryAnswer của GPT (gọi lặp cùng run+item không ghi thêm)
        await api('journey:retryAnswer', {
          id: quiz.mistake.id,
          run: quiz.run,
          item: item.id,
          choice,
        })
        setAnswers((prev) => ({ ...prev, [item.id]: choice }))
      } catch (err) {
        const msg = toApiError(err).message
        setSubmitError(msg)
        toast({ kind: 'error', title: msg })
      } finally {
        setSubmitting(false)
      }
    },
    [quiz, item, chosen, submitting, toast],
  )

  const onNext = useCallback(() => {
    if (!item || chosen === undefined) return
    if (isLast) {
      void finish()
      return
    }
    setSubmitError(null)
    setIndex((i) => Math.min(items.length - 1, i + 1))
  }, [item, chosen, isLast, items.length, finish])

  if (!id) {
    return (
      <div data-testid="page-progress-retry" className="max-w-page-reading space-y-4">
        <NotFoundState
          to={MASTERY_PATH.mistakes}
          title={T.retryNotFoundTitle}
          body={T.retryNotFoundBody}
          backLabel={T.backToMistakes}
        />
      </div>
    )
  }

  if (query.loading && quiz === undefined) {
    return (
      <div data-testid="page-progress-retry" className="max-w-page-reading space-y-4">
        <BackLink to={MASTERY_PATH.mistakes} label={T.backToMistakes} />
        <LoadingBlock rows={4} />
      </div>
    )
  }

  if (query.error && quiz === undefined) {
    return (
      <div data-testid="page-progress-retry" className="max-w-page-reading space-y-4">
        <BackLink to={MASTERY_PATH.mistakes} label={T.backToMistakes} />
        <ErrorState error={query.error} onRetry={query.reload} backTo={MASTERY_PATH.mistakes} />
      </div>
    )
  }

  if (!quiz) {
    return (
      <div data-testid="page-progress-retry" className="max-w-page-reading space-y-4">
        <NotFoundState
          to={MASTERY_PATH.mistakes}
          title={T.retryNotFoundTitle}
          body={T.retryNotFoundBody}
          backLabel={T.backToMistakes}
        />
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <div data-testid="page-progress-retry" className="max-w-page-reading space-y-4">
        <BackLink to={MASTERY_PATH.mistakes} label={T.backToMistakes} />
        <EmptyState
          icon={<ClipboardCheck />}
          title={T.retryNoItemsTitle}
          body={T.retryNoItemsBody}
          action={
            <Button variant="primary" onClick={() => navigate(quiz.mistake.to ?? MASTERY_PATH.mistakes)}>
              {quiz.mistake.to ? T.relearnBtn : T.backToMistakes}
            </Button>
          }
        />
      </div>
    )
  }

  if (done) {
    const correctCount = items.filter((it) => answers[it.id] === it.answer).length
    const statusTitle =
      cleared === 'cleared'
        ? T.retryClearedTitle
        : cleared === 'open'
          ? T.retryStillOpenTitle
          : T.retryUnknownStatusTitle
    const statusBody =
      cleared === 'cleared' ? T.retryClearedBody : cleared === 'open' ? T.retryStillOpenBody : T.retryUnknownStatusBody
    const statusTone = cleared === 'cleared' ? 'success' : cleared === 'open' ? 'warning' : 'info'
    const StatusIcon = cleared === 'cleared' ? CheckCircle2 : cleared === 'open' ? XCircle : Info

    return (
      <div data-testid="page-progress-retry" className="max-w-page-reading space-y-6">
        <BackLink to={MASTERY_PATH.mistakes} label={T.backToMistakes} />

        <div data-testid="mastery-retry-done" className="space-y-5">
          <Callout
            tone={statusTone}
            icon={StatusIcon}
            title={
              <h1 ref={doneHeadingRef} tabIndex={-1} className="font-display text-title font-semibold outline-none">
                {statusTitle}
              </h1>
            }
          >
            <p className="text-body text-text">{statusBody}</p>
            <p className="text-body font-semibold text-muted tabular-nums">
              {T.retryDoneScore(correctCount, items.length)}
            </p>
          </Callout>

          <Card padding="sm">
            <div className="space-y-3">
              <p className="text-footnote font-semibold text-muted">{T.retryNextStepLabel}</p>
              <div className="flex flex-wrap items-center gap-2.5">
                {cleared === 'open' && quiz.mistake.to ? (
                  <Button
                    variant="primary"
                    size="lg"
                    icon={<ArrowRight className="size-4" />}
                    onClick={() => navigate(quiz.mistake.to!)}
                    data-testid="mastery-retry-next-action"
                  >
                    {T.relearnBtn}
                  </Button>
                ) : nextMistake ? (
                  <Button
                    variant="primary"
                    size="lg"
                    icon={<ArrowRight className="size-4" />}
                    onClick={() => navigate(MASTERY_PATH.retry(nextMistake.id))}
                    data-testid="mastery-retry-next-action"
                  >
                    {T.retryNextMistake}
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="lg"
                    icon={<ArrowRight className="size-4" />}
                    onClick={() => navigate(MASTERY_PATH.overview)}
                    data-testid="mastery-retry-next-action"
                  >
                    {T.retryBackProgress}
                  </Button>
                )}
                <Button variant="ghost" size="lg" onClick={() => navigate('/')}>
                  {T.backToToday}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </div>
    )
  }

  if (!item) return null

  return (
    <div data-testid="page-progress-retry" className="max-w-page-reading space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <BackLink to={MASTERY_PATH.mistakes} label={T.backToMistakes} />
        <Badge tone="neutral">{masterySkillLabel(quiz.mistake.skill, lang)}</Badge>
      </div>

      {quiz.mistake.prompt && (
        <Card padding="sm">
          <p className="text-caption font-semibold text-muted">{T.retryPromptLabel}</p>
          <p className="mt-1 text-body text-text [overflow-wrap:anywhere]">{quiz.mistake.prompt}</p>
        </Card>
      )}

      <CheckQuestionView
        item={item}
        index={index}
        total={items.length}
        chosen={chosen}
        submitting={submitting}
        submitError={submitError}
        onAnswer={(choice) => void onAnswer(choice)}
        onNext={onNext}
        nextLabel={isLast ? T.retryFinish : T.retryNext}
        progressLabel={T.retryStep(index + 1, items.length)}
        testIdPrefix="mastery-retry"
      />
    </div>
  )
}
