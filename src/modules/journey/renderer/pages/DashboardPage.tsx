// Trang Hôm nay (Tiếng Anh, PLAN UX 4.2): lời chào → Việc tiếp theo (NextStepCard; có bài dở thì chính thẻ này là
// "Làm tiếp") → dải số liệu → Kế hoạch hôm nay ngay dưới, cột phải là nhiệm vụ, tuần này, kế hoạch 12 tuần, mẹo.
// Lưới kỹ năng chỉ còn ở Hành trình; ôn thẻ chỉ nhắc một lần (mục kế hoạch hoặc liên kết của thẻ Việc tiếp theo).
import {
  BookOpen,
  CalendarCheck2,
  ChevronRight,
  Compass,
  GraduationCap,
  Layers,
  Lightbulb,
  Map,
  Sparkles,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { PlanLesson } from '@shared/types'
import { NAMES } from '@shared/names'
import { NextStepCard, StatStrip, type NextStepLink } from '@/components/learning'
import {
  Badge,
  Button,
  Card,
  CefrBadge,
  EmptyState,
  ErrorState,
  LoadingBlock,
  PageHeader,
  ProgressBar,
  ProgressRing,
  Skeleton,
} from '@/components/ui'
import { useFormat, useL, useTx } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { useApp, useLang } from '@/lib/store'
import { displayPlanTitle, displayRoadmapText } from '@/lib/displayText'
import { splitPlanHeadline } from '@shared/planHeadline'
import { levelTitleBi } from '@modules/game/renderer/lib/meta'
import type { DashboardData } from '../../contract'
import { PlanList } from '../components/PlanList'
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

// Trang chủ Tiếng Anh: việc tiếp theo, kế hoạch hôm nay, nhiệm vụ, tuần này
export default function DashboardPage() {
  const L = useL()
  const lang = useLang()
  const tx = useTx()
  const fmt = useFormat()
  const navigate = useNavigate()
  const profile = useApp((s) => s.profile)
  const game = useApp((s) => s.game)
  const settings = useApp((s) => s.settings)
  const dueCardsStore = useApp((s) => s.dueCards)
  const refreshGame = useApp((s) => s.refreshGame)
  const toast = useApp((s) => s.toast)

  const dash = useApi('journey:dashboard', undefined)
  const quests = useApi('progress:quests', undefined)
  const stats = useApi('progress:stats', undefined)
  const partial = usePartialLesson()
  const [pendingId, setPendingId] = useState<number | null>(null)

  const now = useMemo(() => new Date(), [])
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
  const planPct = activeLessons.length ? (plan?.doneCount ?? 0) / activeLessons.length : 0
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
        return L(`Review ${t.due} cards`, `Ôn ${t.due} thẻ`)
      case 'course':
        return L('Open the course', 'Mở giáo trình')
    }
  }
  const card = (() => {
    if (!step) return null
    const t = step.target
    const links: NextStepLink[] = step.links.map((l) => ({ label: linkLabel(l), onClick: () => go(l) }))
    const base = { kind: step.kind, links, testId: 'en-next-step' as const }
    switch (t.type) {
      case 'lesson':
        return {
          ...base,
          icon: <GraduationCap />,
          title: t.title,
          why: L(`Course lesson · ${t.done} steps done`, `Bài giáo trình · đã xong ${t.done} bước`),
          action: L('Continue', 'Làm tiếp'),
        }
      case 'book':
        return {
          ...base,
          icon: <BookOpen />,
          title: t.title,
          why: L('The book you are reading', 'Sách bạn đang đọc'),
          action: L('Continue', 'Làm tiếp'),
        }
      case 'plan': {
        const Icon = moduleMeta(t.item.module).icon
        return {
          ...base,
          icon: <Icon />,
          title: displayPlanTitle(t.item.title, lang),
          why: L(
            `${tx(moduleMeta(t.item.module).label)} · today's plan`,
            `${tx(moduleMeta(t.item.module).label)} · Kế hoạch hôm nay`,
          ),
          duration: L(`about ${t.item.estimatedMinutes} min`, `khoảng ${t.item.estimatedMinutes} phút`),
          action: L('Start', 'Bắt đầu'),
        }
      }
      case 'assessment':
        return {
          ...base,
          icon: <Compass />,
          title: tx(NAMES.english.placement),
          why: L(
            'An adaptive test that places every skill accurately',
            'Bài kiểm tra thích ứng xếp lớp chính xác từng kỹ năng',
          ),
          duration: L('about 15 min', 'khoảng 15 phút'),
          action: L('Start', 'Bắt đầu'),
        }
      case 'roadmap':
        return {
          ...base,
          icon: <Map />,
          title: L('Create your 12-week plan', 'Tạo kế hoạch 12 tuần'),
          why: L('12 weeks planned around your goals and interests', '12 tuần theo mục tiêu và sở thích của bạn'),
          action: L('Create', 'Tạo kế hoạch'),
        }
      case 'review':
        return {
          ...base,
          icon: <Layers />,
          title: L(`Review ${t.due} cards due`, `Ôn ${t.due} thẻ cần ôn`),
          why: step.planDone
            ? L(
                "Today's plan is done – a quick review keeps words fresh",
                'Đã xong kế hoạch hôm nay – ôn nhanh để nhớ từ lâu',
              )
            : L('Spaced repetition keeps words in long-term memory', 'Ôn cách quãng giúp nhớ từ lâu dài'),
          action: L('Review now', 'Ôn ngay'),
        }
      case 'course':
        return {
          ...base,
          icon: <Sparkles />,
          eyebrow: step.planDone ? L('Plan complete', 'Đã xong kế hoạch hôm nay') : undefined,
          title: step.planDone
            ? L('Extra practice now is pure bonus', 'Luyện thêm bây giờ là điểm cộng')
            : L('Pick a lesson from the course', 'Chọn một bài trong giáo trình'),
          why: L('Lessons follow your level', 'Bài học theo trình độ của bạn'),
          action: L('Open the course', 'Mở giáo trình'),
        }
    }
  })()

  // Một câu dưới lời chào: nói về chuỗi ngày học (không nói "đã học xong" khi kế hoạch còn việc)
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

  return (
    <div data-testid="page-journey" className="space-y-6">
      <div data-testid="journey-dashboard">
        <PageHeader
          className="mb-0"
          meta={fmt.date(now.toISOString(), { weekday: 'long', day: 'numeric', month: 'long' })}
          title={
            <>
              {tx(greeting)}
              {name ? (
                <>
                  , <span className="text-accent">{name}</span>
                </>
              ) : null}
            </>
          }
          subtitle={streakLine}
        />
      </div>

      {dash.error && !dash.data ? null : card ? (
        <NextStepCard
          {...card}
          action={{ label: card.action, onClick: () => step && go(step.target), testId: 'en-next-step-action' }}
        />
      ) : (
        <Skeleton className="h-24 rounded-card" />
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
            label: L(`Level ${game?.level ?? 1}`, `Cấp ${game?.level ?? 1}`),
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

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <ProgressRing value={planPct} size={48} stroke={5}>
                  <span className="text-caption">{Math.round(planPct * 100)}%</span>
                </ProgressRing>
                <div>
                  <h2 className="font-display text-subtitle font-semibold">{L("Today's plan", 'Kế hoạch hôm nay')}</h2>
                  <p className="text-caption text-muted">
                    {plan
                      ? L(
                          `${plan.doneCount}/${activeLessons.length} done · about ${plan.totalMinutes} min`,
                          `Đã xong ${plan.doneCount}/${activeLessons.length} · khoảng ${plan.totalMinutes} phút`,
                        )
                      : L('Preparing…', 'Đang chuẩn bị…')}
                  </p>
                </div>
              </div>
              {dash.data?.roadmap?.weekTheme && (
                <Badge tone="accent" className="max-w-full truncate">
                  <CalendarCheck2 className="size-3" />
                  {L(`Week ${dash.data.roadmap.currentWeek}`, `Tuần ${dash.data.roadmap.currentWeek}`)} ·{' '}
                  {displayRoadmapText(dash.data.roadmap.weekTheme, lang)}
                </Badge>
              )}
            </div>
            {dash.loading && !dash.data ? (
              <LoadingBlock rows={4} />
            ) : dash.error ? (
              <ErrorState error={dash.error} onRetry={dash.reload} />
            ) : plan && plan.lessons.length ? (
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
                body={L('Explore the course to pick something you enjoy.', 'Hãy mở giáo trình để chọn bài bạn thích.')}
                action={
                  <Button onClick={() => navigate('/journey/course')}>{L('Open course', 'Mở giáo trình')}</Button>
                }
              />
            )}
          </Card>

          <Card>
            <div className="mb-3 flex items-center gap-2 text-body font-semibold text-muted">
              <Lightbulb className="size-4 text-warning" /> {L('Tip of the day', 'Mẹo hôm nay')}
            </div>
            {dash.data ? (
              <p className="text-body leading-relaxed">{tx(dash.data.tip)}</p>
            ) : (
              <Skeleton className="h-12" />
            )}
          </Card>
        </div>

        <div className="space-y-6">
          {/* Nhiệm vụ hằng ngày gọn một khối (chi tiết ở Phiêu lưu): việc từng nhiệm vụ đã nằm trong kế hoạch,
              nhắc lại ở đây là nhắc hai lần (ôn thẻ) */}
          <Card data-testid="en-today-quests" onClick={quests.data ? () => navigate('/game') : undefined}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-body font-semibold text-muted">{L('Daily quests', 'Nhiệm vụ hằng ngày')}</h2>
              {quests.data && <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />}
            </div>
            {quests.data ? (
              (() => {
                const daily = quests.data.daily
                const doneQ = daily.filter((q) => q.completedAt !== null).length
                const xpLeft = daily.filter((q) => q.completedAt === null).reduce((n, q) => n + q.xpReward, 0)
                return daily.length ? (
                  <>
                    <p className="mt-2 text-body tabular-nums">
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
                      className="mt-2"
                      tone={doneQ === daily.length ? 'success' : 'accent'}
                    />
                  </>
                ) : (
                  <p className="mt-2 text-body text-muted">{L('No quests today.', 'Hôm nay chưa có nhiệm vụ.')}</p>
                )
              })()
            ) : quests.error ? (
              <ErrorState error={quests.error} onRetry={quests.reload} compact />
            ) : (
              <LoadingBlock rows={1} />
            )}
          </Card>

          {/* Nhãn thời gian đúng với dữ liệu (7 ngày gần nhất); số chi tiết ở Tiến độ › Thống kê (PLAN 4.3) */}
          <Card interactive onClick={() => navigate('/stats')} data-testid="dashboard-last7">
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 className="text-body font-semibold text-muted">{L('Last 7 days', '7 ngày qua')}</h2>
              <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
            </div>
            {stats.data ? (
              <WeeklyChart days={stats.data.last7} goal={profile?.dailyMinutes ?? 20} />
            ) : stats.error ? (
              <ErrorState error={stats.error} onRetry={stats.reload} compact />
            ) : (
              <Skeleton className="h-36" />
            )}
          </Card>

          {dash.data?.roadmap && (
            <Card interactive onClick={() => navigate('/journey')}>
              <div className="mb-1 flex items-center gap-2 text-body font-semibold text-muted">
                <Map className="size-4" /> {L('12-week plan', 'Kế hoạch 12 tuần')}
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
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
