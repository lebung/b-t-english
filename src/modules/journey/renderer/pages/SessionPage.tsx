// Màn /session (máy tính): đường chặng theo bản mẫu b-duong-hoc.html, chọn 10/20/40 phút,
// chặng hiện tại mở rộng kèm tranh cảnh, bắt đầu hoặc bỏ qua chặng; xong buổi hiện tổng kết ngắn (không pháo giấy).
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Headphones,
  Layers,
  Mic,
  SkipForward,
  Sparkles,
  WifiOff,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { SessionLeg, SessionLegKind, SessionMinutes } from '@shared/session'
import { sessionCheckStats, sessionKindLabel, sessionStats, SESSION_UI_TEXT, withSessionParam } from '@shared/sessionUi'
import { pickStageScene } from '@shared/stageScene'
import { useDay } from '@shared/useDay'
import { useOnline } from '@shared/useOnline'
import { StatStrip } from '@/components/learning'
import { Backdrop } from '@/components/scene/Backdrop'
import { BackLink, Button, Card, EmptyState, ErrorState, LoadingBlock, cx } from '@/components/ui'
import { useFormat, useL } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { displayPlanTitle } from '@/lib/displayText'
import { useSessionUi } from '@/lib/sessionContext'
import { useApp, useLang } from '@/lib/store'
import { SessionMinutesPicker } from '../components/SessionMinutesPicker'

const KIND_ICON: Record<SessionLegKind, typeof Layers> = {
  review: Layers,
  input: Headphones,
  output: Mic,
  check: ClipboardCheck,
}

export default function SessionPage() {
  const L = useL()
  const lang = useLang()
  const T = SESSION_UI_TEXT[lang]
  const fmt = useFormat()
  const navigate = useNavigate()
  const day = useDay()
  const online = useOnline()
  const toast = useApp((s) => s.toast)
  const dueCards = useApp((s) => s.dueCards)
  const gameXp = useApp((s) => s.game?.totalXp ?? 0)
  const sessionTick = useSessionUi((s) => s.sessionTick)
  const setActiveLeg = useSessionUi((s) => s.setActiveLeg)
  const clearActiveLeg = useSessionUi((s) => s.clearActiveLeg)
  const bumpSession = useSessionUi((s) => s.bumpSession)

  const [focusTick, setFocusTick] = useState(0)
  const [busy, setBusy] = useState<'minutes' | string | null>(null)

  // Gọi đúng kênh journey:session của GPT
  const sessionQuery = useApi('journey:session', undefined, [sessionTick, focusTick, gameXp, day])
  const session = sessionQuery.data
  const hasCheckLeg = !!session?.legs.some((l) => l.kind === 'check')
  const isDone = session?.current === -1

  // Tải kết quả phần kiểm tra khi buổi xong và có chặng kiểm tra
  const checkQuery = useApi('journey:sessionCheck', isDone && hasCheckLeg ? undefined : null, [
    isDone,
    hasCheckLeg,
    sessionTick,
    focusTick,
  ])

  // Quay lại từ bài học hoặc đổi tab thì tải lại buổi học
  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState === 'visible') setFocusTick((n) => n + 1)
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [])

  const changeMinutes = async (minutes: SessionMinutes) => {
    setBusy('minutes')
    try {
      const next = await api('journey:sessionMinutes', { minutes })
      sessionQuery.setData(next)
      bumpSession()
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    } finally {
      setBusy(null)
    }
  }

  const skipLeg = async (key: string) => {
    setBusy(key)
    try {
      const next = await api('journey:sessionSkip', { key })
      sessionQuery.setData(next)
      bumpSession()
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    } finally {
      setBusy(null)
    }
  }

  const openLeg = async (leg: SessionLeg) => {
    if (leg.kind === 'check') {
      clearActiveLeg()
      navigate('/session/check')
      return
    }
    // Mở lại chặng đã bỏ qua thì chặng về chưa học, làm xong mới được ghi nhận
    if (leg.status === 'skipped') {
      try {
        await api('journey:sessionSkip', { key: leg.key, undo: true })
        bumpSession()
      } catch (err) {
        toast({ kind: 'error', title: toApiError(err).message })
        return
      }
    }
    setActiveLeg({ key: leg.key, route: leg.route })
    navigate(withSessionParam(leg.route))
  }

  if (sessionQuery.loading && !session) {
    return (
      <div data-testid="session-page" className="max-w-4xl space-y-4">
        <BackLink to="/" label={L('Today', 'Hôm nay')} />
        <LoadingBlock rows={4} />
      </div>
    )
  }

  if (sessionQuery.error && !session) {
    return (
      <div data-testid="session-page" className="max-w-4xl space-y-4">
        <BackLink to="/" label={L('Today', 'Hôm nay')} />
        <ErrorState error={sessionQuery.error} onRetry={sessionQuery.reload} />
      </div>
    )
  }

  if (!session) return null

  const stats = sessionStats(session)
  const checkStats = sessionCheckStats(hasCheckLeg ? (checkQuery.data ?? null) : null)
  const totalInSession = session.legs.reduce((sum, l) => sum + (l.status === 'skipped' ? 0 : l.minutes), 0)
  const dateLabel = fmt.date(session.date, { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div data-testid="session-page" className="max-w-4xl space-y-6">
      <div className="space-y-4">
        <BackLink to="/" label={L('Today', 'Hôm nay')} />

        <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0 space-y-1">
            <p className="flex flex-wrap items-center gap-2 text-footnote font-semibold text-muted">
              <span>{dateLabel}</span>
              <span aria-hidden>·</span>
              <span className="tabular-nums">
                {stats.allSkipped ? T.statusSkipped : T.leftBudget(session.minutesLeft)}
              </span>
            </p>
            <h1 className="font-display text-title leading-tight font-semibold [overflow-wrap:anywhere]">
              {stats.isDone ? T.summaryTitle : (session.topic?.[lang] ?? T.sessionTitle)}
            </h1>
            {!stats.isDone && session.topic && <p className="text-body text-muted">{T.sessionTitle}</p>}
          </div>

          <div className="flex shrink-0 flex-col items-start gap-1.5 md:items-end">
            <SessionMinutesPicker
              value={session.minutes}
              onChange={(m) => void changeMinutes(m)}
              disabled={busy !== null}
              tone="surface"
            />
            <span className="text-caption font-medium text-muted tabular-nums">
              {T.totalBudget(totalInSession, session.minutes)}
            </span>
          </div>
        </header>

        {!online && (
          <div
            role="status"
            data-testid="session-offline"
            className="flex items-start gap-2.5 rounded-control bg-surface-2 px-4 py-3 text-body text-muted"
          >
            <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{T.offlineNote}</span>
          </div>
        )}

        {sessionQuery.error && <ErrorState error={sessionQuery.error} onRetry={sessionQuery.reload} compact />}
      </div>

      {session.legs.length === 0 ? (
        <EmptyState
          icon={<Sparkles />}
          title={T.emptyTitle}
          body={T.emptyBody}
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              {session.minutes < 40 && (
                <Button variant="primary" disabled={busy !== null} onClick={() => void changeMinutes(40)}>
                  {T.minutesOpt(40)}
                </Button>
              )}
              <Button
                variant={session.minutes < 40 ? 'secondary' : 'primary'}
                onClick={() => navigate('/journey/course')}
              >
                {L('Open course', 'Mở giáo trình')}
              </Button>
            </div>
          }
        />
      ) : stats.isDone ? (
        <section data-testid="session-summary" className="space-y-6">
          <div className={cx('space-y-2', !stats.allSkipped && 'border-b border-line pb-5')}>
            <div className={cx('flex items-center gap-2', stats.allSkipped ? 'text-muted' : 'text-success')}>
              {stats.allSkipped ? (
                <SkipForward className="size-5 shrink-0" aria-hidden />
              ) : (
                <CheckCircle2 className="size-5 shrink-0" aria-hidden />
              )}
              <span className="text-body-lg font-semibold">{stats.allSkipped ? T.skippedTitle : T.doneTitle}</span>
            </div>
            <p className="max-w-xl text-body text-muted">{stats.allSkipped ? T.skippedSub : T.doneSub}</p>
          </div>

          {!stats.allSkipped && (
            <StatStrip
              label={T.summaryTitle}
              items={[
                {
                  label: T.summaryLegs,
                  value: `${stats.doneCount}/${stats.totalCount}`,
                },
                {
                  label: T.summaryMinutes,
                  value: T.minutesOpt(stats.doneMinutes),
                },
                ...(hasCheckLeg && checkStats.answered > 0
                  ? [
                      {
                        label: T.summaryCheck,
                        value: `${checkStats.correct}/${checkStats.total}`,
                      },
                    ]
                  : []),
              ]}
            />
          )}

          <ol className="divide-y divide-line border-t border-b border-line">
            {session.legs.map((leg) => {
              const done = leg.status === 'done'
              const skipped = leg.status === 'skipped'
              const Icon = KIND_ICON[leg.kind]
              return (
                <li key={leg.key} className="flex items-center gap-3 py-3">
                  <span
                    className={cx(
                      'inline-flex size-7 shrink-0 items-center justify-center rounded-full',
                      done ? 'bg-success/15 text-success' : 'bg-surface-2 text-muted',
                    )}
                    aria-hidden
                  >
                    {done ? <Check className="size-4" strokeWidth={2.5} /> : <SkipForward className="size-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className={cx('text-body font-semibold', skipped && 'text-muted line-through')}>
                      {displayPlanTitle(leg.title, lang)}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 text-caption text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Icon className="size-3.5" aria-hidden />
                        {sessionKindLabel(leg.kind, lang)}
                      </span>
                      <span aria-hidden>·</span>
                      <span>{done ? T.statusDone : skipped ? T.statusSkipped : T.statusTodo}</span>
                      <span aria-hidden>·</span>
                      <span className="tabular-nums">{T.minutesOpt(leg.minutes)}</span>
                    </div>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => void openLeg(leg)}>
                    {T.reopenLeg}
                  </Button>
                </li>
              )
            })}
          </ol>

          <div className="space-y-2 pt-1">
            <p className="text-footnote font-semibold text-muted">{T.summaryNext}</p>
            <div className="flex flex-wrap items-center gap-3">
              {dueCards > 0 ? (
                <Button
                  variant="primary"
                  size="lg"
                  icon={<ArrowRight className="size-4" />}
                  onClick={() => navigate('/vocabulary/review')}
                  data-testid="session-summary-next"
                >
                  {T.doneExtraReview(dueCards)}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="lg"
                  icon={<ArrowRight className="size-4" />}
                  onClick={() => navigate('/skills')}
                  data-testid="session-summary-next"
                >
                  {T.doneExtraLearn}
                </Button>
              )}
              <Button variant="ghost" size="lg" onClick={() => navigate('/')}>
                {T.summaryBackHome}
              </Button>
            </div>
          </div>
        </section>
      ) : (
        <ol aria-label={T.sessionTitle} className="relative space-y-3" data-testid="session-path">
          {session.legs.map((leg, idx) => {
            const isCurrent = idx === session.current
            const done = leg.status === 'done'
            const skipped = leg.status === 'skipped'
            const isLast = idx === session.legs.length - 1
            const Icon = KIND_ICON[leg.kind]
            const scene = pickStageScene(leg.module ?? leg.kind, leg.contentRef ?? leg.key)
            const title = displayPlanTitle(leg.title, lang)

            return (
              <li
                key={leg.key}
                data-testid={`session-leg-${leg.key}`}
                data-status={isCurrent ? 'current' : leg.status}
                aria-current={isCurrent ? 'step' : undefined}
                className="relative pl-11"
              >
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className={cx(
                      'absolute left-[13px] bottom-[-18px] w-0.5',
                      isCurrent ? 'top-10' : 'top-8',
                      done ? 'bg-success/50' : 'bg-line-strong',
                    )}
                  />
                )}

                <span
                  aria-hidden="true"
                  className={cx(
                    'absolute left-0 flex size-7 items-center justify-center rounded-full border-2 text-caption font-semibold tabular-nums',
                    isCurrent
                      ? 'top-4 border-accent bg-accent text-accent-ink ring-4 ring-accent/15'
                      : done
                        ? 'top-3 border-success bg-success/15 text-success'
                        : skipped
                          ? 'top-3 border-line-strong bg-surface-2 text-muted'
                          : 'top-3 border-line-strong bg-surface text-muted',
                  )}
                >
                  {done ? (
                    <Check className="size-4" strokeWidth={2.5} />
                  ) : skipped ? (
                    <SkipForward className="size-3.5" />
                  ) : (
                    idx + 1
                  )}
                </span>

                {isCurrent ? (
                  <Card
                    padding="none"
                    className="overflow-hidden lg:grid lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]"
                  >
                    <div className="relative h-32 bg-stage-2 lg:order-2 lg:h-auto lg:min-h-[210px]" aria-hidden="true">
                      <Backdrop backdrop={scene} still />
                    </div>
                    <div className="flex min-w-0 flex-col justify-center gap-3 p-5 lg:order-1 lg:p-6">
                      <div className="flex flex-wrap items-center gap-2 text-footnote font-semibold text-accent">
                        <span className="size-2 rounded-full bg-warm" aria-hidden />
                        <span>{sessionKindLabel(leg.kind, lang)}</span>
                        <span aria-hidden>·</span>
                        <span className="inline-flex items-center gap-1 text-muted tabular-nums">
                          <Clock className="size-3.5" aria-hidden />
                          {T.minutesOpt(leg.minutes)}
                        </span>
                        <span className="sr-only">({T.statusCurrent})</span>
                      </div>

                      <h2 className="font-display text-subtitle leading-snug font-semibold [overflow-wrap:anywhere]">
                        {title}
                      </h2>

                      <div className="mt-1 flex flex-wrap items-center gap-2.5">
                        <Button
                          variant="primary"
                          size="lg"
                          icon={<ArrowRight className="size-4" />}
                          disabled={busy !== null}
                          onClick={() => void openLeg(leg)}
                          data-testid="session-start-leg"
                        >
                          {T.startLeg}
                        </Button>
                        <Button
                          variant="ghost"
                          size="md"
                          icon={<SkipForward className="size-4" />}
                          loading={busy === leg.key}
                          disabled={busy !== null && busy !== leg.key}
                          onClick={() => void skipLeg(leg.key)}
                          data-testid="session-skip-leg"
                        >
                          {T.skipLeg}
                        </Button>
                      </div>
                    </div>
                  </Card>
                ) : (
                  <button
                    type="button"
                    onClick={() => void openLeg(leg)}
                    className={cx(
                      'flex min-h-13 w-full items-center justify-between gap-3 rounded-control border px-4 py-2.5 text-left transition-colors',
                      done
                        ? 'border-line bg-surface/60 text-muted hover:bg-surface-2'
                        : skipped
                          ? 'border-line bg-surface-2/40 text-muted hover:bg-surface-2'
                          : 'border-line bg-surface text-text hover:border-line-strong hover:bg-surface-2',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon className="size-4 shrink-0 text-muted" aria-hidden />
                      <span className="min-w-0">
                        <span
                          className={cx(
                            'block truncate text-body font-semibold',
                            (done || skipped) && 'line-through decoration-faint',
                          )}
                        >
                          {title}
                        </span>
                        <span className="block text-caption text-muted">
                          {sessionKindLabel(leg.kind, lang)} ·{' '}
                          {done ? T.statusDone : skipped ? T.statusSkipped : T.statusTodo}
                        </span>
                      </span>
                    </span>
                    <span className="shrink-0 text-caption font-medium text-muted tabular-nums">
                      {T.minutesOpt(leg.minutes)}
                    </span>
                  </button>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
