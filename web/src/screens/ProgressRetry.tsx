// Màn /progress/retry/:id (điện thoại): dùng lại CheckQuestionView của Kiểm tra nhanh.
// Đọc `id` từ useParams (đã tự giải mã, không giải mã lần hai). Xong thì nói rõ lỗi đã gỡ hay chưa và một việc nên làm tiếp.
import { ArrowRight, CheckCircle2, ClipboardCheck, XCircle } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { MASTERY_PATH, type Mistake } from '@shared/mastery'
import { MASTERY_UI_TEXT, masterySkillLabel } from '@shared/masteryUi'
import { CheckQuestionView } from '../components/CheckQuestionView'
import {
  ActionBar,
  Button,
  Card,
  Chip,
  cx,
  Empty,
  ErrorState,
  LinkButton,
  LoadingState,
  NotFoundState,
} from '../components/ui'
import { phoneRoute } from '../lib/routes'
import { useMasteryEngine } from '../lib/useMastery'
import { useApp } from '../store'

export default function ProgressRetry() {
  const { id = '' } = useParams()
  return <RetryRunner key={id} id={id} />
}

function RetryRunner({ id }: { id: string }) {
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const lang = useApp((s) => s.lang)
  const commit = useApp((s) => s.commit)
  const T = MASTERY_UI_TEXT[lang]
  const { engine, failed, retry } = useMasteryEngine()

  // Giữ ổn định bộ câu trong suốt lượt làm để khi trả lời gỡ lỗi không bị biến mất giữa chừng
  const quiz = useMemo(() => {
    if (!cache || !engine || !id) return undefined
    return engine.retryOf(cache, id, new Date())
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tạo bộ câu một lần cho lượt này
  }, [engine, id])

  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [done, setDone] = useState(false)
  const [resultInfo, setResultInfo] = useState<{ cleared: boolean; nextMistake: Mistake | null } | null>(null)
  const doneHeadingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (done) {
      window.setTimeout(() => doneHeadingRef.current?.focus(), 0)
    }
  }, [done])

  if (failed && !engine) {
    return (
      <div data-testid="page-progress-retry" className="pb-6">
        <ErrorState title={T.loadErrorTitle} message={T.loadErrorOffline} onRetry={retry} retryLabel={T.retryLoadBtn} />
      </div>
    )
  }

  if (!engine || !cache) {
    return (
      <div data-testid="page-progress-retry" className="pb-6">
        <LoadingState cards={2} label={T.loadingLabel} />
      </div>
    )
  }

  if (!quiz) {
    return (
      <div data-testid="page-progress-retry" className="pb-6">
        <NotFoundState
          title={T.retryNotFoundTitle}
          message={T.retryNotFoundBody}
          backTo={MASTERY_PATH.mistakes}
          backLabel={T.backToMistakes}
        />
      </div>
    )
  }

  const items = quiz.items
  if (items.length === 0) {
    return (
      <div data-testid="page-progress-retry" className="pb-6">
        <Empty
          icon={<ClipboardCheck className="size-8" />}
          title={T.retryNoItemsTitle}
          description={T.retryNoItemsBody}
          primary={
            <LinkButton
              to={quiz.mistake.to ? phoneRoute(quiz.mistake.to) : MASTERY_PATH.mistakes}
              variant="primary"
              size="lg"
            >
              {quiz.mistake.to ? T.relearnBtn : T.backToMistakes}
            </LinkButton>
          }
        />
      </div>
    )
  }

  if (done) {
    const correctCount = items.filter((it) => answers[it.id] === it.answer).length
    const cleared = resultInfo?.cleared ?? false
    const nextMistake = resultInfo?.nextMistake ?? null

    return (
      <div data-testid="page-progress-retry" className="space-y-4 pb-6">
        <div
          data-testid="mastery-retry-done"
          className={cx(
            'flex gap-3 rounded-card border p-4',
            cleared ? 'border-success/40 bg-success/10' : 'border-warning/40 bg-warning/10',
          )}
        >
          {cleared ? (
            <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-success" aria-hidden />
          ) : (
            <XCircle className="mt-0.5 size-6 shrink-0 text-warning" aria-hidden />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <h2
              ref={doneHeadingRef}
              tabIndex={-1}
              className="font-display text-title leading-tight font-semibold outline-none"
            >
              {cleared ? T.retryClearedTitle : T.retryStillOpenTitle}
            </h2>
            <p className="text-body text-text">{cleared ? T.retryClearedBody : T.retryStillOpenBody}</p>
            <p className="text-body font-semibold text-muted tabular-nums">
              {T.retryDoneScore(correctCount, items.length)}
            </p>
          </div>
        </div>

        <Card padding="sm">
          <div className="space-y-2">
            <p className="text-footnote font-semibold text-muted">{T.retryNextStepLabel}</p>
            <Button variant="ghost" className="w-full" onClick={() => navigate('/')}>
              {T.backToToday}
            </Button>
          </div>
        </Card>

        <ActionBar>
          {!cleared && quiz.mistake.to ? (
            <LinkButton
              to={phoneRoute(quiz.mistake.to)}
              variant="primary"
              size="lg"
              className="flex-1"
              icon={<ArrowRight className="size-4" />}
              data-testid="mastery-retry-next-action"
            >
              {T.relearnBtn}
            </LinkButton>
          ) : nextMistake ? (
            <LinkButton
              to={MASTERY_PATH.retry(nextMistake.id)}
              variant="primary"
              size="lg"
              className="flex-1"
              icon={<ArrowRight className="size-4" />}
              data-testid="mastery-retry-next-action"
            >
              {T.retryNextMistake}
            </LinkButton>
          ) : (
            <LinkButton
              to={MASTERY_PATH.overview}
              variant="primary"
              size="lg"
              className="flex-1"
              icon={<ArrowRight className="size-4" />}
              data-testid="mastery-retry-next-action"
            >
              {T.retryBackProgress}
            </LinkButton>
          )}
        </ActionBar>
      </div>
    )
  }

  const item = items[index]
  if (!item) return null
  const chosen = Object.prototype.hasOwnProperty.call(answers, item.id) ? answers[item.id] : undefined
  const isLast = index >= items.length - 1

  const onAnswer = (choice: number) => {
    if (chosen !== undefined) return
    const rows = engine.retryAnswerRows(useApp.getState().cache, quiz.mistake.id, quiz.run, item.id, choice, new Date())
    if (rows.length) commit(rows)
    setAnswers((prev) => ({ ...prev, [item.id]: choice }))
  }

  const onNext = () => {
    if (chosen === undefined) return
    if (isLast) {
      const fresh = engine.masteryOf(useApp.getState().cache, new Date())
      const stillOpen = fresh.mistakes.some((m) => m.id === quiz.mistake.id)
      const next = fresh.mistakes.find((m) => m.id !== quiz.mistake.id && m.retry) ?? null
      setResultInfo({ cleared: !stillOpen, nextMistake: next })
      setDone(true)
      return
    }
    setIndex((i) => Math.min(items.length - 1, i + 1))
  }

  return (
    <div data-testid="page-progress-retry" className="space-y-4 pb-4">
      {quiz.mistake.prompt && (
        <Card padding="sm">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-caption font-semibold text-muted">{T.retryPromptLabel}</span>
            <Chip tone="neutral">{masterySkillLabel(quiz.mistake.skill, lang)}</Chip>
          </div>
          <p className="mt-1 text-body text-text [overflow-wrap:anywhere]">{quiz.mistake.prompt}</p>
        </Card>
      )}

      <CheckQuestionView
        item={item}
        index={index}
        total={items.length}
        chosen={chosen}
        onAnswer={onAnswer}
        onNext={onNext}
        nextLabel={isLast ? T.retryFinish : T.retryNext}
        progressLabel={T.retryStep(index + 1, items.length)}
        testIdPrefix="mastery-retry"
      />
    </div>
  )
}
