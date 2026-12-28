// Thanh buổi học mỏng đặt một lần ở khung chung (Shell): chỉ hiện khi bài mở từ buổi và đường dẫn khớp chặng.
// Tuyệt đối không hiện ở thi thử IELTS, xếp lớp, onboarding, ISTQB, Lập trình.
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { LearningSession } from '@shared/session'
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
import { api, toApiError } from '../../lib/api'
import { displayPlanTitle } from '../../lib/displayText'
import { modeEntry } from '../../lib/modes'
import { useSessionUi } from '../../lib/sessionContext'
import { useApp, useLang } from '../../lib/store'
import { Button, cx } from '../ui'

export function SessionBar() {
  const location = useLocation()
  const navigate = useNavigate()
  const day = useDay()
  const lang = useLang()
  const T = SESSION_UI_TEXT[lang]
  const mode = useApp((s) => modeEntry(s.settings?.appMode).id)
  const gameXp = useApp((s) => s.game?.totalXp ?? 0)
  const activeLeg = useSessionUi((s) => s.activeLeg)
  const sessionTick = useSessionUi((s) => s.sessionTick)
  const setActiveLeg = useSessionUi((s) => s.setActiveLeg)
  const clearActiveLeg = useSessionUi((s) => s.clearActiveLeg)

  const excluded = mode !== 'english' || isSessionExcludedPath(location.pathname)
  const fromParam = hasSessionParam(location.search)
  const matchesStored = !!activeLeg && legMatchesPath(location.pathname, activeLeg.route, location.search)
  const shouldTrack = !excluded && (fromParam || matchesStored)

  const [session, setSession] = useState<LearningSession | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [focusTick, setFocusTick] = useState(0)

  // Rời khỏi chặng sang trang khác (không khớp): xóa đánh dấu để lần sau mở trực tiếp không hiện thanh nhầm
  useEffect(() => {
    if (activeLeg && !fromParam && !matchesStored) {
      clearActiveLeg()
    }
  }, [activeLeg, fromParam, matchesStored, clearActiveLeg])

  // Tải lại buổi khi quay lại cửa sổ (ví dụ vừa học xong một bước)
  useEffect(() => {
    if (!shouldTrack) return
    const bump = () => {
      if (document.visibilityState === 'visible') setFocusTick((n) => n + 1)
    }
    window.addEventListener('focus', bump)
    document.addEventListener('visibilitychange', bump)
    // Bài xong mà không thêm XP (học lại, đã đủ trần) vẫn phải cập nhật chặng
    const offs = window.lq ? [window.lq.on('reward', bump), window.lq.on('data-changed', bump)] : []
    return () => {
      for (const off of offs) off()
      window.removeEventListener('focus', bump)
      document.removeEventListener('visibilitychange', bump)
    }
  }, [shouldTrack])

  // Gọi đúng kênh journey:session của GPT; không ghi dữ liệu giả
  useEffect(() => {
    if (!shouldTrack) return
    let alive = true
    api('journey:session', undefined)
      .then((res) => {
        if (!alive) return
        setSession(res)
        setError(null)
      })
      .catch((err) => {
        if (!alive) return
        setError(toApiError(err).message)
      })
    return () => {
      alive = false
    }
  }, [shouldTrack, location.pathname, sessionTick, focusTick, gameXp, day])

  if (!shouldTrack) return null

  const matched = findMatchingSessionLeg(session, location.pathname, location.search)
  if (!matched && !error) return null

  const backToSession = () => {
    navigate('/session')
  }

  if (error && !matched) {
    return (
      <div
        role="region"
        aria-label={T.sessionTitle}
        data-testid="session-bar"
        className="shrink-0 border-b border-line bg-surface"
      >
        <div className="mx-auto flex min-h-11 w-full max-w-6xl items-center justify-between gap-3 px-6 py-1.5 max-[900px]:px-4">
          <span className="truncate text-caption text-danger">{error}</span>
          <Button size="sm" variant="ghost" onClick={backToSession} data-testid="session-bar-back">
            {T.barBack}
          </Button>
        </div>
      </div>
    )
  }

  if (!matched) return null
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
        'shrink-0 border-b transition-colors',
        done ? 'border-success/30 bg-success/10' : 'border-line bg-surface',
      )}
    >
      <div className="mx-auto flex min-h-11 w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-6 py-1.5 max-[900px]:px-4">
        <div className="flex min-w-0 items-center gap-2.5 text-body">
          <Button
            size="sm"
            variant="ghost"
            icon={<ArrowLeft className="size-4" />}
            onClick={backToSession}
            data-testid="session-bar-back"
          >
            {T.barBack}
          </Button>
          <span className="h-4 w-px bg-line-strong" aria-hidden />
          <span className="flex min-w-0 items-center gap-2 font-semibold text-text">
            {done && <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden />}
            <span className="shrink-0 tabular-nums">{T.barLabel(stepNumber, stepTotal)}</span>
            {done && <span className="hidden text-caption font-medium text-success sm:inline">({T.barDoneTag})</span>}
          </span>
        </div>

        {done ? (
          <Button
            size="sm"
            variant="secondary"
            icon={<ArrowRight className="size-4" />}
            onClick={goNext}
            data-testid="session-bar-next"
            className="border-accent/40 text-accent hover:bg-accent/10"
          >
            {nextLeg ? T.barNext : T.barSummary}
          </Button>
        ) : (
          <span className="hidden truncate text-caption text-muted sm:inline">{displayPlanTitle(leg.title, lang)}</span>
        )}
      </div>
    </div>
  )
}
