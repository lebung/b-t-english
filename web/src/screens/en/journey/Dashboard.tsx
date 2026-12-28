// Hành trình (DashboardPage của desktop). Vai của trang (PLAN UX 4.3): kế hoạch dài hạn, giáo trình và lưới kỹ năng
// (nơi duy nhất). Kế hoạch hôm nay chỉ còn một hàng dẫn về Hôm nay; ôn thẻ, nhiệm vụ và biểu đồ phút học không lặp ở đây.
// Lần đầu (PLAN UX 4.4, p-en-a-07): một thẻ "Bắt đầu" ba bước có dấu tích (Bài xếp lớp → Kế hoạch 12 tuần → Bài học
// đầu tiên) với một nút chính; khối trống không hiện; dải đồng bộ phân biệt ngoại tuyến.
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Circle,
  CircleDashed,
  GraduationCap,
  History,
  Lightbulb,
  Loader2,
  Map as MapIcon,
  Swords,
} from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { sessionStats } from '@shared/sessionUi'
import { sessionOf } from '../../../lib/en-path/session'
import { useNavigate } from 'react-router-dom'
import { localDateKey } from '@core/dates'
import { usePageTitle } from '../../../components/Page'
import {
  Button,
  Card,
  Chip,
  cx,
  ErrorState,
  ListCard,
  LoadingState,
  Notice,
  ProgressBar,
  RowLink,
  SectionTitle,
} from '../../../components/ui'
import { NextStepCard } from '../../../components/NextStep'
import {
  assessmentHistory,
  autoCompleteRows,
  continueItem,
  planItems,
  profileOf,
  roadmapBrief,
  skillLevelsOf,
  summarizePlan,
  tipForDate,
} from '../../../lib/en-path/journey'
import { loadLibrary, loadSyllabus } from '../../../lib/en-path/journeyContent'
import { completedMap, createPlanRows, nextLessons } from '../../../lib/en-path/journeyCore'
import { generateRoadmap, useRoadmapPending } from '../../../lib/en-path/firstRun'
import { buildDeck, countDue } from '../../../lib/review'
import { useApp } from '../../../store'
import { CefrChip, ModuleIcon, moduleLabel, shortDate, SkillGrid, useLoad } from './parts'
import { NAMES } from '@shared/names'
import { displayRoadmapText } from '@core/roadmap'
import { splitPlanHeadline } from '@shared/planHeadline'
import { PROGRESS_ROLE_TEXT } from '@shared/progressRoles'
import { firstRunPlan, ONBOARDING_TEXT, type FirstRunKind, type FirstRunStep } from '@shared/onboarding'

export default function Dashboard() {
  usePageTitle(NAMES.english.journey.vi, { back: '/' })
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const commit = useApp((s) => s.commit)
  const syncing = useApp((s) => s.syncing)
  const online = useApp((s) => s.online)
  const roadmapPending = useRoadmapPending()
  const library = useLoad(loadLibrary)
  const course = useLoad(loadSyllabus)
  const tried = useRef<string | null>(null)
  const today = localDateKey()

  const data = useMemo(() => {
    if (!cache) return null
    const now = new Date()
    const date = localDateKey(now)
    const due = countDue(buildDeck(cache, now), now)
    const levels = skillLevelsOf(cache)
    return {
      now,
      due,
      profile: profileOf(cache),
      plan: summarizePlan(date, planItems(cache, date)),
      // Cùng cách đếm với trang Hôm nay: tính cả chặng kiểm tra
      session: sessionStats(sessionOf(cache, now)),
      skills: levels,
      cont: continueItem(cache),
      roadmap: roadmapBrief(cache, date),
      lastAssessment: assessmentHistory(cache)[0] ?? null,
      lessonDone: completedMap(cache).size > 0,
    }
  }, [cache])
  const nextLesson = useMemo(
    () => (course.data ? (nextLessons(cache, course.data.syllabus, 1)[0] ?? null) : null),
    [cache, course.data],
  )

  // Tạo kế hoạch hôm nay khi đã đồng bộ ít nhất một lần (tránh trùng với máy tính)
  const synced = !!cache?.lastPullAt
  const hasPlan = !!data?.plan.lessons.length
  useEffect(() => {
    if (!synced || hasPlan || !library.data || !course.data || !data || tried.current === today) return
    tried.current = today
    const rows = createPlanRows(
      useApp.getState().cache,
      { library: library.data.items, syllabus: course.data.syllabus, voa: library.data.voa },
      data.due,
      new Date(),
    )
    if (rows.length) commit(rows)
  }, [synced, hasPlan, library.data, course.data, data, commit, today])

  // Mục đã làm ở module khác hôm nay: tự đánh dấu xong
  useEffect(() => {
    if (!data) return
    const rows = autoCompleteRows(useApp.getState().cache, new Date(), data.due)
    if (rows.length) commit(rows)
  }, [data, commit])

  if (!data) return <LoadingState />

  const { session, plan, profile } = data
  const allDone = session.isDone
  const tip = tipForDate(today)
  const T = PROGRESS_ROLE_TEXT.vi
  const firstRun = firstRunPlan({
    assessed: !!data.lastAssessment,
    placementSkipped: !data.lastAssessment && !!profile.onboardingCompletedAt,
    hasRoadmap: !!data.roadmap,
    roadmapPending,
    lessonDone: data.lessonDone,
    nextLesson,
  })
  const onFirstRun = (kind: FirstRunKind) => {
    if (kind === 'placement') navigate('/journey/assessment')
    else if (kind === 'course') navigate('/journey/course')
    else if (kind === 'lesson') navigate(nextLesson ? `/journey/course/${nextLesson.id}` : '/journey/course')
    else {
      void generateRoadmap(true).catch((e: unknown) => console.warn('[journey] roadmap', e))
      navigate('/journey/roadmap')
    }
  }

  return (
    <div>
      <Card>
        <div className="flex items-center gap-2 text-footnote text-muted">
          <span className="flex-1">
            {profile.displayName ? `Chào ${profile.displayName}` : 'Hành trình tiếng Anh của bạn'}
          </span>
          <button
            type="button"
            onClick={() => navigate('/journey/onboarding')}
            className="-my-2 inline-flex min-h-11 items-center px-2 text-accent"
          >
            Sửa hồ sơ
          </button>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-body">
          <span className="text-muted">Trình độ</span>
          <CefrChip level={profile.overallCefr ?? data.skills[0]?.cefr ?? 'A1'} />
          <ArrowRight className="size-3.5 text-faint" />
          <span className="text-muted">mục tiêu</span>
          <CefrChip level={profile.targetCefr} tone="success" />
          {profile.targetIelts ? <Chip tone="accent">IELTS {profile.targetIelts.toFixed(1)}</Chip> : null}
          <span className="ml-auto text-caption text-faint">{profile.dailyMinutes} phút/ngày</span>
        </div>
      </Card>

      {!synced && (
        <div className="mt-3">
          {/* Chỉ nói "đang đồng bộ" khi đang chạy thật; mất mạng hay lỗi đã có dải báo của khung app (PLAN UX 3.5) */}
          <Notice>
            {!online
              ? 'Đang ngoại tuyến: kế hoạch hôm nay sẽ được tạo khi có mạng. Trong lúc chờ, bạn vẫn học được bài trong giáo trình.'
              : syncing
                ? 'Đang đồng bộ lần đầu. Kế hoạch hôm nay sẽ được tạo sau khi đồng bộ xong.'
                : 'Kế hoạch hôm nay sẽ được tạo sau lần đồng bộ đầu tiên.'}
          </Notice>
        </div>
      )}

      {firstRun.next && (
        <div className="mt-3">
          <NextStepCard
            plan={firstRun.next}
            heading={ONBOARDING_TEXT.vi.startCard}
            onAction={onFirstRun}
            testId="journey-start"
          >
            <FirstRunSteps steps={firstRun.steps} />
          </NextStepCard>
        </div>
      )}

      {data.roadmap && (
        <button
          type="button"
          onClick={() => navigate('/journey/roadmap')}
          data-testid="journey-roadmap"
          className="mt-3 block w-full rounded-card border border-line bg-surface p-4 text-left shadow-card active:bg-surface-2"
        >
          <div className="mb-1 flex items-center gap-2 text-footnote font-semibold text-muted">
            <MapIcon className="size-4" /> {NAMES.english.plan12w.vi}
          </div>
          {/* Ước tính cả chặng là dòng phụ, không đứng như độ dài kế hoạch (duyệt GĐ4) */}
          {splitPlanHeadline(data.roadmap.headline, data.roadmap.totalWeeks || 12).estimate ? (
            <div className="text-caption text-muted">
              {splitPlanHeadline(data.roadmap.headline, data.roadmap.totalWeeks || 12).estimate}
            </div>
          ) : (
            <div className="font-semibold">{displayRoadmapText(data.roadmap.headline) || NAMES.english.plan12w.vi}</div>
          )}
          <ProgressBar
            className="mt-3"
            value={
              data.roadmap.totalWeeks
                ? Math.min(data.roadmap.currentWeek, data.roadmap.totalWeeks) / data.roadmap.totalWeeks
                : 0
            }
          />
          <div className="mt-1.5 truncate text-caption text-faint">
            Tuần {data.roadmap.currentWeek}/{data.roadmap.totalWeeks}
            {data.roadmap.weekTheme ? ` · ${displayRoadmapText(data.roadmap.weekTheme)}` : ''}
          </div>
        </button>
      )}

      {/* Việc hôm nay thuộc trang Hôm nay: ở đây chỉ một hàng tóm tắt dẫn về đó */}
      {plan.lessons.length ? (
        <ListCard className="mt-3">
          <RowLink to="/">
            <span className="block text-body font-semibold" data-testid="journey-today">
              Buổi học hôm nay · Đã xong {session.doneCount}/{session.totalCount}
            </span>
            <span className="block text-caption text-muted">
              {allDone ? 'Đã xong buổi học hôm nay' : `khoảng ${session.totalMinutes} phút`} · {T.openToday}
            </span>
          </RowLink>
        </ListCard>
      ) : library.error || course.error ? (
        <div className="mt-3">
          <ErrorState
            message={library.error ?? course.error}
            onRetry={() => {
              library.reload()
              course.reload()
            }}
          />
        </div>
      ) : null}

      {!firstRun.next && (
        <Card className="mt-3 flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
            <GraduationCap className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">Giáo trình A1 → C2</div>
            <p className="text-caption text-muted">Đủ các chương, kiểm tra vượt bài và cuối trình độ.</p>
          </div>
          <Button onClick={() => navigate('/journey/course')}>Mở</Button>
        </Card>
      )}

      {/* Chưa xếp lớp thì thẻ Bắt đầu đã mời; ở đây chỉ còn "Kiểm tra lại" sau lần đầu */}
      <SectionTitle
        action={
          firstRun.next && !data.lastAssessment ? undefined : (
            <Button size="sm" variant="ghost" onClick={() => navigate('/journey/assessment')}>
              {data.lastAssessment ? 'Kiểm tra lại' : 'Làm bài xếp lớp'}
            </Button>
          )
        }
      >
        Kỹ năng của bạn
      </SectionTitle>
      <SkillGrid skills={data.skills} linked />

      <div className="mt-3 grid gap-3">
        {data.cont && (
          <Card>
            <div className="mb-2 flex items-center gap-2 text-footnote font-semibold text-muted">
              <History className="size-4" /> Tiếp tục từ lần trước
            </div>
            <button
              type="button"
              onClick={() => data.cont && navigate(data.cont.route)}
              className="flex min-h-12 w-full items-center gap-3 rounded-control text-left active:bg-surface-2"
            >
              <ModuleIcon module={data.cont.module} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{data.cont.title}</span>
                <span className="text-caption text-faint">
                  {moduleLabel(data.cont.module)} · {shortDate(data.cont.at)}
                </span>
              </span>
              <ArrowRight className="size-4 text-faint" />
            </button>
          </Card>
        )}
        <Card>
          <div className="mb-2 flex items-center gap-2 text-footnote font-semibold text-muted">
            <Lightbulb className="size-4 text-warning" /> Mẹo hôm nay
          </div>
          <p className="text-body leading-relaxed">{tip.vi}</p>
          <p className="mt-1 text-caption italic text-faint">{tip.en}</p>
        </Card>
      </div>

      <ListCard className="mt-3">
        <RowLink to="/stats">
          <span className="flex items-center gap-2 text-body">
            <BarChart3 className="size-4 text-accent" /> {T.seeStats}
          </span>
        </RowLink>
        <RowLink to="/adventure">
          <span className="flex items-center gap-2 text-body">
            <Swords className="size-4 text-accent" /> {T.seeAdventure}
          </span>
        </RowLink>
      </ListCard>
    </div>
  )
}

const STEP_ICON = {
  done: <CheckCircle2 className="size-4 text-success" />,
  skipped: <CircleDashed className="size-4 text-muted" />,
  pending: <Loader2 className="size-4 animate-spin text-accent" />,
  todo: <Circle className="size-4 text-faint" />,
}

// Ba bước của người mới, có dấu tích; bước đang chờ nút chính in đậm
function FirstRunSteps({ steps }: { steps: FirstRunStep[] }) {
  const current = steps.find((s) => s.state === 'todo')?.kind
  return (
    <ol className="mt-3 space-y-1.5" data-testid="journey-start-steps">
      {steps.map((s, i) => (
        <li
          key={s.kind}
          className="flex items-center gap-2 text-body"
          data-testid={`journey-start-${s.kind}`}
          data-state={s.state}
        >
          {STEP_ICON[s.state]}
          <span
            className={cx('min-w-0 flex-1', s.state === 'done' && 'text-muted', s.kind === current && 'font-semibold')}
          >
            {i + 1}. {s.label}
            {s.note && <span className="font-normal text-muted"> · {s.note}</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}
