// Trang chủ luyện thi Java 1Z0-830: thông tin kỳ thi, thẻ từng mảng, thi thử và lịch sử
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Dumbbell,
  ExternalLink,
  FileCheck2,
  ListChecks,
  Shuffle,
  Target,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, Card, ErrorState, LoadingBlock, PageHeader, ProgressBar, cx } from '@/components/ui'
import { useFormat, useL } from '@/i18n'
import { api, useApi } from '@/lib/api'
import { certNextStep } from '../../shared/cert'

// Trang chủ luyện thi chứng chỉ Java
export default function CertPage() {
  const L = useL()
  const fmt = useFormat()
  const navigate = useNavigate()
  const { data, error, loading, reload } = useApi('code:certOverview', undefined, [])

  if (error) return <ErrorState error={error} onRetry={reload} />
  if (loading || !data) return <LoadingBlock rows={6} />

  const best = data.mocks.reduce<number | null>((m, x) => (m === null || x.percent > m ? x.percent : m), null)
  const read = data.areas.filter((a) => a.lessonRead).length
  const step = certNextStep(data)
  const stepText =
    step.kind === 'lesson'
      ? L(`Read the lesson "${step.title}"`, `Học bài "${step.title}"`)
      : step.kind === 'practice'
        ? step.accuracy !== null && step.accuracy < data.exam.passPercent / 100
          ? L(
              `Practise "${step.title}" – ${Math.round(step.accuracy * 100)}% right so far, below the pass mark`,
              `Luyện thêm "${step.title}" – mới đúng ${Math.round(step.accuracy * 100)}%, dưới mức đạt`,
            )
          : L(`Practise "${step.title}" – questions you have not tried yet`, `Luyện "${step.title}" – còn câu chưa làm`)
        : data.mocks.length
          ? L(
              'Every area is above the pass mark: sit another mock exam',
              'Mọi chủ đề đều trên mức đạt: thi thử thêm một lần',
            )
          : L('Lessons done: sit your first timed mock exam', 'Đã học xong các bài: thi thử lần đầu có tính giờ')
  const stepGo = () =>
    navigate(
      step.kind === 'lesson'
        ? `/code/cert/learn/${step.area}`
        : step.kind === 'practice'
          ? `/code/cert/practice/${step.area}`
          : '/code/cert/mock',
    )

  return (
    <div className="mx-auto max-w-5xl space-y-5" data-testid="page-code-cert">
      <PageHeader
        icon={<Award />}
        title={L('Java certification (OCP)', 'Chứng chỉ Java (OCP)')}
        subtitle={`${data.exam.code} – ${data.exam.name}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              icon={<Shuffle className="size-4" />}
              onClick={() => navigate('/code/cert/practice/all')}
              data-testid="cert-practice-all"
            >
              {L('Mixed practice', 'Luyện ngẫu nhiên')}
            </Button>
            <Button
              variant="primary"
              icon={<FileCheck2 className="size-4" />}
              onClick={() => navigate('/code/cert/mock')}
              data-testid="cert-start-mock"
            >
              {L('Mock exam', 'Thi thử')} ({data.exam.questions} {L('questions', 'câu')})
            </Button>
          </div>
        }
      />

      <Card className="flex flex-wrap items-center gap-3 border-accent/40 bg-accent/5" data-testid="cert-next-step">
        <Target className="size-6 shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <div className="text-caption font-semibold text-muted">{L('Next step', 'Nên làm tiếp')}</div>
          <div className="font-semibold">{stepText}</div>
        </div>
        <Button variant="primary" onClick={stepGo} data-testid="cert-next-step-go">
          {L('Go', 'Bắt đầu')}
        </Button>
      </Card>

      <div className="grid gap-4 md:grid-cols-[1.2fr_1fr]">
        <Card>
          <div className="text-body font-semibold">{L('About the exam', 'Về kỳ thi')}</div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div>
              <ListChecks className="mx-auto size-5 text-accent" />
              <div className="mt-1 font-display text-subtitle font-semibold">{data.exam.questions}</div>
              <div className="text-caption text-muted">{L('questions', 'câu trắc nghiệm')}</div>
            </div>
            <div>
              <Clock className="mx-auto size-5 text-accent" />
              <div className="mt-1 font-display text-subtitle font-semibold">{data.exam.minutes}</div>
              <div className="text-caption text-muted">{L('minutes', 'phút')}</div>
            </div>
            <div>
              <Award className="mx-auto size-5 text-accent" />
              <div className="mt-1 font-display text-subtitle font-semibold">{data.exam.passPercent}%</div>
              <div className="text-caption text-muted">{L('to pass', 'để đạt')}</div>
            </div>
          </div>
          <p className="mt-3 text-caption text-muted">
            {L(
              'Facts from the official exam page. Study each area below, practise until most answers are right, then sit a timed mock.',
              'Thông tin từ trang chính thức của kỳ thi. Học từng chủ đề bên dưới, luyện đến khi đúng phần lớn, rồi thi thử có tính giờ.',
            )}{' '}
            <button
              type="button"
              className="inline-flex items-center gap-1 text-accent hover:underline"
              onClick={() => void api('app:openExternal', { url: data.exam.url }).catch(() => undefined)}
            >
              Oracle <ExternalLink className="size-3" />
            </button>
          </p>
        </Card>
        <Card>
          <div className="text-body font-semibold">{L('Your progress', 'Tiến độ của bạn')}</div>
          <div className="mt-3 space-y-3 text-body">
            <div>
              <div className="flex justify-between text-caption text-muted">
                <span>{L('Lessons read', 'Bài học đã đọc')}</span>
                <span>
                  {read}/{data.areas.length}
                </span>
              </div>
              <ProgressBar value={read} max={data.areas.length} className="mt-1" />
            </div>
            <div>
              <div className="flex justify-between text-caption text-muted">
                <span>{L('Questions mastered', 'Câu đã làm đúng')}</span>
                <span>
                  {data.mastered}/{data.totalQuestions}
                </span>
              </div>
              <ProgressBar value={data.mastered} max={data.totalQuestions || 1} className="mt-1" tone="success" />
            </div>
            <div className="text-caption text-muted">
              {L('Best mock exam', 'Thi thử tốt nhất')}:{' '}
              {best === null ? (
                L('not taken yet', 'chưa thi')
              ) : (
                <span className={cx('font-semibold', best >= data.exam.passPercent ? 'text-success' : 'text-warning')}>
                  {best}%
                </span>
              )}
            </div>
          </div>
        </Card>
      </div>

      <section>
        <h2 className="mb-2 text-body font-semibold tracking-wide text-faint uppercase">
          {L('Exam topics', 'Các chủ đề của đề thi')}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {data.areas.map((a, i) => (
            <Card key={a.id} className="flex flex-col gap-3" data-testid={`cert-area-${a.id}`}>
              <div className="flex items-start gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-3 text-body font-semibold">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="leading-snug font-semibold">{a.title}</div>
                  <div className="truncate text-caption text-muted">{a.titleEn}</div>
                </div>
                {a.lessonRead && <CheckCircle2 className="size-5 shrink-0 text-success" />}
              </div>
              <div className="flex items-center gap-2 text-caption text-muted">
                <ProgressBar
                  value={a.correct}
                  max={a.questions || 1}
                  className="h-1.5 flex-1"
                  tone={a.accuracy !== null && a.accuracy >= 0.68 ? 'success' : undefined}
                />
                {a.correct}/{a.questions}
                {a.accuracy !== null && <Badge tone="neutral">{Math.round(a.accuracy * 100)}%</Badge>}
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant={a.lessonRead ? 'ghost' : 'primary'}
                  icon={<BookOpen className="size-4" />}
                  onClick={() => navigate(`/code/cert/learn/${a.id}`)}
                  data-testid={`cert-lesson-${a.id}`}
                >
                  {L('Lesson', 'Bài học')}
                </Button>
                <Button
                  size="sm"
                  variant={a.lessonRead ? 'primary' : 'ghost'}
                  icon={<Dumbbell className="size-4" />}
                  onClick={() => navigate(`/code/cert/practice/${a.id}`)}
                  disabled={!a.questions}
                  data-testid={`cert-practice-${a.id}`}
                >
                  {L('Practice', 'Luyện tập')}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {data.mocks.length > 0 && (
        <section>
          <h2 className="mb-2 text-body font-semibold tracking-wide text-faint uppercase">
            {L('Mock exams', 'Các lần thi thử')}
          </h2>
          <Card className="divide-y divide-line p-0">
            {data.mocks.map((m) => (
              <button
                key={m.attemptId}
                type="button"
                className="flex w-full items-center gap-3 px-4 py-3 text-left text-body hover:bg-surface-2"
                onClick={() => navigate(`/code/cert/result/${m.attemptId}`)}
                data-testid="cert-mock-row"
              >
                <Badge tone={m.passed ? 'success' : 'warning'}>
                  {m.passed ? L('Pass', 'Đạt') : L('Fail', 'Chưa đạt')}
                </Badge>
                <span className="font-semibold">{m.percent}%</span>
                <span className="text-muted">
                  {m.correct}/{m.total}
                </span>
                <span className="ml-auto text-caption text-faint">{fmt.dateTime(m.createdAt)}</span>
              </button>
            ))}
          </Card>
        </section>
      )}

      <Card className="text-caption text-muted">{data.source}</Card>
    </div>
  )
}
