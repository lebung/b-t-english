// Thanh buổi học mỏng đặt một lần ở khung chung (Shell): chỉ hiện khi bài mở từ buổi và đường dẫn khớp chặng.
// Không hiện ở thi thử IELTS, xếp lớp, onboarding, ISTQB, Lập trình.
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { displayPlanTitle } from '@core/roadmap'
import {
  findMatchingSessionLeg,
  findNextSessionLeg,
  hasSessionParam,
  isSessionExcludedPath,
  legMatchesPath,
  SESSION_UI_TEXT,
  withSessionParam,
} from '@shared/sessionUi'
import { useDay } from '@shared/useDay'
import { useSessionEngine } from '../lib/en-path/sessionLoader'
import { useSessionUi } from '../lib/sessionContext'
import { useApp } from '../store'
import { Button, cx } from './ui'

export function SessionBar() {
  const location = useLocation()
  const navigate = useNavigate()
  const day = useDay()
  const cache = useApp((s) => s.cache)
  const lang = useApp((s) => s.lang)
  const mode = useApp((s) => s.mode)
  const activeLeg = useSessionUi((s) => s.activeLeg)
  const setActiveLeg = useSessionUi((s) => s.setActiveLeg)
  const clearActiveLeg = useSessionUi((s) => s.clearActiveLeg)
  const T = SESSION_UI_TEXT[lang]

  const excluded = mode !== 'english' || isSessionExcludedPath(location.pathname)
  const fromParam = hasSessionParam(location.search)
  const matchesStored = !!activeLeg && legMatchesPath(location.pathname, activeLeg.route, location.search)
  const shouldTrack = !excluded && (fromParam || matchesStored)

  // Rời khỏi chặng sang trang khác (không khớp): xóa đánh dấu để lần sau mở trực tiếp không hiện thanh nhầm
  useEffect(() => {
    if (activeLeg && !fromParam && !matchesStored) {
      clearActiveLeg()
    }
  }, [activeLeg, fromParam, matchesStored, clearActiveLeg])

  // Khung chung mở là tải sẵn luật buổi học, để ghi bài làm và mở màn Hôm nay không phải chờ
  const { engine } = useSessionEngine(mode === 'english')
  const session = useMemo(
    () => (cache && day && engine && shouldTrack ? engine.sessionOf(cache, new Date()) : null),
    [cache, day, engine, shouldTrack],
  )
  const matched = useMemo(
    () => (shouldTrack ? findMatchingSessionLeg(session, location.pathname, location.search) : null),
    [shouldTrack, session, location.pathname, location.search],
  )

  if (!shouldTrack || !matched) return null

  const { leg, stepNumber, stepTotal } = matched
  const done = leg.status === 'done'
  const nextLeg = findNextSessionLeg(session, leg.key)

  const goNext = () => {
    if (!nextLeg) {
      clearActiveLeg()
      navigate('/session')
      return
    }
    if (nextLeg.kind === 'check') {
      clearActiveLeg()
      navigate('/session/check')
      return
    }
    setActiveLeg({ key: nextLeg.key, route: nextLeg.route })
    navigate(withSessionParam(nextLeg.route))
  }

  return (
    <div
      role="region"
      aria-label={T.sessionTitle}
      data-testid="session-bar"
      data-status={leg.status}
      className={cx(
        'shrink-0 border-b px-2 py-1 transition-colors',
        done ? 'border-success/30 bg-success/10' : 'border-line bg-surface',
      )}
    >
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <Button
          size="sm"
          variant="ghost"
          icon={<ArrowLeft className="size-4 text-muted" />}
          onClick={() => navigate('/session')}
          data-testid="session-bar-back"
        >
          {done && <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden />}
          <span className="tabular-nums">{T.barLabel(stepNumber, stepTotal)}</span>
        </Button>

        {done ? (
          <Button size="sm" icon={<ArrowRight className="size-4" />} onClick={goNext} data-testid="session-bar-next">
            {nextLeg ? T.barNext : T.barSummary}
          </Button>
        ) : (
          <span className="hidden truncate pr-2 text-caption text-muted min-[360px]:inline">
            {displayPlanTitle(leg.title, lang)}
          </span>
        )}
      </div>
    </div>
  )
}
