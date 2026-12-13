// Trang Hôm nay của Tiếng Anh (PLAN UX 4.2). Màn đầu: Việc tiếp theo (một nút chính; có bài dở thì chính thẻ này
// hiện "Làm tiếp") · Kế hoạch hôm nay ngay dưới (Đã xong x/y, thời lượng, nút bỏ qua; mỗi hàng bấm mở bài).
// Bên dưới: dải số liệu một hàng (chuỗi ngày, phút, XP, cấp) và lối vào Kế hoạch 12 tuần.
// Ôn thẻ chỉ nhắc một lần: là một hàng của kế hoạch, hoặc là việc chính, hoặc là liên kết phụ của thẻ.
import { CalendarRange, ClipboardList, Compass, Layers, PlayCircle, Sparkles, Trophy } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { localDateKey } from '@core/dates'
import { levelTitleBi } from '@core/game'
import { displayPlanTitle } from '@core/roadmap'
import { courseProgressKey, parseLessonProgress, resumeLesson } from '@shared/courseLesson'
import { englishNextStep, type EnglishNextKind } from '@shared/englishNext'
import { NAMES } from '@shared/names'
import { NextStepCard, StatStrip } from '../components/NextStep'
import { ListCard, LoadingState, ProgressBar, RowLink, SectionTitle, Spinner } from '../components/ui'
import { useT } from '../i18n'
import {
  assessmentHistory,
  autoCompleteRows,
  courseCompletedIds,
  nextStep,
  openAssessmentBrief,
  phonePlanRoute,
  planItems,
  planStatusRows,
  roadmapBrief,
  summarizePlan,
  type PlanStatus,
} from '../lib/en-path/journey'
import { buildDeck, countDue } from '../lib/review'
import { overview } from '../lib/stats'
import { kv, useApp } from '../store'
import { moduleLabelIn, PlanList } from './en/journey/parts'

// Hàng ôn thẻ của kế hoạch (tiêu đề nguồn "Review N due words", xem autoCompleteRows)
const isReviewRow = (l: { module: string; title: string }) => l.module === 'vocabulary' && /review/i.test(l.title)

const NEXT_ICON: Record<EnglishNextKind, typeof Compass> = {
  'resume-lesson': PlayCircle,
  'resume-assessment': PlayCircle,
  onboarding: Compass,
  plan: PlayCircle,
  review: Layers,
  'plan-done': Sparkles,
  assessment: ClipboardList,
  'create-plan': CalendarRange,
}

export function Today() {
  const t = useT()
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const lang = useApp((s) => s.lang)
  const userId = useApp((s) => s.userId)
  const syncing = useApp((s) => s.syncing)
  const commit = useApp((s) => s.commit)
  const data = useMemo(() => {
    if (!cache) return null
    const now = new Date()
    const date = localDateKey(now)
    const due = countDue(buildDeck(cache, now), now)
    const completed = courseCompletedIds(cache)
    return {
      ov: overview(cache, now),
      due,
      step: nextStep(cache, now),
      plan: summarizePlan(date, planItems(cache, date)),
      roadmap: roadmapBrief(cache, date),
      lesson: resumeLesson(parseLessonProgress(kv.get(courseProgressKey(userId))), (id) => completed.has(id), now),
      assessment: openAssessmentBrief(cache),
      placed: assessmentHistory(cache).length > 0,
    }
  }, [cache, userId])

  // Mục kế hoạch đã làm ở mảng khác hôm nay: tự đánh dấu xong (như desktop)
  useEffect(() => {
    if (!data) return
    const rows = autoCompleteRows(useApp.getState().cache, new Date(), data.due)
    if (rows.length) commit(rows)
  }, [data, commit])

  if (!data) return <LoadingState />
  const { ov, due, step, plan, roadmap, lesson, assessment, placed } = data
  const empty = !cache?.lastPullAt && syncing
  const active = plan.lessons.filter((l) => l.status !== 'skipped')
  const todo = plan.lessons.find((l) => l.status === 'todo') ?? null
  const allDone = active.length > 0 && plan.doneCount === active.length

  const next = englishNextStep(
    {
      lesson,
      assessment,
      needsSetup: step.kind === 'onboarding',
      todo: todo
        ? {
            title: displayPlanTitle(todo.title, lang),
            area: moduleLabelIn(todo.module, lang),
            minutes: todo.estimatedMinutes,
          }
        : null,
      plan: { total: active.length, done: plan.doneCount },
      hasAssessment: placed,
      due,
      reviewInPlan: plan.lessons.some((l) => l.status === 'todo' && isReviewRow(l)),
    },
    lang,
  )
  // Ánh xạ việc sang đường dẫn ở tầng giao diện
  const go = (kind: EnglishNextKind) => {
    const route: Record<EnglishNextKind, string> = {
      'resume-lesson': lesson ? phonePlanRoute('journey', lesson.id) : '/journey/course',
      'resume-assessment': '/journey/assessment',
      onboarding: '/journey/onboarding',
      plan: todo?.route ?? '/journey',
      review: '/review',
      'plan-done': '/learn',
      assessment: '/journey/assessment',
      'create-plan': '/journey',
    }
    navigate(route[kind])
  }
  const setStatus = (key: string, status: PlanStatus) => {
    const { rows } = planStatusRows(useApp.getState().cache, key, status, new Date())
    if (rows.length) commit(rows)
  }
  const Icon = NEXT_ICON[next.kind]

  // Lần đồng bộ đầu (cài lại app, iPhone mới): chưa có dữ liệu thì chưa kết luận gì, không mời "Thiết lập kế hoạch"
  // khi tài khoản cũ đang tải về (duyệt GĐ4)
  if (empty)
    return (
      <div data-testid="today-loading">
        <p className="mb-3 flex items-center justify-center gap-2 text-body text-muted">
          <Spinner />
          {t('today.loading')}
        </p>
        <LoadingState cards={2} label={t('today.loading')} />
      </div>
    )

  return (
    <div>
      <NextStepCard plan={next} onAction={go} icon={<Icon className="size-5" />} testId="today-next" />

      <SectionTitle
        action={
          <button
            type="button"
            onClick={() => navigate('/journey')}
            className="-my-2 inline-flex min-h-11 items-center px-1 text-footnote font-semibold text-accent"
          >
            {NAMES.english.journey[lang]}
          </button>
        }
      >
        {t('today.plan')}
      </SectionTitle>
      {plan.lessons.length ? (
        <div data-testid="today-plan">
          <div className="mb-2 px-1">
            <div className="flex items-baseline justify-between text-caption text-muted">
              <span data-testid="today-plan-count">{t('today.planDone', { a: plan.doneCount, b: active.length })}</span>
              <span>{t('today.about', { n: plan.totalMinutes })}</span>
            </div>
            <ProgressBar
              className="mt-1.5"
              value={active.length ? plan.doneCount / active.length : 0}
              tone={allDone ? 'success' : 'accent'}
            />
          </div>
          <PlanList
            lessons={plan.lessons}
            pending={null}
            onStatus={setStatus}
            lang={lang}
            current={next.kind === 'plan' ? todo?.key : null}
            nextLabel={t('today.nextTag')}
          />
          {allDone && (
            <p className="mt-2 flex items-center gap-2 px-1 text-body text-success">
              <Trophy className="size-4 shrink-0" />
              {t('today.allDone')}
            </p>
          )}
        </div>
      ) : (
        <p className="px-1 text-body text-muted" data-testid="today-plan-empty">
          {t('today.noPlan')}
        </p>
      )}

      <StatStrip
        className="mt-6"
        testId="today-stats"
        items={[
          {
            label: t('today.streak'),
            value: ov.streak.current,
            tone: ov.streak.activeToday ? 'warning' : undefined,
          },
          { label: t('today.minutes'), value: `${ov.todayMinutes}/${ov.dailyGoal}` },
          { label: t('today.xp'), value: `+${ov.todayXp}`, tone: 'accent' },
          { label: levelTitleBi(ov.levelTitle)[lang], value: t('today.level', { n: ov.level }) },
        ]}
      />

      {/* Lối vào Kế hoạch 12 tuần (PLAN UX 3.6), cùng chỗ với Hành trình */}
      <ListCard className="mt-3" data-testid="today-plan12w">
        <RowLink
          to="/journey/roadmap"
          right={
            <span className="shrink-0 text-caption text-muted">
              {roadmap?.totalWeeks
                ? t('today.planWeek', {
                    n: Math.min(roadmap.currentWeek, roadmap.totalWeeks),
                    total: roadmap.totalWeeks,
                  })
                : t('today.planNone')}
            </span>
          }
        >
          <span className="flex items-center gap-3">
            <CalendarRange className="size-5 shrink-0 text-accent" />
            <span className="font-semibold">{NAMES.english.plan12w[lang]}</span>
          </span>
        </RowLink>
      </ListCard>
    </div>
  )
}
