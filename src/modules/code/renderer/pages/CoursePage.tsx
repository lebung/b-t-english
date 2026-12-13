// Trang chủ lập trình (Hôm nay, PLAN 5.1): một thẻ Việc tiếp theo chọn từ cả Khóa Java và Luyện thi OCP,
// hai dòng tiến độ, bộ chạy Java, rồi bản đồ bài tập khái niệm theo tầng của track Exercism Java
import { NAMES } from '@shared/names'
import { motion } from 'framer-motion'
import { CheckCircle2, Coffee, Compass, ExternalLink, Lock, Play, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, Card, ErrorState, LoadingBlock, PageHeader, ProgressBar, cx, useElementWidth } from '@/components/ui'
import { useL } from '@/i18n'
import { api, useApi } from '@/lib/api'
import { certNextStep } from '../../shared/cert'
import type { ExerciseCard } from '../../shared/track'
import { loadMockRun, loadPracticeRun, mockAnswered, mockSecondsLeft } from '../certRuns'
import { CodeNextStep } from '../components/CodeNextStep'
import { RuntimeCard } from '../components/parts'
import { PracticeSection } from '../components/PracticeSection'
import { useJavaRuntime } from '../components/useRuntime'
import { loadLastTrack, pickCodeStep } from '../home'

const TONE: Record<ExerciseCard['status'], string> = {
  done: 'border-success/50 bg-success/5',
  known: 'border-info/40 bg-info/5',
  open: 'border-accent/60 bg-accent/5 hover:border-accent',
  // Bài khóa: tiêu đề vẫn đọc được (chữ phụ), chỉ nhãn khái niệm và thanh tiến độ mờ đi (d-code-16)
  locked: 'border-line bg-surface',
}

// Một ô bài tập trên bản đồ
function Node({ e, onOpen }: { e: ExerciseCard; onOpen: () => void }) {
  const L = useL()
  const locked = e.status === 'locked'
  return (
    <motion.button
      type="button"
      whileTap={locked ? undefined : { scale: 0.98 }}
      onClick={onOpen}
      disabled={locked}
      data-testid={`code-exercise-${e.slug}`}
      data-status={e.status}
      className={cx(
        'flex h-full w-full flex-col gap-2 rounded-card border p-4 text-left transition',
        TONE[e.status],
        locked && 'cursor-not-allowed',
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className={cx('leading-snug font-semibold', locked && 'text-muted')}>{e.name}</div>
          {/* Tên tiếng Anh chỉ khi khác tên hiển thị (như bài luyện thêm) */}
          {e.nameEn !== e.name && <div className="truncate text-caption text-muted">{e.nameEn}</div>}
        </div>
        {e.status === 'done' ? (
          <CheckCircle2 className="size-5 shrink-0 text-success" />
        ) : e.status === 'known' ? (
          <Sparkles className="size-5 shrink-0 text-info" />
        ) : locked ? (
          <Lock className="size-4 shrink-0 text-faint" />
        ) : (
          <Play className="size-4 shrink-0 text-accent" />
        )}
      </div>
      <div className={cx('flex flex-wrap gap-1', locked && 'opacity-60')}>
        {e.concepts.map((c) => (
          <span key={c.slug} className="rounded-control bg-surface-3 px-1.5 py-px text-caption text-muted">
            {c.name}
          </span>
        ))}
      </div>
      {/* Thanh tiến độ dính đáy thẻ: các thẻ cùng hàng thẳng nhau dù nhãn một hay hai dòng */}
      <div className={cx('mt-auto flex items-center gap-2 text-caption text-muted', locked && 'opacity-60')}>
        <ProgressBar value={e.bestTasks} max={e.tasks || 1} className="h-1 flex-1" tone="success" />
        {e.bestTasks}/{e.tasks}
        {e.status === 'known' && <span className="text-info">{L('known', 'đã biết')}</span>}
      </div>
    </motion.button>
  )
}

// Số cột của bản đồ theo bề rộng vùng nội dung (1024: 2 cột, từ khoảng 1240: 3 cột)
const mapCols = (w: number) => (w >= 880 ? 3 : w >= 520 ? 2 : 1)

// Bản đồ bài tập: các tầng ít thẻ xếp cạnh nhau trên cùng lưới cột (không để trống nửa hàng), tầng nhiều thẻ
// chiếm trọn hàng. Lưới con dùng đúng số cột và khoảng cách của lưới ngoài nên mọi thẻ thẳng cột với nhau.
function CourseMap({ exercises, onOpen }: { exercises: ExerciseCard[]; onOpen: (slug: string) => void }) {
  const L = useL()
  const { ref, width } = useElementWidth<HTMLDivElement>(720)
  const cols = mapCols(width)
  const floors = useMemo(() => {
    const m = new Map<number, ExerciseCard[]>()
    for (const e of exercises) m.set(e.depth, [...(m.get(e.depth) ?? []), e])
    return [...m.entries()].sort((a, b) => a[0] - b[0])
  }, [exercises])
  return (
    <div
      ref={ref}
      className="grid gap-x-3 gap-y-5"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      data-testid="code-map"
      data-cols={cols}
    >
      {floors.map(([depth, list]) => {
        const span = Math.min(list.length, cols)
        return (
          <section
            key={depth}
            aria-labelledby={`code-floor-${depth}`}
            className="flex min-w-0 flex-col"
            style={{ gridColumn: `span ${span} / span ${span}` }}
          >
            <h2 id={`code-floor-${depth}`} className="mb-2 text-caption font-semibold text-muted">
              {L(`Floor ${depth + 1}`, `Tầng ${depth + 1}`)}
            </h2>
            <div
              className="grid flex-1 auto-rows-fr gap-3"
              style={{ gridTemplateColumns: `repeat(${span}, minmax(0, 1fr))` }}
            >
              {list.map((e) => (
                <Node key={e.slug} e={e} onOpen={() => onOpen(e.slug)} />
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

// Một dòng tiến độ của một lộ trình
function TrackRow({
  label,
  value,
  max,
  text,
  testId,
}: {
  label: string
  value: number
  max: number
  text: string
  testId: string
}) {
  return (
    <div data-testid={testId}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-body font-semibold">{label}</span>
        <span className="text-body whitespace-nowrap text-muted tabular-nums">{text}</span>
      </div>
      <ProgressBar value={value} max={max || 1} className="mt-1.5" tone="success" />
    </div>
  )
}

// Trang Hôm nay của chế độ Lập trình
export default function CoursePage() {
  const L = useL()
  const navigate = useNavigate()
  const { data, error, loading, reload } = useApi('code:overview', undefined, [])
  // Tổng quan OCP để chọn việc từ cả hai lộ trình; lỗi thì thẻ chỉ dùng Khóa Java
  const cert = useApi('code:certOverview', undefined, [])
  const rt = useJavaRuntime()
  const [last] = useState(loadLastTrack)
  const [runs] = useState(() => ({ mock: loadMockRun(), practice: loadPracticeRun() }))

  if (error) return <ErrorState error={error} onRetry={reload} />
  if (loading || !data || (cert.loading && !cert.data)) return <LoadingBlock rows={6} />

  const p = data.progress
  const c = cert.data
  const { main, other } = pickCodeStep({
    mock: runs.mock
      ? {
          answered: mockAnswered(runs.mock),
          total: runs.mock.mock.questions.length,
          minutesLeft: Math.ceil(mockSecondsLeft(runs.mock) / 60),
        }
      : null,
    practice: runs.practice
      ? {
          area: runs.practice.area,
          checked: Object.keys(runs.practice.checked).length,
          total: runs.practice.questions.length,
        }
      : null,
    placementDone: data.placementDone,
    course: data.next,
    courseStarted: p.done + p.known > 0,
    cert: c ? certNextStep(c) : null,
    last,
  })
  const read = c ? c.areas.filter((a) => a.lessonRead).length : 0

  return (
    <div className="space-y-5" data-testid="page-code">
      <PageHeader
        icon={<Coffee />}
        title={L(NAMES.code.today.en, NAMES.code.today.vi)}
        subtitle={L(
          'Java course with real exercises checked by tests, and OCP 1Z0-830 exam prep.',
          'Khóa Java với bài tập thật được chấm bằng test, và luyện thi OCP 1Z0-830.',
        )}
        actions={
          /* "Xếp lớp" không còn ở thanh bên (PLAN 3.2): trước khi xếp lớp là thẻ Việc tiếp theo, sau đó là nút làm lại */
          data.placementDone && (
            <Button
              variant="ghost"
              icon={<Compass className="size-4" />}
              onClick={() => navigate('/code/placement')}
              data-testid="code-redo-placement"
            >
              {L(NAMES.code.placement.en, NAMES.code.placement.vi)}
            </Button>
          )
        }
      />

      <CodeNextStep
        main={main}
        other={other}
        areas={c?.areas ?? []}
        exam={c?.exam ?? null}
        testId={main.what === 'placement' ? 'code-placement-cta' : 'code-next-step'}
        links={
          main.what === 'placement'
            ? [
                {
                  label: L("I'm new to Java", 'Tôi mới bắt đầu'),
                  onClick: () => void api('code:finishPlacement', { known: [] }).then(() => reload()),
                  testId: 'code-skip-placement',
                },
              ]
            : []
        }
      />

      {/* Thẻ Bộ chạy Java khi chưa có Java cao gấp đôi thẻ tiến độ: xếp chồng, rộng hết hàng (duyệt GĐ5 1024) */}
      <div
        className={cx(
          'grid items-start gap-4',
          (rt.status.state === 'ready' || rt.status.state === 'checking') && 'md:grid-cols-[1.2fr_1fr]',
        )}
      >
        <Card padding="sm" className="space-y-4" data-testid="code-progress">
          <TrackRow
            label={L(NAMES.code.course.en, NAMES.code.course.vi)}
            value={p.done + p.known}
            max={p.total}
            text={L(`${p.done + p.known}/${p.total} exercises`, `${p.done + p.known}/${p.total} bài`)}
            testId="code-progress-course"
          />
          {c && (
            <TrackRow
              label={L(NAMES.code.cert.en, NAMES.code.cert.vi)}
              value={c.mastered}
              max={c.totalQuestions}
              text={L(
                `${read}/${c.areas.length} lessons · ${c.mastered}/${c.totalQuestions} right`,
                `${read}/${c.areas.length} bài · ${c.mastered}/${c.totalQuestions} câu đúng`,
              )}
              testId="code-progress-cert"
            />
          )}
        </Card>
        <RuntimeCard status={rt.status} onInstall={rt.install} onRefresh={rt.refresh} />
      </div>

      <CourseMap exercises={data.exercises} onOpen={(slug) => navigate(`/code/${slug}`)} />

      <PracticeSection items={data.practice} />

      <Card className="text-caption text-muted">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="neutral">{data.source.license}</Badge>
          {L('Course content', 'Nội dung khóa học')}: {data.source.name} – {data.source.copyright}.{' '}
          {L('Vietnamese translation: B&T English.', 'Bản dịch tiếng Việt: B&T English.')}
          <button
            type="button"
            className="inline-flex items-center gap-1 text-accent hover:underline"
            onClick={() => void api('app:openExternal', { url: data.source.repo }).catch(() => undefined)}
          >
            github.com/exercism/java <ExternalLink className="size-3" />
          </button>
          {p.done + p.known === p.total && (
            <span className="ml-auto font-medium text-success">
              {L('Course complete!', `Đã hoàn thành cả ${NAMES.code.course.vi}!`)}
            </span>
          )}
        </div>
      </Card>
    </div>
  )
}
