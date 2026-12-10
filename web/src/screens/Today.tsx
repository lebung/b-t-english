import {
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  Circle,
  Compass,
  Flame,
  Layers,
  MinusCircle,
  Trophy,
} from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { localDateKey } from '@core/dates'
import { levelTitleBi } from '@core/game'
import { displayPlanDescription, displayPlanTitle } from '@core/roadmap'
import { NAMES } from '@shared/names'
import { Button, Card, cx, ListCard, LoadingState, ProgressBar, RowLink, SectionTitle, Spinner } from '../components/ui'
import { useT } from '../i18n'
import { autoCompleteRows, nextStep, roadmapBrief } from '../lib/en-path/journey'
import { buildDeck, countDue } from '../lib/review'
import { overview } from '../lib/stats'
import { useApp } from '../store'

// Nhãn mảng của mục kế hoạch (bảng 4.7); mảng lạ giữ nguyên khóa
const E = NAMES.english
const MODULE_NAME: Record<string, { vi: string; en: string }> = {
  vocabulary: E.vocabulary,
  listening: E.listening,
  speaking: E.speaking,
  reading: E.reading,
  writing: E.writing,
  grammar: E.grammar,
  cinema: { vi: 'Truyện', en: 'Stories' },
  story: { vi: 'Truyện', en: 'Stories' },
  tutor: E.tutor,
  journey: E.course,
  voa: { vi: 'VOA', en: 'VOA' },
}

// Màn hôm nay: chuỗi ngày, XP, thẻ đến hạn, bài học
export function Today() {
  const t = useT()
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const lang = useApp((s) => s.lang)
  const syncing = useApp((s) => s.syncing)
  const commit = useApp((s) => s.commit)
  const data = useMemo(() => {
    if (!cache) return null
    const now = new Date()
    const due = countDue(buildDeck(cache, now), now)
    return { ov: overview(cache, now), due, step: nextStep(cache, now), plan: roadmapBrief(cache, localDateKey(now)) }
  }, [cache])

  // Mục kế hoạch đã làm ở mảng khác hôm nay: tự đánh dấu xong (như desktop)
  useEffect(() => {
    if (!data) return
    const rows = autoCompleteRows(useApp.getState().cache, new Date(), data.due)
    if (rows.length) commit(rows)
  }, [data, commit])

  if (!data) return <LoadingState />
  const { ov, due, step, plan } = data
  const name = ov.profile?.display_name ? `, ${ov.profile.display_name}` : ''
  const empty = !cache?.lastPullAt && syncing

  return (
    <div>
      <p className="mb-3 px-1 text-body text-muted">{t('today.hello', { name })}</p>
      {empty && (
        <div className="mb-3 flex justify-center">
          <Spinner />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <div className="flex items-center gap-2 text-footnote text-muted">
            <Flame className={cx('size-4', ov.streak.activeToday ? 'text-warning' : 'text-faint')} />
            {t('today.streak')}
          </div>
          <div className="mt-1 font-mono text-title font-semibold">{t('today.days', { n: ov.streak.current })}</div>
          <div className="mt-1 text-caption text-faint">
            {ov.streak.activeToday ? t('today.done') : t('today.pending')}
          </div>
        </Card>
        <Card>
          <div className="flex items-center gap-2 text-footnote text-muted">
            <Trophy className="size-4 text-accent" />
            {t('today.level', { n: ov.level })}
          </div>
          <div className="mt-1 truncate text-lg font-semibold">{levelTitleBi(ov.levelTitle)[lang]}</div>
          <ProgressBar className="mt-2" value={ov.xpIntoLevel / ov.xpForNextLevel} />
          <div className="mt-1 font-mono text-caption text-faint">
            {t('today.xpToNext', { a: ov.xpIntoLevel, b: ov.xpForNextLevel })}
          </div>
        </Card>
      </div>

      <Card className="mt-3">
        <div className="flex items-baseline justify-between">
          <span className="text-footnote text-muted">{t('today.minutes')}</span>
          <span className="text-caption text-faint">{t('today.goal', { n: ov.dailyGoal })}</span>
        </div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="font-mono text-title font-semibold">{ov.todayMinutes}</span>
          <span className="text-sm text-faint">/ {ov.dailyGoal}</span>
          <span className="ml-auto font-mono text-sm text-accent">+{ov.todayXp} XP</span>
        </div>
        <ProgressBar className="mt-2" value={ov.todayMinutes / Math.max(1, ov.dailyGoal)} />
      </Card>

      <button
        type="button"
        onClick={() => navigate(step.route)}
        className="mt-3 flex w-full items-center gap-3 rounded-card border border-accent/30 bg-accent/5 p-4 text-left shadow-card active:bg-accent/10"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
          {step.kind === 'done' ? <Trophy className="size-5" /> : <Compass className="size-5" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-footnote text-muted">{t('today.next')}</span>
          <span className="block truncate font-semibold">
            {step.kind === 'plan' ? displayPlanTitle(step.title, lang) : step.title}
          </span>
          <span className="block text-caption text-faint">{step.body}</span>
        </span>
        <ArrowRight className="size-5 shrink-0 text-accent" />
      </button>

      <Card className="mt-3 flex items-center gap-3">
        <div className="flex size-11 items-center justify-center rounded-control bg-accent/15 text-accent">
          <Layers className="size-5" />
        </div>
        <div className="flex-1">
          <div className="text-footnote text-muted">{t('today.due')}</div>
          <div className="font-mono text-title font-semibold">{due}</div>
        </div>
        <Button variant={due > 0 ? 'primary' : 'secondary'} onClick={() => navigate('/review')} disabled={due === 0}>
          {t('today.reviewNow')}
        </Button>
      </Card>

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
        {t('today.lessons')}
      </SectionTitle>
      {ov.lessons.length === 0 ? (
        <Card className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted">
            {t(step.kind === 'onboarding' ? 'today.noLessonsSetup' : 'today.noLessons')}
          </p>
          {step.kind === 'onboarding' ? (
            <Button onClick={() => navigate('/journey/onboarding')}>{t('today.setupPlan')}</Button>
          ) : (
            <Button onClick={() => navigate('/journey')}>{t('today.openJourney')}</Button>
          )}
        </Card>
      ) : (
        <ListCard>
          {ov.lessons.map((l) => (
            <div key={`${l.id}-${l.position}-${l.title}`} className="flex items-start gap-3 px-4 py-3">
              {l.status === 'done' ? (
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-label={t('lesson.done')} />
              ) : l.status === 'skipped' ? (
                <MinusCircle className="mt-0.5 size-5 shrink-0 text-faint" aria-label={t('lesson.skipped')} />
              ) : (
                <Circle className="mt-0.5 size-5 shrink-0 text-faint" aria-label={t('lesson.todo')} />
              )}
              <div className="min-w-0 flex-1">
                <div className={cx('text-body', l.status !== 'todo' && 'text-muted line-through decoration-faint')}>
                  {displayPlanTitle(l.title, lang)}
                </div>
                {l.description && (
                  <div className="mt-0.5 line-clamp-2 text-caption text-faint">
                    {displayPlanDescription(l.description, lang)}
                  </div>
                )}
              </div>
              <div className="shrink-0 text-right text-caption text-faint">
                <div>{MODULE_NAME[l.module]?.[lang] ?? l.module}</div>
                <div className="font-mono">{t('today.min', { n: l.estimated_minutes })}</div>
              </div>
            </div>
          ))}
        </ListCard>
      )}

      {/* Lối vào Kế hoạch 12 tuần (PLAN UX 3.6), cùng chỗ với Hành trình */}
      <ListCard className="mt-3" data-testid="today-plan12w">
        <RowLink
          to="/journey/roadmap"
          right={
            <span className="shrink-0 text-caption text-muted">
              {plan?.totalWeeks
                ? t('today.planWeek', { n: Math.min(plan.currentWeek, plan.totalWeeks), total: plan.totalWeeks })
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
