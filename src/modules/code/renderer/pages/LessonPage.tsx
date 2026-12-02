// One Java lesson: a step at a time (explain → do → explain → do …), a step progress bar, a streak counter, and
// a summary with stars, XP and the lesson's English IT terms to save.
import { motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, BookmarkPlus, CheckCircle2, Coffee, Flame, Home, RotateCcw, Star } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, Card, ErrorState, LoadingBlock, ProgressBar, cx } from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { useApp } from '@/lib/store'
import { isPractice } from '../../shared/check'
import type { CodeLessonView, CompleteResult } from '../../shared/types'
import { canContinue, StepView, type StepCtx, type StepState } from '../components/Steps'
import { useJavaRuntime } from '../components/useRuntime'

function Summary({ view, result, onRetry }: { view: CodeLessonView; result: CompleteResult; onRetry: () => void }) {
  const L = useL()
  const navigate = useNavigate()
  const [saved, setSaved] = useState<{ saved: number; total: number } | null>(null)
  const [saving, setSaving] = useState(false)
  const stars = result.score >= 0.9 ? 3 : result.score >= 0.6 ? 2 : 1
  const save = async () => {
    setSaving(true)
    try {
      setSaved(await api('code:saveTerms', { lessonId: view.lesson.id }))
    } finally {
      setSaving(false)
    }
  }
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-4"
      data-testid="code-summary"
    >
      <Card className="text-center">
        <div className="mb-2 flex justify-center gap-1">
          {[0, 1, 2].map((i) => (
            <motion.div key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.15 * i + 0.1 }}>
              <Star className={cx('size-10', i < stars ? 'fill-warning text-warning' : 'text-faint')} />
            </motion.div>
          ))}
        </div>
        <h2 className="font-display text-2xl font-semibold">
          {view.lesson.project
            ? L('Project complete!', 'Hoàn thành dự án!')
            : L('Lesson complete!', 'Hoàn thành bài học!')}
        </h2>
        <p className="mt-1 text-muted">
          {L(
            `${Math.round(result.score * 100)}% right on the first try`,
            `${Math.round(result.score * 100)}% câu đúng ngay lần đầu`,
          )}
          {result.reward.xpGained > 0 && (
            <span className="ml-2 font-semibold text-accent">+{result.reward.xpGained} XP</span>
          )}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {result.next ? (
            <Button
              variant="primary"
              icon={<ArrowRight className="size-4" />}
              onClick={() => navigate(`/code/${result.next?.id}`)}
              data-testid="code-next-lesson"
            >
              {L('Next lesson', 'Bài tiếp theo')}
            </Button>
          ) : null}
          <Button icon={<RotateCcw className="size-4" />} onClick={onRetry}>
            {L('Practise again', 'Làm lại')}
          </Button>
          <Button variant="ghost" icon={<Home className="size-4" />} onClick={() => navigate('/code')}>
            {L('Course map', 'Về lộ trình')}
          </Button>
        </div>
      </Card>
      {view.lesson.terms.length > 0 && (
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">{L('English for IT in this lesson', 'Tiếng Anh chuyên ngành trong bài')}</h3>
            <Button
              size="sm"
              icon={<BookmarkPlus className="size-4" />}
              loading={saving}
              disabled={!!saved}
              onClick={() => void save()}
              data-testid="code-save-terms"
            >
              {saved
                ? L(`Saved ${saved.saved} new word(s)`, `Đã lưu ${saved.saved} từ mới`)
                : L('Save to my word bank', 'Lưu vào kho từ vựng')}
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {view.lesson.terms.map((t) => (
              <div key={t.en} className="rounded-lg bg-surface-2 px-3 py-2 text-sm">
                <span className="font-mono font-semibold">{t.en}</span> – {t.vi}
                {t.note && <div className="text-xs text-muted">{t.note}</div>}
              </div>
            ))}
          </div>
        </Card>
      )}
    </motion.div>
  )
}

export default function LessonPage() {
  const { id = '' } = useParams()
  const L = useL()
  const navigate = useNavigate()
  const pushReward = useApp((s) => s.pushReward)
  const refreshGame = useApp((s) => s.refreshGame)
  const { data, error, loading, reload } = useApi('code:lesson', { id }, [id])
  const rt = useJavaRuntime()
  const [round, setRound] = useState(0)
  const [index, setIndex] = useState(0)
  const [states, setStates] = useState<Record<string, StepState>>({})
  const [streak, setStreak] = useState(0)
  const [finishing, setFinishing] = useState(false)
  const [finishError, setFinishError] = useState<string | null>(null)
  const [result, setResult] = useState<CompleteResult | null>(null)
  const started = useRef(Date.now())
  const top = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setIndex(0)
    setStates({})
    setStreak(0)
    setResult(null)
    started.current = Date.now()
  }, [id, round])

  // Braces matter: newer Chromium returns a Promise from scrollIntoView, and React would call it as a cleanup.
  useEffect(() => {
    top.current?.scrollIntoView({ block: 'start' })
  }, [index])

  if (error) return <ErrorState error={error} onRetry={reload} />
  if (loading || !data) return <LoadingBlock rows={5} />

  const lesson = data.lesson
  const step = lesson.steps[index]
  if (!step) return null
  const practiceCount = lesson.steps.filter(isPractice).length
  const ctx: StepCtx = {
    lessonId: lesson.id,
    runtime: rt.status,
    aiAvailable: data.aiAvailable,
    streak,
    installJava: rt.install,
    refreshJava: rt.refresh,
  }

  const onState = (s: StepState) => {
    const prev = states[step.id]
    if (s.solved && !prev?.solved) setStreak((n) => (s.wrong === 0 && !s.revealed ? n + 1 : 0))
    else if (s.wrong > (prev?.wrong ?? 0)) setStreak(0)
    setStates((x) => ({ ...x, [step.id]: s }))
  }

  const finish = async () => {
    setFinishing(true)
    setFinishError(null)
    try {
      const res = await api('code:complete', {
        lessonId: lesson.id,
        durationSec: Math.round((Date.now() - started.current) / 1000),
        steps: lesson.steps.filter(isPractice).map((s) => {
          const st = states[s.id]
          return {
            stepId: s.id,
            solved: !!st?.solved,
            firstTry: !!st && st.solved && st.wrong === 0 && !st.revealed,
          }
        }),
      })
      setResult(res)
      if (res.reward.xpGained > 0) pushReward(res.reward)
      void refreshGame()
    } catch (e) {
      setFinishError(toApiError(e).message)
    } finally {
      setFinishing(false)
    }
  }

  const last = index === lesson.steps.length - 1
  const ok = canContinue(step, states[step.id])
  const solvedCount = lesson.steps.filter(
    (s) => isPractice(s) && (states[s.id]?.solved || states[s.id]?.revealed),
  ).length

  return (
    <div className="mx-auto max-w-3xl" ref={top} data-testid="page-code">
      <div className="mb-4 flex items-center gap-3">
        <Button variant="ghost" size="sm" icon={<ArrowLeft className="size-4" />} onClick={() => navigate('/code')}>
          {L('Course', 'Lộ trình')}
        </Button>
        <div className="min-w-0 flex-1">
          <div className="text-xs text-muted">
            <Coffee className="mr-1 inline size-3.5" />
            {L(`Chapter ${data.chapter.order}`, `Chương ${data.chapter.order}`)} · {L('Lesson', 'Bài')} {data.index + 1}
            /{data.count}
          </div>
          <h1 className="truncate font-display text-xl font-semibold">{lesson.title}</h1>
        </div>
        {streak >= 2 && !result && (
          <Badge tone="warning">
            <Flame className="size-3.5" /> {streak}
          </Badge>
        )}
      </div>

      {result ? (
        <Summary view={data} result={result} onRetry={() => setRound((r) => r + 1)} />
      ) : (
        <>
          <div className="mb-4 flex items-center gap-1.5" aria-label={L('Lesson progress', 'Tiến độ bài học')}>
            {lesson.steps.map((s, i) => (
              <div
                key={s.id}
                className={cx(
                  'h-1.5 flex-1 rounded-full transition-colors',
                  i < index || (i === index && ok && s.kind !== 'explain')
                    ? states[s.id]?.solved || s.kind === 'explain'
                      ? 'bg-success'
                      : 'bg-warning'
                    : i === index
                      ? 'bg-accent'
                      : 'bg-surface-3',
                )}
              />
            ))}
          </div>
          {index === 0 && (
            <Card className="mb-4 p-4">
              <div className="text-sm">
                <span className="font-medium">{L('Goal', 'Mục tiêu')}:</span> {lesson.summary}
              </div>
              <div className="mt-1 text-xs text-muted">
                {lesson.minutes} {L('min', 'phút')} · {practiceCount} {L('exercises', 'bài tập')} ·{' '}
                {L('Exam topic', 'Chủ đề thi')}: {lesson.objective}
              </div>
            </Card>
          )}
          <motion.div
            key={`${round}-${step.id}`}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.2 }}
          >
            <Card data-testid="code-step" data-kind={step.kind}>
              <StepView step={step} ctx={ctx} state={states[step.id]} onState={onState} />
            </Card>
          </motion.div>
          {finishError && <div className="mt-3 text-sm text-danger">{finishError}</div>}
          <div className="mt-4 flex items-center justify-between gap-3">
            <Button
              variant="ghost"
              icon={<ArrowLeft className="size-4" />}
              disabled={index === 0}
              onClick={() => setIndex(index - 1)}
            >
              {L('Back', 'Quay lại')}
            </Button>
            <span className="text-xs text-muted">
              <CheckCircle2 className="mr-1 inline size-3.5" />
              {solvedCount}/{practiceCount}
            </span>
            {last ? (
              <Button
                variant="primary"
                disabled={!ok}
                loading={finishing}
                onClick={() => void finish()}
                data-testid="code-finish"
              >
                {L('Finish lesson', 'Hoàn thành bài')}
              </Button>
            ) : (
              <Button
                variant="primary"
                icon={<ArrowRight className="size-4" />}
                disabled={!ok}
                onClick={() => setIndex(index + 1)}
                data-testid="code-next"
              >
                {L('Continue', 'Tiếp tục')}
              </Button>
            )}
          </div>
          {data.best !== null && index === 0 && (
            <div className="mt-3">
              <ProgressBar value={data.best} max={1} tone="success" />
              <div className="mt-1 text-xs text-muted">
                {L(`Best so far: ${Math.round(data.best * 100)}%`, `Kết quả tốt nhất: ${Math.round(data.best * 100)}%`)}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
