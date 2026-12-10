// Lộ trình khóa học A1 → C2: unit, bài và tiến độ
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
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { Cefr } from '@shared/content'
import { CEFR_LEVELS } from '@shared/content'
import {
  Badge,
  Button,
  Card,
  CefrBadge,
  ErrorState,
  LoadingBlock,
  PageHeader,
  ProgressBar,
  ProgressRing,
  TabList,
  cx,
} from '@/components/ui'
import { SectionTabs } from '@/components/shell/SectionTabs'
import { useL, useTx } from '@/i18n'
import { useApi } from '@/lib/api'
import type { CourseLessonStatus, CourseLevelView } from '../../contract'
import { UnitTestModal, type TestTarget } from '../components/UnitTestModal'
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

  return (
    <div data-testid="page-journey">
      <UnitTestModal target={testTarget} onClose={() => setTestTarget(null)} onPassed={() => void course.reload()} />
      <SectionTabs section="journey" />
      <PageHeader
        icon={<GraduationCap />}
        title={L('Course', 'Giáo trình')}
        subtitle={L(
          'A complete A1 → C2 syllabus. Each lesson is a short session: words, listening, speaking and a quick check.',
          'Giáo trình đầy đủ từ A1 đến C2. Mỗi bài là một phiên ngắn: học từ, nghe, nói và câu hỏi nhanh.',
        )}
        actions={
          course.data && (
            <div className="flex items-center gap-3 rounded-card border border-line bg-surface px-4 py-2">
              <ProgressRing
                value={course.data.total ? course.data.completed / course.data.total : 0}
                size={44}
                stroke={4}
              >
                <span className="text-caption">
                  {course.data.total ? Math.round((course.data.completed / course.data.total) * 100) : 0}%
                </span>
              </ProgressRing>
              <div className="text-caption text-muted">
                <div className="font-semibold text-text tabular-nums">
                  {course.data.completed}/{course.data.total}
                </div>
                {L('lessons done', 'bài đã học')}
              </div>
            </div>
          )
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
  recommended,
  onOpen,
  onTestOut,
  onCheckpoint,
}: {
  level: CourseLevelView
  recommended: boolean
  onOpen: (lessonId: string) => void
  onTestOut: (unitId: string) => void
  onCheckpoint: (cefr: Cefr) => void
}) {
  const L = useL()
  const tx = useTx()
  const info = CEFR_INFO[level.cefr]
  // bài chưa xong đầu tiên là chỗ "tiếp tục" trỏ tới
  const next = level.units.flatMap((u) => u.lessons).find((l) => !l.completed)
  return (
    <motion.div key={level.cefr} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
      {/* Đầu cấp (PLAN 4.1, d-en-home-19): tên cấp trên cùng; dưới là mô tả (trái) và tiến độ + nút chính (phải).
          Vùng hẹp thì khối tiến độ lên trước mô tả để nút chính không rơi xuống dưới nút phụ. */}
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
            {next && (
              <Button
                variant="primary"
                className="mt-3 w-full"
                onClick={() => onOpen(next.id)}
                title={next.title}
                data-testid="course-continue"
              >
                {level.completed ? L('Continue', 'Học tiếp') : L('Start level', 'Bắt đầu cấp độ')}{' '}
                <ChevronRight className="size-4" />
              </Button>
            )}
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
                    const isNext = next?.id === l.id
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
