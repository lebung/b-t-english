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
import { sessionOf } from '../lib/en-path/session'
import { useSessionUi } from '../lib/sessionContext'
import { useApp } from '../store'
import { cx } from './ui'

export function SessionBar() {
  const location = useLocation()
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const lang = useApp((s) => s.lang)
  const mode = useApp((s) => s.mode)
  const activeLeg = useSessionUi((s) => s.activeLeg)
  const setActiveLeg = useSessionUi((s) => s.setActiveLeg)
  const clearActiveLeg = useSessionUi((s) => s.clearActiveLeg)
  const T = SESSION_UI_TEXT[lang]

  const excluded = mode !== 'english' || isSessionExcludedPath(location.pathname)
  const fromParam = hasSessionParam(location.search)
  const matchesStored = !!activeLeg && legMatchesPath(location.pathname, activeLeg.route)
  const shouldTrack = !excluded && (fromParam || matchesStored)

  // Rời khỏi chặng sang trang khác (không khớp): xóa đánh dấu để lần sau mở trực tiếp không hiện thanh nhầm
  useEffect(() => {
    if (activeLeg && !fromParam && !matchesStored) {
      clearActiveLeg()
    }
  }, [activeLeg, fromParam, matchesStored, clearActiveLeg])

  // Gọi đúng hàm sessionOf của GPT; không viết bản thay thế hay dữ liệu giả
  const session = useMemo(() => (cache && shouldTrack ? sessionOf(cache, new Date()) : null), [cache, shouldTrack])
  const matched = useMemo(
    () => (shouldTrack ? findMatchingSessionLeg(session, location.pathname) : null),
    [shouldTrack, session, location.pathname],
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
        <button
          type="button"
          onClick={() => navigate('/session')}
          data-testid="session-bar-back"
          className="inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-control px-2 text-footnote font-semibold text-text active:bg-surface-2"
        >
          <ArrowLeft className="size-4 shrink-0 text-muted" aria-hidden />
          {done && <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden />}
          <span className="truncate tabular-nums">{T.barLabel(stepNumber, stepTotal)}</span>
        </button>

        {done ? (
          <button
            type="button"
            onClick={goNext}
            data-testid="session-bar-next"
            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-control border border-accent/40 bg-accent/10 px-3 text-footnote font-semibold text-accent active:bg-accent/20"
          >
            <span>{nextLeg ? T.barNext : T.barSummary}</span>
            <ArrowRight className="size-4 shrink-0" aria-hidden />
          </button>
        ) : (
          <span className="hidden truncate pr-2 text-caption text-muted min-[360px]:inline">
            {displayPlanTitle(leg.title, lang)}
          </span>
        )}
      </div>
    </div>
  )
}
