// Code module home: the Java course path (chapters → lessons, unlocked one after another), progress and the
// Java runtime card.
import { Award, CheckCircle2, Coffee, Lock, Play, Rocket, Star } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, Card, ErrorState, LoadingBlock, PageHeader, ProgressBar, cx } from '@/components/ui'
import { useL } from '@/i18n'
import { useApi } from '@/lib/api'
import type { CodeLessonCard } from '../../shared/types'
import { RuntimeCard } from '../components/parts'
import { useJavaRuntime } from '../components/useRuntime'

function Stars({ score }: { score: number | null }) {
  if (score === null) return null
  const n = score >= 0.9 ? 3 : score >= 0.6 ? 2 : 1
  return (
    <span className="inline-flex" aria-label={`${n}/3`}>
      {[0, 1, 2].map((i) => (
        <Star key={i} className={cx('size-3.5', i < n ? 'fill-warning text-warning' : 'text-faint')} />
      ))}
    </span>
  )
}

function LessonRow({ l, n, onOpen }: { l: CodeLessonCard; n: number; onOpen: () => void }) {
  const L = useL()
  const locked = l.status === 'locked'
  return (
    <button
      type="button"
      disabled={locked}
      onClick={onOpen}
      data-testid={`code-lesson-${l.id}`}
      className={cx(
        'flex w-full items-center gap-4 rounded-xl border p-3 text-left transition',
        locked
          ? 'cursor-not-allowed border-line opacity-60'
          : l.status === 'new'
            ? 'border-accent/50 bg-accent/5 hover:border-accent'
            : 'border-line hover:border-line-strong',
      )}
    >
      <div
        className={cx(
          'flex size-10 shrink-0 items-center justify-center rounded-full font-semibold',
          l.status === 'done'
            ? 'bg-success/15 text-success'
            : l.status === 'new'
              ? 'bg-accent text-accent-ink'
              : 'bg-surface-3 text-faint',
        )}
      >
        {l.status === 'done' ? (
          <CheckCircle2 className="size-5" />
        ) : locked ? (
          <Lock className="size-4" />
        ) : l.project ? (
          <Rocket className="size-5" />
        ) : (
          n
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 font-medium">
          {l.title}
          {l.project && <Badge tone="accent">{L('Project', 'Dự án')}</Badge>}
        </div>
        <div className="truncate text-xs text-muted">
          {l.titleEn} · {l.minutes} {L('min', 'phút')}
        </div>
      </div>
      <Stars score={l.best} />
      {l.status === 'new' && <Play className="size-4 text-accent" />}
    </button>
  )
}

export default function CoursePage() {
  const L = useL()
  const navigate = useNavigate()
  const { data, error, loading, reload } = useApi('code:overview', undefined, [])
  const rt = useJavaRuntime()

  return (
    <div className="mx-auto max-w-4xl" data-testid="page-code">
      <PageHeader
        icon={<Coffee />}
        title={L('Learn Java', 'Lập trình Java')}
        subtitle={L(
          'Short, hands-on lessons following the Oracle Java certification topics.',
          'Bài ngắn, thực hành liên tục, theo chủ đề thi chứng chỉ Java của Oracle.',
        )}
        actions={
          data?.next ? (
            <Button
              variant="primary"
              icon={<Play className="size-4" />}
              onClick={() => navigate(`/code/${data.next?.id}`)}
              data-testid="code-continue"
            >
              {data.totals.done ? L('Continue', 'Học tiếp') : L('Start', 'Bắt đầu học')}
            </Button>
          ) : undefined
        }
      />
      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && !data && <LoadingBlock rows={4} />}
      {data && (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-[1fr_1.2fr]">
            <Card>
              <div className="flex items-center gap-2 text-sm text-muted">
                <Award className="size-4 text-accent" />
                {L('Your progress', 'Tiến độ của bạn')}
              </div>
              <div className="mt-2 font-display text-3xl font-semibold">
                {data.totals.done}/{data.totals.lessons}
                <span className="ml-2 text-base font-normal text-muted">{L('lessons', 'bài')}</span>
              </div>
              <ProgressBar value={data.totals.done} max={data.totals.lessons || 1} className="mt-3" tone="success" />
              {data.next && (
                <div className="mt-3 text-sm text-muted">
                  {L('Next', 'Tiếp theo')}: <span className="text-text">{data.next.title}</span>
                </div>
              )}
            </Card>
            <RuntimeCard status={rt.status} onInstall={rt.install} onRefresh={rt.refresh} />
          </div>

          {data.chapters.map((ch) => (
            <Card key={ch.id} data-testid="code-chapter">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-medium tracking-wide text-accent uppercase">
                    {L(`Chapter ${ch.order}`, `Chương ${ch.order}`)}
                  </div>
                  <h2 className="font-display text-xl font-semibold">{ch.title}</h2>
                  <p className="mt-1 max-w-xl text-sm text-muted">{ch.summary}</p>
                </div>
                <div className="text-right">
                  <Badge tone="info">{ch.exam}</Badge>
                  <div className="mt-2 text-sm text-muted">
                    {ch.done}/{ch.lessons.length} {L('done', 'đã xong')}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                {ch.lessons.map((l, i) => (
                  <LessonRow key={l.id} l={l} n={i + 1} onOpen={() => navigate(`/code/${l.id}`)} />
                ))}
              </div>
            </Card>
          ))}
          <p className="text-xs text-faint">
            {L(
              'Lessons and questions are original; they follow the topic list Oracle publishes for its Java exams.',
              'Bài học và câu hỏi do B&T English tự biên soạn, bám theo danh sách chủ đề Oracle công bố cho các kỳ thi Java.',
            )}
          </p>
        </div>
      )}
    </div>
  )
}
