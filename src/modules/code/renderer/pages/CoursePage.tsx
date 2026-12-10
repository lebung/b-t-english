// Trang chủ lập trình: track Exercism Java dạng bản đồ bài tập khái niệm theo tầng
import { NAMES } from '@shared/names'
import { motion } from 'framer-motion'
import { Award, CheckCircle2, Coffee, Compass, ExternalLink, Lock, Play, Sparkles } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, Card, ErrorState, LoadingBlock, PageHeader, ProgressBar, cx } from '@/components/ui'
import { useL } from '@/i18n'
import { api, useApi } from '@/lib/api'
import type { ExerciseCard } from '../../shared/track'
import { RuntimeCard } from '../components/parts'
import { PracticeSection } from '../components/PracticeSection'
import { useJavaRuntime } from '../components/useRuntime'

const TONE: Record<ExerciseCard['status'], string> = {
  done: 'border-success/50 bg-success/5',
  known: 'border-info/40 bg-info/5',
  open: 'border-accent/60 bg-accent/5 hover:border-accent hover:-translate-y-0.5',
  locked: 'border-line opacity-60',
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
        'flex w-full flex-col gap-2 rounded-card border p-4 text-left transition',
        TONE[e.status],
        locked && 'cursor-not-allowed',
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="leading-snug font-semibold">{e.name}</div>
          <div className="truncate text-caption text-muted">{e.nameEn}</div>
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
      <div className="flex flex-wrap gap-1">
        {e.concepts.map((c) => (
          <span key={c.slug} className="rounded-control bg-surface-3 px-1.5 py-px text-caption text-muted">
            {c.name}
          </span>
        ))}
      </div>
      <div className="flex items-center gap-2 text-caption text-faint">
        <ProgressBar value={e.bestTasks} max={e.tasks || 1} className="h-1 flex-1" tone="success" />
        {e.bestTasks}/{e.tasks}
        {e.status === 'known' && <span className="text-info">{L('known', 'đã biết')}</span>}
      </div>
    </motion.button>
  )
}

// Trang bản đồ khái niệm của track
export default function CoursePage() {
  const L = useL()
  const navigate = useNavigate()
  const { data, error, loading, reload } = useApi('code:overview', undefined, [])
  const rt = useJavaRuntime()

  if (error) return <ErrorState error={error} onRetry={reload} />
  if (loading || !data) return <LoadingBlock rows={6} />

  const floors = new Map<number, ExerciseCard[]>()
  for (const e of data.exercises) floors.set(e.depth, [...(floors.get(e.depth) ?? []), e])
  const p = data.progress

  return (
    <div className="space-y-5" data-testid="page-code">
      <PageHeader
        icon={<Coffee />}
        title={L(NAMES.common.today.en, NAMES.common.today.vi)}
        subtitle={L(
          'Java course (Exercism track): short lessons, real exercises checked by tests.',
          'Khóa Java (giáo trình Exercism): bài ngắn, bài tập thật được chấm bằng test.',
        )}
        actions={
          <>
            {/* "Xếp lớp" không còn ở thanh bên (PLAN 3.2): trước khi xếp lớp là thẻ mời bên dưới, sau đó là nút làm lại */}
            {data.placementDone && (
              <Button
                variant="ghost"
                icon={<Compass className="size-4" />}
                onClick={() => navigate('/code/placement')}
                data-testid="code-redo-placement"
              >
                {L('Placement', 'Xếp lớp')}
              </Button>
            )}
            {data.next && (
              <Button
                variant="primary"
                icon={<Play className="size-4" />}
                onClick={() => navigate(`/code/${data.next?.slug}`)}
                data-testid="code-continue"
              >
                {p.done ? L('Continue', 'Học tiếp') : L('Start', 'Bắt đầu')}: {data.next.name}
              </Button>
            )}
          </>
        }
      />

      {!data.placementDone && (
        <Card className="flex flex-wrap items-center gap-4" tone="info" data-testid="code-placement-cta">
          <Compass className="size-8 shrink-0 text-info" />
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{L('Already know some Java?', 'Bạn đã biết chút Java?')}</div>
            <p className="text-body text-muted">
              {L(
                'A short placement (about 5 minutes) marks what you already know, so you never redo it.',
                'Làm bài xếp lớp ngắn (khoảng 5 phút) để đánh dấu phần đã biết – không phải học lại.',
              )}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="primary" onClick={() => navigate('/code/placement')} data-testid="code-start-placement">
              {L('Take the placement', 'Làm bài xếp lớp')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => void api('code:finishPlacement', { known: [] }).then(() => reload())}
              data-testid="code-skip-placement"
            >
              {L("I'm new to Java", 'Tôi mới bắt đầu')}
            </Button>
          </div>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-[1fr_1.2fr]">
        <Card>
          <div className="flex items-center gap-3">
            <div className="flex size-12 items-center justify-center rounded-card bg-info/15 font-display text-subtitle font-bold text-info">
              {p.level}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-body text-muted">{L('Programming level', 'Cấp độ lập trình')}</div>
              <ProgressBar value={p.xpIntoLevel} max={p.xpForNextLevel} className="mt-1.5" />
              <div className="mt-1 text-caption text-faint">
                {p.xpIntoLevel}/{p.xpForNextLevel} XP
              </div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-body">
            <div>
              <div className="font-display text-subtitle font-semibold">{p.done}</div>
              <div className="text-caption text-muted">{L('done', 'đã làm')}</div>
            </div>
            <div>
              <div className="font-display text-subtitle font-semibold">{p.known}</div>
              <div className="text-caption text-muted">{L('already known', 'đã biết sẵn')}</div>
            </div>
            <div>
              <div className="font-display text-subtitle font-semibold">
                {p.mastered}/{p.concepts}
              </div>
              <div className="text-caption text-muted">{L('concepts', 'khái niệm')}</div>
            </div>
          </div>
        </Card>
        <RuntimeCard status={rt.status} onInstall={rt.install} onRefresh={rt.refresh} />
      </div>

      {[...floors.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([depth, list]) => (
          <section key={depth}>
            <div className="mb-2 flex items-center gap-2 text-caption font-semibold text-muted">
              <span className="flex size-6 items-center justify-center rounded-full bg-surface-3 text-text">
                {depth + 1}
              </span>
              {L(`Floor ${depth + 1}`, `Tầng ${depth + 1}`)}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((e) => (
                <Node key={e.slug} e={e} onOpen={() => navigate(`/code/${e.slug}`)} />
              ))}
            </div>
          </section>
        ))}

      <PracticeSection items={data.practice} />

      <Card className="flex flex-wrap items-center gap-4" tone="warning" data-testid="code-cert-cta">
        <Award className="size-8 shrink-0 text-warning" />
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{L('Aiming for a Java certificate?', 'Muốn lấy chứng chỉ Java?')}</div>
          <p className="text-body text-muted">
            {L(
              'Prepare for Oracle 1Z0-830 (Java SE 21 Developer Professional): lessons for the 11 exam topics, 280 verified questions and timed mock exams.',
              'Luyện thi Oracle 1Z0-830 (Java SE 21 Developer Professional): bài học cho 11 chủ đề của đề thi, 280 câu hỏi đã kiểm chứng và thi thử có tính giờ.',
            )}
          </p>
        </div>
        <Button variant="primary" icon={<Award className="size-4" />} onClick={() => navigate('/code/cert')}>
          {L('OCP certification', 'Luyện thi OCP')}
        </Button>
      </Card>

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
              {L('Track complete!', 'Đã hoàn thành cả lộ trình!')}
            </span>
          )}
        </div>
      </Card>
    </div>
  )
}
