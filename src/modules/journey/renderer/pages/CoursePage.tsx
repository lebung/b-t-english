// Giáo trình A1 → C2: unit, bài và tiến độ. Khuôn thư viện (PLAN UX 4.5): Làm tiếp (bài có bước dở trên máy) hoặc
// bài tiếp theo của cấp → số liệu một dòng → cấp → chương và bài
import { motion } from 'framer-motion'
import {
  CheckCircle2,
  ChevronRight,
  Circle,
  GraduationCap,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Trophy,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { Cefr } from '@shared/content'
import { CEFR_LEVELS } from '@shared/content'
import { ContinueCard, LibraryHeader } from '@/components/learning'
import { Badge, Button, Card, CefrBadge, ErrorState, LoadingBlock, ProgressBar, TabList, cx } from '@/components/ui'
import { SectionTabs } from '@/components/shell/SectionTabs'
import { useL, useTx } from '@/i18n'
import { useApi } from '@/lib/api'
import type { CourseLessonStatus, CourseLevelView } from '../../contract'
import { UnitTestModal, type TestTarget } from '../components/UnitTestModal'
import { listLessonSteps, type LessonStepsState } from '../lessonSteps'
import { latestPartialLesson } from '../todayStep'
import { CEFR_INFO } from '../shared'

// Giáo trình theo cấp
export default function CoursePage() {
  const L = useL()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const course = useApi('journey:course', undefined)
  const [testTarget, setTestTarget] = useState<TestTarget | null>(null)

  const levelParam = params.get('level')
  const selected: Cefr | null = useMemo(() => {
    if (levelParam && (CEFR_LEVELS as readonly string[]).includes(levelParam)) return levelParam as Cefr
    return course.data?.recommendedLevel ?? null
  }, [levelParam, course.data?.recommendedLevel])
  const level = course.data?.levels.find((l) => l.cefr === selected) ?? course.data?.levels[0]
  // Bài có bước dở trên máy (cùng nguồn với trang Hôm nay); đọc một lần khi mở trang
  const [partial, setPartial] = useState<{ id: string; state: LessonStepsState } | null>(null)
  useEffect(() => setPartial(latestPartialLesson(listLessonSteps())), [])

  const lessons = course.data?.levels.flatMap((lv) =>
    lv.units.flatMap((u) => u.lessons.map((l) => ({ ...l, cefr: lv.cefr, unit: u }))),
  )
  const resume = partial ? lessons?.find((l) => l.id === partial.id && !l.completed) : undefined
  const levelLessons = level?.units.flatMap((u) => u.lessons.map((l) => ({ ...l, unit: u })))
  const next = levelLessons?.find((l) => !l.completed)

  const continueCard =
    course.data && level ? (
      resume && partial ? (
        <ContinueCard
          label={L('Continue', 'Làm tiếp')}
          title={resume.title}
          meta={L(
            `${resume.cefr} · Unit ${resume.unit.order} · ${partial.state.done.length} steps done`,
            `${resume.cefr} · Chương ${resume.unit.order} · đã xong ${partial.state.done.length} bước`,
          )}
          action={L('Continue this lesson', 'Học tiếp bài này')}
          icon={<PlayCircle className="size-4" />}
          onAction={() => navigate(`/journey/course/${resume.id}`)}
          testId="course-resume"
          actionTestId="course-continue"
        />
      ) : next ? (
        <ContinueCard
          label={
            level.completed
              ? L(`Continue · ${level.cefr}`, `Học tiếp · ${level.cefr}`)
              : L(`Start · ${level.cefr}`, `Bắt đầu · ${level.cefr}`)
          }
          title={next.title}
          meta={L(`Unit ${next.unit.order} · ${next.unit.title}`, `Chương ${next.unit.order} · ${next.unit.title}`)}
          action={level.completed ? L('Continue', 'Học tiếp') : L('Start this lesson', 'Học bài này')}
          icon={<PlayCircle className="size-4" />}
          onAction={() => navigate(`/journey/course/${next.id}`)}
          testId="course-next"
          actionTestId="course-continue"
        />
      ) : (
        <Card tone="success" padding="sm">
          <p className="text-body font-semibold text-success">
            {L(`You have finished level ${level.cefr}.`, `Bạn đã học xong cấp ${level.cefr}.`)}
          </p>
        </Card>
      )
    ) : undefined

  return (
    <div data-testid="page-journey">
      <UnitTestModal target={testTarget} onClose={() => setTestTarget(null)} onPassed={() => void course.reload()} />
      <LibraryHeader
        top={<SectionTabs section="journey" />}
        header={{
          icon: <GraduationCap />,
          title: L('Course', 'Giáo trình'),
          subtitle: L(
            'A complete A1 → C2 syllabus. Each lesson is a short session: words, listening, speaking and a quick check.',
            'Giáo trình đầy đủ từ A1 đến C2. Mỗi bài là một phiên ngắn: học từ, nghe, nói và câu hỏi nhanh.',
          ),
        }}
        continueCard={continueCard}
        stats={
          course.data
            ? [
                { label: L('Your level', 'Trình độ của bạn'), value: course.data.recommendedLevel },
                {
                  label: L('Whole course', 'Cả giáo trình'),
                  value: `${course.data.completed}/${course.data.total}`,
                  sub: L('lessons done', 'bài đã học'),
                },
              ]
            : undefined
        }
      />

      {course.loading && !course.data ? (
        <LoadingBlock rows={5} />
      ) : course.error ? (
        <ErrorState error={course.error} onRetry={course.reload} />
      ) : course.data && level ? (
        <>
          <TabList
            className="mb-5"
            value={level.cefr}
            onChange={(v) => setParams({ level: v }, { replace: true })}
            items={course.data.levels.map((l) => ({
              value: l.cefr,
              label: (
                <span className="flex items-center gap-1.5">
                  {l.cefr}
                  {l.cefr === course.data?.recommendedLevel && (
                    <span className="size-1.5 rounded-full bg-accent" title={L('Your level', 'Trình độ của bạn')} />
                  )}
                  {l.completed === l.total && l.total > 0 && <CheckCircle2 className="size-3.5 text-success" />}
                </span>
              ),
            }))}
          />
          <LevelView
            level={level}
            nextId={next?.id}
            recommended={level.cefr === course.data.recommendedLevel}
            onOpen={(id) => navigate(`/journey/course/${id}`)}
            onTestOut={(id) => setTestTarget({ kind: 'unit', id })}
            onCheckpoint={(cefr) => setTestTarget({ kind: 'level', cefr })}
          />
          <p className="mt-8 text-center text-caption text-faint" data-testid="course-attribution">
            {course.data.attribution} ·{' '}
            <span className="font-mono">{course.data.sourceUrl.replace(/^https?:\/\//, '')}</span>
          </p>
        </>
      ) : null}
    </div>
  )
}

// Biểu tượng theo trạng thái bài
function LessonIcon({ status }: { status: CourseLessonStatus }) {
  const L = useL()
  switch (status) {
    case 'done':
      return <CheckCircle2 className="size-4 shrink-0 text-success" aria-label={L('Done', 'Đã học')} />
    case 'tested-out':
      return <ShieldCheck className="size-4 shrink-0 text-info" aria-label={L('Tested out', 'Đã vượt')} />
    case 'placed':
      return <Sparkles className="size-4 shrink-0 text-info" aria-label={L('Known (placement)', 'Đã biết (xếp lớp)')} />
    default:
      return <Circle className="size-4 shrink-0 text-faint" />
  }
}

// Các unit và bài của một cấp
function LevelView({
  level,
  nextId,
  recommended,
  onOpen,
  onTestOut,
  onCheckpoint,
}: {
  level: CourseLevelView
  /** Bài tiếp theo của cấp (nút chính ở thẻ Làm tiếp phía trên) */
  nextId?: string
  recommended: boolean
  onOpen: (lessonId: string) => void
  onTestOut: (unitId: string) => void
  onCheckpoint: (cefr: Cefr) => void
}) {
  const L = useL()
  const tx = useTx()
  const info = CEFR_INFO[level.cefr]
  return (
    <motion.div key={level.cefr} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
      {/* Đầu cấp (PLAN 4.1, d-en-home-19): tên cấp trên cùng; dưới là mô tả (trái) và tiến độ (phải). Nút chính "Học tiếp"
          nằm ở thẻ Làm tiếp đầu trang (PLAN 4.5); vùng hẹp thì khối tiến độ lên trước mô tả. */}
      <Card className="@container mb-6" padding="lg">
        <div className="flex flex-wrap items-center gap-2">
          <CefrBadge level={level.cefr} className="text-body" />
          <span className="font-display text-subtitle font-semibold">{level.title}</span>
          {recommended && <Badge tone="accent">{L('your level', 'trình độ của bạn')}</Badge>}
          {level.placed && (
            <Badge tone="info">
              <Sparkles className="size-3" /> {L('known from your placement test', 'đã biết qua bài xếp lớp')}
            </Badge>
          )}
        </div>
        <div className="mt-3 grid gap-4 @min-[560px]:grid-cols-[minmax(0,1fr)_14rem] @min-[560px]:gap-6">
          <div className="min-w-0">
            <p className="text-body text-muted">{level.canDo ?? tx(info.can)}</p>
            <p className="mt-1 text-caption text-muted">{tx(info.can)}</p>
            {level.checkpoint && level.completed < level.total && (
              <Button
                size="sm"
                variant="ghost"
                className="mt-3 -ml-3"
                icon={<Trophy className="size-4 text-warning" />}
                onClick={() => onCheckpoint(level.cefr)}
                title={level.checkpoint}
                data-testid={`course-checkpoint-${level.cefr}`}
              >
                {L(`${level.cefr} end-of-level test`, `Kiểm tra cuối cấp ${level.cefr}`)}
              </Button>
            )}
          </div>
          <div className="order-first @min-[560px]:order-none">
            <div className="mb-1 flex justify-between text-caption text-muted">
              <span>{L('Progress', 'Tiến độ')}</span>
              <span className="tabular-nums">
                {level.completed}/{level.total}
              </span>
            </div>
            <ProgressBar value={level.completed} max={level.total} />
          </div>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {level.units.map((u, i) => {
          const complete = u.completed === u.total
          return (
            <motion.div
              key={u.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
            >
              <Card
                className="h-full"
                padding="sm"
                tone={complete ? 'success' : undefined}
                data-testid={`course-unit-${u.id}`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className="flex size-11 shrink-0 items-center justify-center rounded-control bg-surface-2 text-subtitle font-normal"
                    aria-hidden
                  >
                    {u.icon ?? '📘'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-caption text-faint">
                      {L('Unit', 'Chương')} {u.order}
                    </div>
                    <div className="font-semibold">{u.title}</div>
                    {u.description && <div className="text-caption text-muted">{u.description}</div>}
                  </div>
                  <div className="text-right text-caption text-muted tabular-nums">
                    {Math.round((u.completed / Math.max(1, u.total)) * 100)}%
                  </div>
                </div>
                <ProgressBar
                  value={u.completed}
                  max={u.total}
                  className="mt-3 h-1.5"
                  tone={complete ? 'success' : 'accent'}
                />
                <ul className="mt-3 space-y-0.5">
                  {u.lessons.map((l) => {
                    // Bài tiếp theo của cấp: nền nhấn nhạt, biểu tượng phát và nhãn "Tiếp theo" (d-en-home-19)
                    const isNext = nextId === l.id
                    return (
                      <li key={l.id}>
                        <button
                          onClick={() => onOpen(l.id)}
                          className={cx(
                            'group flex w-full items-center gap-2.5 rounded-control px-2 py-1.5 text-left text-body transition',
                            isNext ? 'bg-accent/10 hover:bg-accent/15' : 'hover:bg-surface-2',
                          )}
                          aria-current={isNext ? 'step' : undefined}
                          data-testid={`course-lesson-${l.id}`}
                          data-next={isNext || undefined}
                        >
                          {isNext ? (
                            <PlayCircle className="size-4 shrink-0 text-accent" />
                          ) : (
                            <LessonIcon status={l.status} />
                          )}
                          <span
                            className={cx(
                              'min-w-0 flex-1 truncate',
                              l.completed && 'text-muted',
                              isNext && 'font-semibold',
                            )}
                          >
                            {l.title}
                          </span>
                          {isNext ? (
                            // Cùng cỡ chữ với tên bài để nhãn nằm đúng một dòng với tên
                            <span className="shrink-0 text-body font-semibold text-accent">
                              {L('Next', 'Tiếp theo')}
                            </span>
                          ) : (
                            <ChevronRight className="size-3.5 shrink-0 text-faint opacity-0 transition group-hover:opacity-100" />
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ul>
                {u.testable && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="mt-2"
                    icon={<ShieldCheck className="size-4" />}
                    onClick={() => onTestOut(u.id)}
                    data-testid={`course-testout-${u.id}`}
                  >
                    {L('Already know this? Test out', 'Đã biết rồi? Kiểm tra vượt bài')}
                  </Button>
                )}
              </Card>
            </motion.div>
          )
        })}
      </div>
    </motion.div>
  )
}
