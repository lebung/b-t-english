// Trang Hôm nay (Tiếng Anh, Hướng A "Sân khấu"): lời chào gọn → thẻ sân khấu (chữ nền đặc trái, tranh cảnh phải,
// dải chặng ngang đáy) → nút "Sửa kế hoạch" (mở PlanList, đóng mặc định) → dải số liệu → vùng phụ ít viền.
import { AnimatePresence, motion } from 'framer-motion'
import { CalendarCheck2, ChevronDown, ChevronRight, Lightbulb, Map, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { PlanLesson } from '@shared/types'
import { MASTERY_PATH } from '@shared/mastery'
import { MASTERY_UI_TEXT } from '@shared/masteryUi'
import { NAMES } from '@shared/names'
import { splitPlanHeadline } from '@shared/planHeadline'
import type { SessionLeg, SessionMinutes } from '@shared/session'
import { sessionKindLabel, sessionStats, SESSION_UI_TEXT, withSessionParam } from '@shared/sessionUi'
import { pickStageScene } from '@shared/stageScene'
import { useDay } from '@shared/useDay'
import { StageCard, StatStrip, type StageCardProps, type StageLeg, type StageLink } from '@/components/learning'
import {
  Badge,
  Button,
  Card,
  CefrBadge,
  EmptyState,
  ErrorState,
  LoadingBlock,
  ProgressBar,
  Skeleton,
  StretchedButton,
  cx,
} from '@/components/ui'
import { useFormat, useL, useTx } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { displayPlanTitle, displayRoadmapText } from '@/lib/displayText'
import { usePrefersReducedMotion } from '@/lib/motion'
import { useSessionUi } from '@/lib/sessionContext'
import { useApp, useLang } from '@/lib/store'
import { levelTitleBi } from '@modules/game/renderer/lib/meta'
import type { DashboardData } from '../../contract'
import { TodayMistakeRow, useOnlineRetry } from '../components/MasteryParts'
import { PlanList } from '../components/PlanList'
import { SessionMinutesPicker } from '../components/SessionMinutesPicker'
import { WeeklyChart } from '../components/WeeklyChart'
import { listLessonSteps } from '../lessonSteps'
import { latestPartialLesson, pickTodayStep, type TodayTarget } from '../todayStep'
import { dayPartGreeting, moduleMeta } from '../shared'

type PartialInfo = Parameters<typeof pickTodayStep>[0]['partial']

// Bài giáo trình dở mới nhất trên máy, kèm tên và trạng thái xong lấy từ giáo trình (chỉ gọi khi có tiến độ bước)
function usePartialLesson(): PartialInfo {
  const [info, setInfo] = useState<PartialInfo>(null)
  useEffect(() => {
    const latest = latestPartialLesson(listLessonSteps())
    if (!latest) return
    let live = true
    api('journey:course', undefined)
      .then((course) => {
        for (const level of course.levels)
          for (const unit of level.units)
            for (const l of unit.lessons)
              if (l.id === latest.id) {
                if (live) setInfo({ id: l.id, title: l.title, completed: l.completed, state: latest.state })
                return
              }
      })
      .catch(() => {
        /* không đọc được giáo trình thì không mời làm tiếp */
      })
    return () => {
      live = false
    }
  }, [])
  return info
}

// Trang chủ Tiếng Anh: thẻ sân khấu, sửa kế hoạch, dải số liệu, 7 ngày qua, nhiệm vụ, kế hoạch 12 tuần, mẹo
export default function DashboardPage() {
  const L = useL()
  const lang = useLang()
  const tx = useTx()
  const fmt = useFormat()
  const navigate = useNavigate()
  const day = useDay()
  const reduceMotion = usePrefersReducedMotion()
  const profile = useApp((s) => s.profile)
  const game = useApp((s) => s.game)
  const settings = useApp((s) => s.settings)
  const dueCardsStore = useApp((s) => s.dueCards)
  const refreshGame = useApp((s) => s.refreshGame)
  const toast = useApp((s) => s.toast)

  const dash = useApi('journey:dashboard', undefined, [day])
  const quests = useApi('progress:quests', undefined)
  const stats = useApi('progress:stats', undefined)
  const partial = usePartialLesson()
  const sessionTick = useSessionUi((s) => s.sessionTick)
  const setActiveLeg = useSessionUi((s) => s.setActiveLeg)
  const clearActiveLeg = useSessionUi((s) => s.clearActiveLeg)
  const bumpSession = useSessionUi((s) => s.bumpSession)
  const [focusTick, setFocusTick] = useState(0)
  const [minutesBusy, setMinutesBusy] = useState(false)
  const [pendingId, setPendingId] = useState<number | null>(null)
  const [planOpen, setPlanOpen] = useState(false)

  // Gọi đúng kênh journey:session của GPT; không viết dữ liệu giả
  const sessionQuery = useApi('journey:session', undefined, [sessionTick, focusTick, game?.totalXp, day])
  const sessionData = sessionQuery.data
  const ST = SESSION_UI_TEXT[lang]

  // Gọi đúng kênh journey:mastery của GPT; hết lỗi thì tự ẩn mục Lỗi cần sửa lại
  const masteryQuery = useApi('journey:mastery', undefined, [sessionTick, focusTick, day])
  useOnlineRetry(!!masteryQuery.error, () => void masteryQuery.reload())
  const openMistakes = masteryQuery.data?.mistakes ?? []
  const MT = MASTERY_UI_TEXT[lang]

  // Tải lại buổi khi người học quay về cửa sổ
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
    setMinutesBusy(true)
    try {
      const next = await api('journey:sessionMinutes', { minutes })
      sessionQuery.setData(next)
      bumpSession()
      void dash.reload()
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    } finally {
      setMinutesBusy(false)
    }
  }

  const openSessionLeg = (leg: SessionLeg) => {
    if (leg.kind === 'check') {
      clearActiveLeg()
      navigate('/session/check')
      return
    }
    setActiveLeg({ key: leg.key, route: leg.route })
    navigate(withSessionParam(leg.route))
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps -- lấy lại giờ khi sang ngày mới
  const now = useMemo(() => new Date(), [day])
  const greeting = dayPartGreeting(now.getHours())
  const name = profile?.displayName?.trim()
  const dailyGoalXp = settings?.dailyGoalXp ?? 50
  const dueCards = dash.data?.dueCards ?? dueCardsStore

  const setStatus = async (id: number, status: PlanLesson['status']) => {
    setPendingId(id)
    try {
      const res = await api('journey:planStatus', { id, status })
      // chỉ đổi trạng thái được khi dashboard đã tải
      dash.setData((prev) => ({ ...(prev as DashboardData), plan: res.plan }))
      bumpSession()
      if (res.reward) {
        void refreshGame()
        void quests.reload()
        void stats.reload()
      }
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    } finally {
      setPendingId(null)
    }
  }

  const plan = dash.data?.plan
  const activeLessons = plan?.lessons.filter((l) => l.status !== 'skipped') ?? []
  const hasPlan = activeLessons.length > 0
  const step = dash.data ? pickTodayStep({ dash: { ...dash.data, dueCards }, partial, now }) : null

  // Lời và đường dẫn của từng loại việc (cùng lời cho thẻ chính và liên kết phụ)
  const go = (t: TodayTarget) => {
    switch (t.type) {
      case 'lesson':
        return navigate(`/journey/course/${encodeURIComponent(t.id)}`)
      case 'book':
        return navigate(t.route)
      case 'plan':
        return navigate(t.item.route)
      case 'assessment':
        return navigate('/assessment')
      case 'roadmap':
        return navigate('/journey?generate=1')
      case 'review':
        return navigate('/vocabulary/review')
      case 'course':
        return navigate('/journey/course')
    }
  }
  const linkLabel = (t: TodayTarget): string => {
    switch (t.type) {
      case 'lesson':
      case 'book':
        return L('Continue', 'Làm tiếp')
      case 'plan':
        return displayPlanTitle(t.item.title, lang)
      case 'assessment':
        return tx(NAMES.english.placement)
      case 'roadmap':
        return L('Create the 12-week plan', 'Tạo kế hoạch 12 tuần')
      case 'review':
        return L(`Review ${t.due} ${t.due === 1 ? 'card' : 'cards'}`, `Ôn ${t.due} thẻ`)
      case 'course':
        return L('Open the course', 'Mở giáo trình')
    }
  }

  // Giữ nguyên các ưu tiên có sẵn (bài đang dở, xếp lớp, thiết lập); còn lại dùng buổi học hôm nay
  const sessionCard = !!step && step.kind === 'plan' && !!sessionData && sessionData.legs.length > 0
  const sStats = sessionCard && sessionData ? sessionStats(sessionData) : null
  // Thẻ chính có thể là bài làm dở, nhưng dải chặng bên dưới vẫn là buổi học hôm nay
  const legStats = sessionData && sessionData.legs.length > 0 ? sessionStats(sessionData) : null
  const currentSessionLeg =
    sessionCard && sessionData && sessionData.current >= 0 ? (sessionData.legs[sessionData.current] ?? null) : null
  const sessionReviewInPlan =
    !!sessionData &&
    sessionData.legs.some((l) => l.status === 'todo' && (l.kind === 'review' || l.module === 'vocabulary'))

  const card: {
    links: StageLink[]
    backdrop: StageCardProps['backdrop']
    eyebrow?: string
    title: string
    why: string
    duration?: string
    action: string
    onAction: () => void
  } | null = (() => {
    if (!step) return null
    if (sessionCard && sessionData && sStats) {
      if (sStats.isDone) {
        const extraLinks: StageLink[] = []
        if (dueCards > 0 && !sessionReviewInPlan) {
          extraLinks.push({ label: ST.doneExtraReview(dueCards), onClick: () => navigate('/vocabulary/review') })
        } else {
          extraLinks.push({ label: ST.doneExtraLearn, onClick: () => navigate('/skills') })
        }
        return {
          links: extraLinks,
          backdrop: pickStageScene(sStats.allSkipped ? 'course' : 'plan-done', sStats.allSkipped ? 'course' : 'done'),
          eyebrow: ST.sessionTitle,
          title: sStats.allSkipped ? ST.skippedTitle : ST.doneTitle,
          why: sStats.allSkipped ? ST.skippedSub : ST.doneSub,
          action: ST.viewSummary,
          onAction: () => navigate('/session'),
        }
      }
      const curTitle = currentSessionLeg ? displayPlanTitle(currentSessionLeg.title, lang) : ST.sessionTitle
      const curArea = currentSessionLeg
        ? currentSessionLeg.module
          ? tx(moduleMeta(currentSessionLeg.module).label)
          : sessionKindLabel(currentSessionLeg.kind, lang)
        : ST.sessionTitle
      const extraLinks: StageLink[] =
        dueCards > 0 && !sessionReviewInPlan
          ? [
              {
                label: L(`Review ${dueCards} ${dueCards === 1 ? 'card' : 'cards'}`, `Ôn ${dueCards} thẻ cần ôn`),
                onClick: () => navigate('/vocabulary/review'),
              },
            ]
          : []
      return {
        links: extraLinks,
        backdrop: pickStageScene(
          currentSessionLeg?.module ?? currentSessionLeg?.kind ?? 'journey',
          currentSessionLeg?.contentRef ?? currentSessionLeg?.title ?? sessionData.date,
        ),
        title: sessionData.topic?.[lang] ?? curTitle,
        why: currentSessionLeg
          ? L(
              `${curArea} · ${sStats.totalCount - sStats.doneCount} steps left`,
              `${curArea} · còn ${sStats.totalCount - sStats.doneCount} chặng`,
            )
          : ST.sessionMeta(sessionData.minutesLeft),
        duration: L(`about ${sessionData.minutesLeft} min left`, `còn khoảng ${sessionData.minutesLeft} phút`),
        action: sStats.doneCount > 0 ? ST.continue : ST.start,
        onAction: () => navigate('/session'),
      }
    }
    const t = step.target
    const links: StageLink[] = step.links.map((l) => ({ label: linkLabel(l), onClick: () => go(l) }))
    const onAction = () => go(step.target)
    switch (t.type) {
      case 'lesson':
        return {
          links,
          backdrop: pickStageScene('journey', t.id),
          title: t.title,
          why: L(`Course lesson · ${t.done} steps done`, `Bài giáo trình · đã xong ${t.done} bước`),
          action: L('Continue', 'Làm tiếp'),
          onAction,
        }
      case 'book':
        return {
          links,
          backdrop: pickStageScene('book', t.title),
          title: t.title,
          why: L('The book you are reading', 'Sách bạn đang đọc'),
          action: L('Continue', 'Làm tiếp'),
          onAction,
        }
      case 'plan':
        return {
          links,
          backdrop: pickStageScene(t.item.module, t.item.contentRef ?? t.item.title),
          title: displayPlanTitle(t.item.title, lang),
          why: L(
            `${tx(moduleMeta(t.item.module).label)} · today's plan`,
            `${tx(moduleMeta(t.item.module).label)} · Kế hoạch hôm nay`,
          ),
          duration: L(`about ${t.item.estimatedMinutes} min`, `khoảng ${t.item.estimatedMinutes} phút`),
          action: L('Start', 'Bắt đầu'),
          onAction,
        }
      case 'assessment':
        return {
          links,
          backdrop: pickStageScene('assessment', 'placement'),
          title: tx(NAMES.english.placement),
          why: L(
            'An adaptive test that places every skill accurately',
            'Bài kiểm tra thích ứng xếp lớp chính xác từng kỹ năng',
          ),
          duration: L('about 15 min', 'khoảng 15 phút'),
          action: L('Start', 'Bắt đầu'),
          onAction,
        }
      case 'roadmap':
        return {
          links,
          backdrop: pickStageScene('roadmap', 'plan-12w'),
          title: L('Create your 12-week plan', 'Tạo kế hoạch 12 tuần'),
          why: L('12 weeks planned around your goals and interests', '12 tuần theo mục tiêu và sở thích của bạn'),
          action: L('Create', 'Tạo kế hoạch'),
          onAction,
        }
      case 'review':
        return {
          links,
          backdrop: pickStageScene('review', 'due-cards'),
          title: L(`Review ${t.due} ${t.due === 1 ? 'card' : 'cards'} due`, `Ôn ${t.due} thẻ cần ôn`),
          why: step.planDone
            ? L(
                "Today's plan is done – a quick review keeps words fresh",
                'Đã xong kế hoạch hôm nay – ôn nhanh để nhớ từ lâu',
              )
            : L('Spaced repetition keeps words in long-term memory', 'Ôn cách quãng giúp nhớ từ lâu dài'),
          action: L('Review now', 'Ôn ngay'),
          onAction,
        }
      case 'course':
        return {
          links,
          backdrop: pickStageScene(step.planDone ? 'plan-done' : 'course', step.planDone ? 'done' : 'course'),
          eyebrow: step.planDone ? L('Plan complete', 'Đã xong kế hoạch hôm nay') : undefined,
          title: step.planDone
            ? L('Extra practice now is pure bonus', 'Luyện thêm bây giờ là điểm cộng')
            : L('Pick a lesson from the course', 'Chọn một bài trong giáo trình'),
          why: L('Lessons follow your level', 'Bài học theo trình độ của bạn'),
          action: L('Open the course', 'Mở giáo trình'),
          onAction,
        }
    }
  })()

  // Các chặng của dải chặng: ưu tiên từ LearningSession (bỏ mục đã bỏ qua), dự phòng từ plan khi buổi chưa tải
  const legs: StageLeg[] = legStats
    ? legStats.activeLegs.map((leg, idx) => {
        const done = leg.status === 'done'
        const current = !done && currentSessionLeg?.key === leg.key
        return {
          id: leg.key,
          label: displayPlanTitle(leg.title, lang),
          minutes: leg.minutes,
          status: done ? 'done' : 'todo',
          current,
          onClick: () => openSessionLeg(leg),
          stepLabel: L(`Step ${idx + 1}`, `Chặng ${idx + 1}`),
          minutesLabel: L(`${leg.minutes} min`, `${leg.minutes} phút`),
          currentLabel: L('Next', 'Tiếp'),
          statusLabel: done ? L('done', 'đã xong') : current ? L('current', 'hiện tại') : L('to do', 'chưa xong'),
        }
      })
    : activeLessons.map((l, idx) => {
        const done = l.status === 'done'
        const current = !done && step?.kind === 'plan' && step.target.type === 'plan' && step.target.item.id === l.id
        return {
          id: String(l.id),
          label: displayPlanTitle(l.title, lang),
          minutes: l.estimatedMinutes,
          status: done ? 'done' : 'todo',
          current,
          onClick: () => navigate(l.route),
          stepLabel: L(`Step ${idx + 1}`, `Chặng ${idx + 1}`),
          minutesLabel: L(`${l.estimatedMinutes} min`, `${l.estimatedMinutes} phút`),
          currentLabel: L('Next', 'Tiếp'),
          statusLabel: done ? L('done', 'đã xong') : current ? L('current', 'hiện tại') : L('to do', 'chưa xong'),
        }
      })

  // Một câu dưới lời chào: nói về chuỗi ngày học
  const streakLine = game?.streak.activeToday
    ? L(
        `You studied today – your ${game.streak.current}-day streak is safe.`,
        `Hôm nay bạn đã học – chuỗi ${game.streak.current} ngày được giữ.`,
      )
    : (game?.streak.current ?? 0) > 0
      ? L(
          `Study today to keep your ${game?.streak.current}-day streak alive.`,
          `Học hôm nay để giữ chuỗi ${game?.streak.current} ngày nhé.`,
        )
      : L('A few focused minutes today is all it takes to start.', 'Chỉ cần vài phút tập trung hôm nay để bắt đầu.')

  const planSummary = legStats?.allSkipped
    ? undefined
    : legStats
      ? L(`${legStats.doneCount}/${legStats.totalCount} done`, `Đã xong ${legStats.doneCount}/${legStats.totalCount}`)
      : plan && hasPlan
        ? L(`${plan.doneCount}/${activeLessons.length} done`, `Đã xong ${plan.doneCount}/${activeLessons.length}`)
        : undefined
  const planMeta = legStats?.allSkipped
    ? undefined
    : legStats && sessionData
      ? L(`about ${sessionData.minutesLeft} min left`, `còn khoảng ${sessionData.minutesLeft} phút`)
      : plan && hasPlan
        ? L(`about ${plan.totalMinutes} min`, `khoảng ${plan.totalMinutes} phút`)
        : undefined

  return (
    <div data-testid="page-journey" className="space-y-6">
      {/* Lời chào gọn một dòng; ngày và câu về chuỗi ngày ở dòng phụ */}
      <header data-testid="journey-dashboard" className="space-y-1">
        <h1 className="font-display text-subtitle leading-tight font-semibold">
          {tx(greeting)}
          {name ? (
            <>
              , <span className="text-accent">{name}</span>
            </>
          ) : null}
        </h1>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-caption text-muted">
          <span>{fmt.date(now.toISOString(), { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          <span aria-hidden>·</span>
          <span>{streakLine}</span>
        </p>
      </header>

      <div className="space-y-2.5">
        {dash.error && !dash.data ? (
          <ErrorState error={dash.error} onRetry={dash.reload} />
        ) : card && step ? (
          <StageCard
            testId="en-next-step"
            kind={step.kind}
            eyebrow={card.eyebrow ?? L('Next up', 'Việc tiếp theo')}
            eyebrowCount={planSummary}
            eyebrowMeta={planMeta}
            topSlot={
              step.kind === 'plan' && sessionData ? (
                <SessionMinutesPicker
                  tone="stage"
                  value={sessionData.minutes}
                  onChange={(m) => void changeMinutes(m)}
                  disabled={minutesBusy}
                />
              ) : undefined
            }
            title={card.title}
            why={card.why}
            duration={card.duration}
            action={{ label: card.action, onClick: card.onAction, testId: 'en-next-step-action' }}
            links={card.links}
            backdrop={card.backdrop}
            legs={legs}
            legsLabel={L("Today's steps", 'Các chặng hôm nay')}
          />
        ) : (
          <Skeleton className="h-56 rounded-stage" />
        )}

        {/* Lỗi tải lại khi đã có dữ liệu cũ hoặc lỗi tải buổi học */}
        {dash.error && dash.data && <ErrorState error={dash.error} onRetry={dash.reload} compact />}
        {sessionQuery.error && <ErrorState error={sessionQuery.error} onRetry={sessionQuery.reload} compact />}

        {/* Bỏ lặp: danh sách Kế hoạch hôm nay đóng mặc định, mở qua nút "Sửa kế hoạch" */}
        {dash.data && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="ghost"
                size="sm"
                data-testid="plan-edit-toggle"
                aria-expanded={planOpen}
                aria-controls="dashboard-plan-editor"
                onClick={() => setPlanOpen((v) => !v)}
                className="-ml-2"
              >
                <span>{planOpen ? L('Hide plan', 'Ẩn kế hoạch') : L('Edit plan', 'Sửa kế hoạch')}</span>
                <ChevronDown
                  className={cx('size-4 transition-transform duration-200', planOpen && 'rotate-180')}
                  aria-hidden
                />
              </Button>
              {dash.data.roadmap?.weekTheme && (
                <Badge tone="accent" className="max-w-full truncate">
                  <CalendarCheck2 className="size-3" />
                  {L(`Week ${dash.data.roadmap.currentWeek}`, `Tuần ${dash.data.roadmap.currentWeek}`)} ·{' '}
                  {displayRoadmapText(dash.data.roadmap.weekTheme, lang)}
                </Badge>
              )}
            </div>

            <AnimatePresence initial={false}>
              {planOpen && (
                <motion.div
                  id="dashboard-plan-editor"
                  initial={reduceMotion ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={reduceMotion ? undefined : { opacity: 0, height: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 0.21, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="pt-2">
                    {plan && plan.lessons.length ? (
                      <PlanList
                        lessons={plan.lessons}
                        pendingId={pendingId}
                        onStatus={setStatus}
                        nextId={step?.kind === 'plan' && step.target.type === 'plan' ? step.target.item.id : null}
                      />
                    ) : (
                      <EmptyState
                        icon={<Sparkles />}
                        title={L('Nothing planned yet', 'Chưa có bài nào')}
                        body={L(
                          'Explore the course to pick something you enjoy.',
                          'Hãy mở giáo trình để chọn bài bạn thích.',
                        )}
                        action={
                          <Button onClick={() => navigate('/journey/course')}>
                            {L('Open course', 'Mở giáo trình')}
                          </Button>
                        }
                      />
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Lỗi cần sửa lại (GĐ7): tối đa 3 lỗi, ngay dưới thẻ buổi học; hết lỗi thì biến mất */}
      {masteryQuery.error && !masteryQuery.data && (
        <ErrorState error={masteryQuery.error} onRetry={masteryQuery.reload} compact />
      )}
      {openMistakes.length > 0 && (
        <section data-testid="today-mistakes" aria-labelledby="today-mistakes-heading">
          <Card padding="sm">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
              <h2 id="today-mistakes-heading" className="text-body-lg font-semibold">
                {MT.mistakesSectionTitle}
              </h2>
              {openMistakes.length > 3 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate(MASTERY_PATH.mistakes)}
                  data-testid="today-mistakes-all"
                >
                  {MT.seeAllCount(openMistakes.length)}
                </Button>
              )}
            </div>
            <ul className="divide-y divide-line">
              {openMistakes.slice(0, 3).map((m) => (
                <TodayMistakeRow key={m.id} mistake={m} />
              ))}
            </ul>
          </Card>
        </section>
      )}

      <StatStrip
        label={L('Your progress', 'Tiến độ của bạn')}
        testId="en-today-stats"
        items={[
          {
            label: L('XP today', 'XP hôm nay'),
            value: `${fmt.number(game?.todayXp ?? 0)}/${fmt.number(dailyGoalXp)}`,
          },
          {
            label: L(`Rank ${game?.level ?? 1}`, `Cấp ${game?.level ?? 1}`),
            value: game ? tx(levelTitleBi(game.levelTitle)) : L('Explorer', 'Nhà thám hiểm'),
            sub: game ? `${fmt.number(game.xpIntoLevel)}/${fmt.number(game.xpForNextLevel)} XP` : undefined,
          },
          ...(profile?.overallCefr
            ? [
                {
                  label: L('Level', 'Trình độ'),
                  value: <CefrBadge level={profile.overallCefr} />,
                  sub: (
                    <span className="flex items-center gap-1.5">
                      {L('target', 'mục tiêu')} <CefrBadge level={profile.targetCefr} />
                    </span>
                  ),
                },
              ]
            : []),
        ]}
      />

      {/* Vùng phụ ít viền, không thẻ lồng thẻ, cân hai cột khi đã đóng danh sách sửa kế hoạch */}
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <section className="relative" data-testid="dashboard-last7">
            <div className="mb-3 flex items-center justify-between gap-3 border-b border-line pb-2.5">
              <h2 className="text-body-lg font-semibold">
                {stats.data ? (
                  <StretchedButton onClick={() => navigate('/stats')}>{L('Last 7 days', '7 ngày qua')}</StretchedButton>
                ) : (
                  L('Last 7 days', '7 ngày qua')
                )}
              </h2>
              {stats.data && <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />}
            </div>
            {stats.data ? (
              <WeeklyChart days={stats.data.last7} goal={profile?.dailyMinutes ?? 20} />
            ) : stats.error ? (
              <ErrorState error={stats.error} onRetry={stats.reload} compact />
            ) : (
              <Skeleton className="h-36" />
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section className="relative" data-testid="en-today-quests">
            <div className="mb-3 flex items-center justify-between gap-3 border-b border-line pb-2.5">
              <h2 className="text-body-lg font-semibold">
                {quests.data ? (
                  <StretchedButton onClick={() => navigate('/game')}>
                    {L('Daily quests', 'Nhiệm vụ hằng ngày')}
                  </StretchedButton>
                ) : (
                  L('Daily quests', 'Nhiệm vụ hằng ngày')
                )}
              </h2>
              {quests.data && <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />}
            </div>
            {quests.data ? (
              (() => {
                const daily = quests.data.daily
                const doneQ = daily.filter((q) => q.completedAt !== null).length
                const xpLeft = daily.filter((q) => q.completedAt === null).reduce((n, q) => n + q.xpReward, 0)
                return daily.length ? (
                  <>
                    <p className="text-body tabular-nums">
                      {L(`${doneQ}/${daily.length} done`, `Đã xong ${doneQ}/${daily.length}`)}
                      {xpLeft > 0 && (
                        <span className="text-muted">
                          {' · '}
                          {L(`+${xpLeft} XP left`, `còn +${xpLeft} XP`)}
                        </span>
                      )}
                    </p>
                    <ProgressBar
                      value={doneQ}
                      max={daily.length}
                      className="mt-2.5"
                      tone={doneQ === daily.length ? 'success' : 'accent'}
                    />
                  </>
                ) : (
                  <p className="text-body text-muted">{L('No quests today.', 'Hôm nay chưa có nhiệm vụ.')}</p>
                )
              })()
            ) : quests.error ? (
              <ErrorState error={quests.error} onRetry={quests.reload} compact />
            ) : (
              <LoadingBlock rows={1} />
            )}
          </section>

          <section className="border-t border-line pt-4">
            <div className="mb-2 flex items-center gap-2 text-body font-semibold text-muted">
              <Lightbulb className="size-4 text-warning" aria-hidden />
              <h2>{L('Tip of the day', 'Mẹo hôm nay')}</h2>
            </div>
            {dash.data ? (
              <p className="text-body leading-relaxed">{tx(dash.data.tip)}</p>
            ) : (
              <Skeleton className="h-12" />
            )}
          </section>

          {dash.data?.roadmap && (
            <section className="relative">
              <div className="mb-3 flex items-center justify-between gap-3 border-b border-line pb-2.5">
                <h2 className="flex items-center gap-2 text-body-lg font-semibold">
                  <Map className="size-4 shrink-0 text-muted" aria-hidden />
                  <StretchedButton onClick={() => navigate('/journey')}>
                    {L('12-week plan', 'Kế hoạch 12 tuần')}
                  </StretchedButton>
                </h2>
                <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
              </div>
              {(() => {
                // Ước tính cả chặng (vd. 143 tuần) là dòng phụ, không đứng như độ dài kế hoạch (duyệt GĐ4)
                const r = dash.data.roadmap
                const head = splitPlanHeadline(r.headline, r.totalWeeks || 12, lang === 'en' ? 'en' : 'vi')
                return head.estimate ? (
                  <div className="text-caption text-muted" data-testid="dashboard-plan-estimate">
                    {head.estimate}
                  </div>
                ) : (
                  <div className="font-semibold">{displayRoadmapText(r.headline, lang)}</div>
                )
              })()}
              <ProgressBar
                value={Math.min(dash.data.roadmap.currentWeek, dash.data.roadmap.totalWeeks)}
                max={dash.data.roadmap.totalWeeks}
                className="mt-3"
              />
              <div className="mt-1.5 text-caption text-faint">
                {L(
                  `Week ${dash.data.roadmap.currentWeek} of ${dash.data.roadmap.totalWeeks}`,
                  `Tuần ${dash.data.roadmap.currentWeek}/${dash.data.roadmap.totalWeeks}`,
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
