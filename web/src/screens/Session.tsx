// Màn /session trên điện thoại: đường chặng theo bản mẫu b-duong-hoc.html, chọn 10/20/40 phút,
// chặng hiện tại mở rộng kèm tranh cảnh rõ nét, bắt đầu hoặc bỏ qua chặng; xong buổi hiện tổng kết ngắn (không pháo giấy).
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
import { lazy, Suspense, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { displayPlanTitle } from '@core/roadmap'
import type { SessionLeg, SessionLegKind, SessionMinutes } from '@shared/session'
import { sessionCheckStats, sessionKindLabel, sessionStats, SESSION_UI_TEXT, withSessionParam } from '@shared/sessionUi'
import { pickStageScene } from '@shared/stageScene'
import { useDay } from '@shared/useDay'
import { useOnline } from '@shared/useOnline'
import { StatStrip } from '../components/NextStep'
import { SessionMinutesPicker } from '../components/SessionMinutesPicker'
import { Button, Card, cx, Empty, LoadingState } from '../components/ui'
import { sessionCheckOf, sessionMinutesRows, sessionOf, sessionSkipRows } from '../lib/en-path/session'
import { useSessionUi } from '../lib/sessionContext'
import { buildDeck, countDue } from '../lib/review'
import { useApp } from '../store'
import type { Backdrop } from './en/stories/Backdrop'

const LazyBackdrop = lazy(() =>
  import('./en/stories/Backdrop').then(
    (m) => ({ default: m.Backdrop }),
    () => ({ default: (() => null) as unknown as typeof Backdrop }),
  ),
)

const KIND_ICON: Record<SessionLegKind, typeof Layers> = {
  review: Layers,
  input: Headphones,
  output: Mic,
  check: ClipboardCheck,
}

export default function Session() {
  const navigate = useNavigate()
  const day = useDay()
  const cache = useApp((s) => s.cache)
  const lang = useApp((s) => s.lang)
  const commit = useApp((s) => s.commit)
  const online = useOnline()
  const setActiveLeg = useSessionUi((s) => s.setActiveLeg)
  const clearActiveLeg = useSessionUi((s) => s.clearActiveLeg)
  const T = SESSION_UI_TEXT[lang]

  const data = useMemo(() => {
    if (!cache || !day) return null
    const now = new Date()
    const session = sessionOf(cache, now)
    const hasCheckLeg = session.legs.some((l) => l.kind === 'check')
    const check = session.current === -1 && hasCheckLeg ? sessionCheckOf(cache, now) : null
    const due = countDue(buildDeck(cache, now), now)
    return { session, check, hasCheckLeg, due }
  }, [cache, day])

  if (!data) return <LoadingState cards={2} />

  const { session, check, hasCheckLeg, due } = data
  const stats = sessionStats(session)
  const checkStats = sessionCheckStats(check)
  const totalInSession = session.legs.reduce((sum, l) => sum + (l.status === 'skipped' ? 0 : l.minutes), 0)

  const changeMinutes = (minutes: SessionMinutes) => {
    const rows = sessionMinutesRows(useApp.getState().cache, minutes, new Date())
    if (rows.length) commit(rows)
  }

  const skipLeg = (key: string) => {
    const rows = sessionSkipRows(useApp.getState().cache, key, new Date())
    if (rows.length) commit(rows)
  }

  const openLeg = (leg: SessionLeg) => {
    if (leg.kind === 'check') {
      clearActiveLeg()
      navigate('/session/check')
      return
    }
    // Mở lại chặng đã bỏ qua thì chặng về chưa học, làm xong mới được ghi nhận
    if (leg.status === 'skipped') {
      const rows = sessionSkipRows(useApp.getState().cache, leg.key, new Date(), true)
      if (rows.length) commit(rows)
    }
    setActiveLeg({ key: leg.key, route: leg.route })
    navigate(withSessionParam(leg.route))
  }

  return (
    <div data-testid="session-page" className="space-y-4 pb-6">
      <header className="space-y-2.5">
        <div className="space-y-0.5">
          <p className="text-footnote font-semibold text-muted tabular-nums">
            {stats.allSkipped ? T.statusSkipped : T.leftBudget(session.minutesLeft)} ·{' '}
            {T.totalBudget(totalInSession, session.minutes)}
          </p>
          <h2 className="font-display text-title leading-tight font-semibold [overflow-wrap:anywhere]">
            {stats.isDone ? T.summaryTitle : (session.topic?.[lang] ?? T.sessionTitle)}
          </h2>
        </div>

        <SessionMinutesPicker value={session.minutes} onChange={changeMinutes} tone="surface" />

        {!online && (
          <div
            role="status"
            data-testid="session-offline"
            className="flex items-start gap-2 rounded-control bg-surface-2 px-3 py-2.5 text-body text-muted"
          >
            <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{T.offlineNote}</span>
          </div>
        )}
      </header>

      {session.legs.length === 0 ? (
        <Empty
          icon={<Sparkles className="size-8" />}
          title={T.emptyTitle}
          description={T.emptyBody}
          primary={
            session.minutes < 40 ? (
              <Button variant="primary" size="lg" onClick={() => changeMinutes(40)}>
                {T.minutesOpt(40)}
              </Button>
            ) : (
              <Button variant="primary" size="lg" onClick={() => navigate('/journey/course')}>
                {lang === 'en' ? 'Open course' : 'Mở giáo trình'}
              </Button>
            )
          }
        />
      ) : stats.isDone ? (
        <section data-testid="session-summary" className="space-y-4">
          <div className={cx('space-y-1.5', !stats.allSkipped && 'border-b border-line pb-3')}>
            <div className={cx('flex items-center gap-2', stats.allSkipped ? 'text-muted' : 'text-success')}>
              {stats.allSkipped ? (
                <SkipForward className="size-5 shrink-0" aria-hidden />
              ) : (
                <CheckCircle2 className="size-5 shrink-0" aria-hidden />
              )}
              <span className="text-body-lg font-semibold">{stats.allSkipped ? T.skippedTitle : T.doneTitle}</span>
            </div>
            <p className="text-body text-muted">{stats.allSkipped ? T.skippedSub : T.doneSub}</p>
          </div>

          {!stats.allSkipped && (
            <StatStrip
              items={[
                { label: T.summaryLegs, value: `${stats.doneCount}/${stats.totalCount}` },
                { label: T.summaryMinutes, value: T.minutesOpt(stats.doneMinutes) },
                ...(hasCheckLeg && checkStats.answered > 0
                  ? [{ label: T.summaryCheck, value: `${checkStats.correct}/${checkStats.total}` }]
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
                <li key={leg.key} className="flex items-center gap-3 py-2.5">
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
                    <div className="flex flex-wrap items-center gap-x-1.5 text-caption text-muted">
                      <Icon className="size-3.5 shrink-0" aria-hidden />
                      <span>{sessionKindLabel(leg.kind, lang)}</span>
                      <span aria-hidden>·</span>
                      <span>{done ? T.statusDone : skipped ? T.statusSkipped : T.statusTodo}</span>
                    </div>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => openLeg(leg)}>
                    {T.reopenLeg}
                  </Button>
                </li>
              )
            })}
          </ol>

          <div className="space-y-2 pt-1">
            <p className="text-footnote font-semibold text-muted">{T.summaryNext}</p>
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              icon={<ArrowRight className="size-4" />}
              onClick={() => navigate(due > 0 ? '/review' : '/learn')}
              data-testid="session-summary-next"
            >
              {due > 0 ? T.doneExtraReview(due) : T.doneExtraLearn}
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => navigate('/')}>
              {T.summaryBackHome}
            </Button>
          </div>
        </section>
      ) : (
        <ol aria-label={T.sessionTitle} className="relative space-y-2.5" data-testid="session-path">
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
                className="relative pl-10"
              >
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className={cx(
                      'absolute left-[13px] bottom-[-14px] w-0.5',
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
                      ? 'top-3.5 border-accent bg-accent text-accent-ink ring-4 ring-accent/15'
                      : done
                        ? 'top-2.5 border-success bg-success/15 text-success'
                        : 'top-2.5 border-line-strong bg-surface text-muted',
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
                  <Card padding="none" className="overflow-hidden">
                    <div className="relative h-28 w-full overflow-hidden bg-stage-2" aria-hidden="true">
                      <Suspense fallback={null}>
                        <LazyBackdrop backdrop={scene} still />
                      </Suspense>
                    </div>
                    <div className="space-y-3 p-4">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-footnote font-semibold text-accent">
                        <span className="size-2 rounded-full bg-warm" aria-hidden />
                        <span>{sessionKindLabel(leg.kind, lang)}</span>
                        <span aria-hidden>·</span>
                        <span className="inline-flex items-center gap-1 text-muted tabular-nums">
                          <Clock className="size-3.5" aria-hidden />
                          {T.minutesOpt(leg.minutes)}
                        </span>
                        <span className="sr-only">({T.statusCurrent})</span>
                      </div>

                      <h3 className="font-display text-subtitle leading-snug font-semibold [overflow-wrap:anywhere]">
                        {title}
                      </h3>

                      <div className="flex flex-col gap-2">
                        <Button
                          variant="primary"
                          size="lg"
                          className="w-full"
                          icon={<ArrowRight className="size-4" />}
                          onClick={() => openLeg(leg)}
                          data-testid="session-start-leg"
                        >
                          {T.startLeg}
                        </Button>
                        <Button
                          variant="ghost"
                          className="w-full"
                          icon={<SkipForward className="size-4" />}
                          onClick={() => skipLeg(leg.key)}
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
                    onClick={() => openLeg(leg)}
                    className={cx(
                      'flex min-h-12 w-full items-center justify-between gap-2.5 rounded-control border px-3 py-2 text-left transition-colors active:bg-surface-2',
                      done || skipped ? 'border-line bg-surface-2/40 text-muted' : 'border-line bg-surface text-text',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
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
