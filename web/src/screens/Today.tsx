// Trang Hôm nay của Tiếng Anh (Hướng A "Sân khấu"): thẻ sân khấu (tranh cảnh đầu thẻ, dải chặng xếp dọc)
// → nút "Sửa kế hoạch" (mở PlanList, đóng mặc định) → dải số liệu một hàng → lối vào Kế hoạch 12 tuần.
// Ôn thẻ chỉ nhắc một lần: là một chặng của kế hoạch, hoặc là việc chính, hoặc là liên kết phụ của thẻ.
import { CalendarRange, ChevronDown, Trophy } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { localDateKey } from '@core/dates'
import { levelTitleBi } from '@core/game'
import { displayPlanTitle } from '@core/roadmap'
import { courseProgressKey, parseLessonProgress, resumeLesson } from '@shared/courseLesson'
import { englishNextStep, type EnglishNextKind } from '@shared/englishNext'
import { MASTERY_PATH } from '@shared/mastery'
import { MASTERY_UI_TEXT } from '@shared/masteryUi'
import { NAMES } from '@shared/names'
import { nextStepTitle } from '@shared/nextStep'
import type { LearningSession, SessionLeg, SessionMinutes } from '@shared/session'
import { sessionKindLabel, sessionStats, SESSION_UI_TEXT, withSessionParam } from '@shared/sessionUi'
import { pickStageScene } from '@shared/stageScene'
import { useDay } from '@shared/useDay'
import { TodayMistakeRow } from '../components/MasteryParts'
import { StatStrip } from '../components/NextStep'
import { SessionMinutesPicker } from '../components/SessionMinutesPicker'
import { StageCard, type StageLeg, type StageLink } from '../components/StageCard'
import { cx, LinkButton, ListCard, LoadingState, ProgressBar, RowLink, SectionTitle, Spinner } from '../components/ui'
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
import { useSessionEngine } from '../lib/en-path/sessionLoader'
import { useMasteryEngine } from '../lib/useMastery'
import { useSessionUi } from '../lib/sessionContext'
import { buildDeck, countDue } from '../lib/review'
import { overview } from '../lib/stats'
import { kv, useApp } from '../store'
import { moduleLabelIn, PlanList } from './en/journey/parts'

// Hàng ôn thẻ của kế hoạch (tiêu đề nguồn "Review N due words", xem autoCompleteRows)
const isReviewRow = (l: { module: string; title: string }) => l.module === 'vocabulary' && /review/i.test(l.title)

// Không tải được luật buổi học: thẻ dùng kế hoạch hôm nay như trước
const NO_SESSION: LearningSession = { date: '', minutes: 20, topic: null, legs: [], current: -1, minutesLeft: 0 }

export function Today() {
  const t = useT()
  const navigate = useNavigate()
  const day = useDay()
  const cache = useApp((s) => s.cache)
  const lang = useApp((s) => s.lang)
  const userId = useApp((s) => s.userId)
  const syncing = useApp((s) => s.syncing)
  const commit = useApp((s) => s.commit)
  const setActiveLeg = useSessionUi((s) => s.setActiveLeg)
  const clearActiveLeg = useSessionUi((s) => s.clearActiveLeg)
  const [planOpen, setPlanOpen] = useState(false)
  const ST = SESSION_UI_TEXT[lang]
  const MT = MASTERY_UI_TEXT[lang]

  const { engine, failed } = useSessionEngine()
  const mastery = useMasteryEngine()
  const openMistakes = useMemo(() => {
    if (!cache || !day || !mastery.engine) return []
    return mastery.engine.masteryOf(cache, new Date()).mistakes
  }, [cache, day, mastery.engine])
  const data = useMemo(() => {
    if (!cache || !day || (!engine && !failed)) return null
    const now = new Date()
    const date = localDateKey(now)
    const due = countDue(buildDeck(cache, now), now)
    const completed = courseCompletedIds(cache)
    return {
      ov: overview(cache, now),
      due,
      step: nextStep(cache, now),
      plan: summarizePlan(date, planItems(cache, date)),
      session: engine?.sessionOf(cache, now) ?? NO_SESSION,
      roadmap: roadmapBrief(cache, date),
      lesson: resumeLesson(parseLessonProgress(kv.get(courseProgressKey(userId))), (id) => completed.has(id), now),
      assessment: openAssessmentBrief(cache),
      placed: assessmentHistory(cache).length > 0,
    }
  }, [cache, userId, engine, failed, day])

  // Mục kế hoạch đã làm ở mảng khác hôm nay: tự đánh dấu xong (như desktop)
  useEffect(() => {
    if (!data) return
    const rows = autoCompleteRows(useApp.getState().cache, new Date(), data.due)
    if (rows.length) commit(rows)
  }, [data, commit])

  if (!data) return <LoadingState />
  const { ov, due, step, plan, session, roadmap, lesson, assessment, placed } = data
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

  const changeMinutes = (minutes: SessionMinutes) => {
    const rows = engine?.sessionMinutesRows(useApp.getState().cache, minutes, new Date())
    if (rows?.length) commit(rows)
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

  // Giữ nguyên các ưu tiên có sẵn (bài đang dở, xếp lớp, thiết lập); còn lại dùng buổi học
  const priorityKeep = next.kind === 'resume-lesson' || next.kind === 'resume-assessment' || next.kind === 'onboarding'
  const sessionCard = !priorityKeep && session.legs.length > 0
  const sStats = sessionCard ? sessionStats(session) : null
  const currentSessionLeg = sessionCard && session.current >= 0 ? (session.legs[session.current] ?? null) : null
  const sessionReviewInPlan = session.legs.some(
    (l) => l.status === 'todo' && (l.kind === 'review' || l.module === 'vocabulary'),
  )

  const scene = (() => {
    if (sessionCard && sStats) {
      if (sStats.isDone) return pickStageScene('plan-done', 'done')
      return pickStageScene(
        currentSessionLeg?.module ?? currentSessionLeg?.kind ?? 'journey',
        currentSessionLeg?.contentRef ?? currentSessionLeg?.title ?? session.date,
      )
    }
    switch (next.kind) {
      case 'resume-lesson':
        return pickStageScene('journey', lesson?.id ?? next.title)
      case 'resume-assessment':
        return pickStageScene('assessment', 'placement')
      case 'onboarding':
        return pickStageScene('onboarding', next.title)
      case 'plan':
        return pickStageScene(todo?.module, todo?.contentRef ?? todo?.title ?? next.title)
      case 'review':
        return pickStageScene('review', 'due-cards')
      case 'plan-done':
        return pickStageScene('plan-done', 'done')
      case 'assessment':
        return pickStageScene('assessment', 'placement')
      case 'create-plan':
        return pickStageScene('roadmap', 'plan-12w')
    }
  })()

  const links: StageLink[] =
    sessionCard && sStats
      ? sStats.isDone
        ? [
            due > 0 && !sessionReviewInPlan
              ? { label: ST.doneExtraReview(due), onClick: () => navigate('/review') }
              : { label: ST.doneExtraLearn, onClick: () => navigate('/learn') },
          ]
        : due > 0 && !sessionReviewInPlan
          ? [
              {
                label: lang === 'en' ? `Review ${due} cards` : `Ôn ${due} thẻ cần ôn`,
                onClick: () => navigate('/review'),
              },
            ]
          : []
      : next.links.map((l) => ({ label: l.label, onClick: () => go(l.kind) }))

  const legs: StageLeg[] =
    sessionCard && sStats
      ? sStats.activeLegs.map((leg, idx) => {
          const done = leg.status === 'done'
          const current = !done && currentSessionLeg?.key === leg.key
          return {
            id: leg.key,
            label: displayPlanTitle(leg.title, lang),
            minutes: leg.minutes,
            status: done ? 'done' : 'todo',
            current,
            onClick: () => openSessionLeg(leg),
            stepLabel: t('today.legStep', { n: idx + 1 }),
            minutesLabel: t('today.legMin', { n: leg.minutes }),
            currentLabel: t('today.nextTag'),
            statusLabel: done ? t('today.legDone') : current ? t('today.legCurrent') : t('today.legTodo'),
          }
        })
      : active.map((l, idx) => {
          const done = l.status === 'done'
          const current = !done && next.kind === 'plan' && todo?.key === l.key
          return {
            id: l.key,
            label: displayPlanTitle(l.title, lang),
            minutes: l.estimatedMinutes,
            status: done ? 'done' : 'todo',
            current,
            onClick: () => navigate(l.route),
            stepLabel: t('today.legStep', { n: idx + 1 }),
            minutesLabel: t('today.legMin', { n: l.estimatedMinutes }),
            currentLabel: t('today.nextTag'),
            statusLabel: done ? t('today.legDone') : current ? t('today.legCurrent') : t('today.legTodo'),
          }
        })

  const cardTitle =
    sessionCard && sStats
      ? sStats.isDone
        ? ST.doneTitle
        : (session.topic?.[lang] ??
          (currentSessionLeg ? displayPlanTitle(currentSessionLeg.title, lang) : ST.sessionTitle))
      : next.title
  const cardWhy =
    sessionCard && sStats
      ? sStats.isDone
        ? ST.doneSub
        : currentSessionLeg
          ? `${currentSessionLeg.module ? moduleLabelIn(currentSessionLeg.module, lang) : sessionKindLabel(currentSessionLeg.kind, lang)} · ${currentSessionLeg.minutes} ${lang === 'en' ? 'min' : 'phút'} · ${sStats.totalCount - sStats.doneCount} ${lang === 'en' ? 'steps left' : 'chặng còn lại'}`
          : ST.sessionMeta(session.minutesLeft)
      : next.detail
  const cardAction =
    sessionCard && sStats
      ? sStats.isDone
        ? ST.viewSummary
        : sStats.doneCount > 0
          ? ST.continue
          : ST.start
      : next.action
  const cardOnAction = sessionCard ? () => navigate('/session') : () => go(next.kind)

  return (
    <div>
      <StageCard
        testId="today-next"
        nextKind={next.kind}
        eyebrow={nextStepTitle(lang)}
        eyebrowCount={
          sessionCard && sStats
            ? t('today.planDone', { a: sStats.doneCount, b: sStats.totalCount })
            : active.length > 0
              ? t('today.planDone', { a: plan.doneCount, b: active.length })
              : undefined
        }
        eyebrowCountTestId="today-plan-count"
        eyebrowMeta={
          sessionCard
            ? t('today.about', { n: session.minutesLeft })
            : active.length > 0
              ? t('today.about', { n: plan.totalMinutes })
              : undefined
        }
        topSlot={
          !priorityKeep && engine ? (
            <SessionMinutesPicker tone="stage" value={session.minutes} onChange={changeMinutes} />
          ) : undefined
        }
        title={cardTitle}
        why={cardWhy}
        action={{ label: cardAction, onClick: cardOnAction, testId: 'today-next-action' }}
        links={links}
        backdrop={scene}
        legs={legs}
        legsLabel={t('today.legsLabel')}
      />

      {plan.lessons.length ? (
        <div className="mt-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              data-testid="plan-edit-toggle"
              aria-expanded={planOpen}
              aria-controls="today-plan-editor"
              onClick={() => setPlanOpen((v) => !v)}
              className="inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-body font-semibold text-accent active:bg-surface-2"
            >
              <span>{planOpen ? t('today.hidePlan') : t('today.editPlan')}</span>
              <ChevronDown
                className={cx('size-4 transition-transform duration-200', planOpen && 'rotate-180')}
                aria-hidden
              />
            </button>
            <Link
              to="/journey"
              className="inline-flex min-h-11 items-center px-2 text-footnote font-semibold text-muted active:text-accent"
            >
              {NAMES.english.journey[lang]}
            </Link>
          </div>

          {planOpen && (
            <div id="today-plan-editor" data-testid="today-plan" className="stage-reveal mt-1">
              <div className="mb-2 px-1">
                <div className="flex items-baseline justify-between text-caption text-muted">
                  <span>{t('today.plan')}</span>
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
          )}
        </div>
      ) : sessionCard ? null : (
        <p className="mt-3 px-1 text-body text-muted" data-testid="today-plan-empty">
          {t('today.noPlan')}
        </p>
      )}

      {/* Lỗi cần sửa lại (GĐ7): tối đa 3 lỗi, ngay dưới thẻ buổi học; hết lỗi thì biến mất */}
      {openMistakes.length > 0 && (
        <section className="mt-4" data-testid="today-mistakes" aria-label={MT.mistakesSectionTitle}>
          <SectionTitle
            action={
              openMistakes.length > 3 ? (
                <LinkButton to={MASTERY_PATH.mistakes} variant="ghost" size="sm" data-testid="today-mistakes-all">
                  {MT.seeAllCount(openMistakes.length)}
                </LinkButton>
              ) : undefined
            }
          >
            {MT.mistakesSectionTitle}
          </SectionTitle>
          <ListCard>
            {openMistakes.slice(0, 3).map((m) => (
              <TodayMistakeRow key={m.id} mistake={m} />
            ))}
          </ListCard>
        </section>
      )}

      <StatStrip
        className="mt-4"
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
