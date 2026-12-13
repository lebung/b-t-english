// Trang Chứng chỉ OCP (luyện thi Java 1Z0-830, PLAN 5.1): thẻ "Nên làm tiếp" là nút chính duy nhất, dải tiến độ,
// danh sách 11 chủ đề (mỗi chủ đề một hàng), các lần thi thử, thông tin kỳ thi một dòng ở cuối trang
import { NAMES } from '@shared/names'
import { Award, BookOpen, CheckCircle2, Dumbbell, ExternalLink, FileCheck2, Shuffle } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { StatStrip } from '@/components/learning'
import { Badge, Button, Card, ErrorState, LoadingBlock, PageHeader, ProgressBar, cx } from '@/components/ui'
import { useFormat, useL } from '@/i18n'
import { api, useApi } from '@/lib/api'
import { certNextStep } from '../../shared/cert'
import { loadMockRun, loadPracticeRun, mockAnswered, mockSecondsLeft } from '../certRuns'
import { CodeNextStep } from '../components/CodeNextStep'
import { pickCodeStep } from '../home'
import { CERT_SOURCE_VI } from '../lessonText'

// Trang chủ luyện thi chứng chỉ Java
export default function CertPage() {
  const L = useL()
  const fmt = useFormat()
  const navigate = useNavigate()
  const { data, error, loading, reload } = useApi('code:certOverview', undefined, [])
  const [runs] = useState(() => ({ mock: loadMockRun(), practice: loadPracticeRun() }))

  if (error) return <ErrorState error={error} onRetry={reload} />
  if (loading || !data) return <LoadingBlock rows={6} />

  const best = data.mocks.reduce<number | null>((m, x) => (m === null || x.percent > m ? x.percent : m), null)
  const read = data.areas.filter((a) => a.lessonRead).length
  const pass = data.exam.passPercent / 100
  // Chỉ phần OCP: bài dở (thi thử, lượt luyện) rồi bước OCP tiếp theo
  const { main } = pickCodeStep({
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
    placementDone: true,
    course: null,
    courseStarted: false,
    cert: certNextStep(data),
    last: 'cert',
  })

  return (
    <div className="space-y-5" data-testid="page-code-cert">
      <PageHeader
        icon={<Award />}
        title={L(NAMES.code.cert.en, NAMES.code.cert.vi)}
        subtitle={`${data.exam.code} – ${data.exam.name}`}
        actions={
          <>
            <Button
              variant="ghost"
              icon={<Shuffle className="size-4" />}
              onClick={() => navigate('/code/cert/practice/all')}
              data-testid="cert-practice-all"
            >
              {L('Mixed practice', 'Luyện ngẫu nhiên')}
            </Button>
            {/* Thi thử là nút thường: nút chính duy nhất của màn đầu là "Nên làm tiếp" (d-code-04) */}
            <Button
              icon={<FileCheck2 className="size-4" />}
              onClick={() => navigate('/code/cert/mock')}
              data-testid="cert-start-mock"
            >
              {L(NAMES.code.mock.en, NAMES.code.mock.vi)} ({data.exam.questions} {L('questions', 'câu')})
            </Button>
          </>
        }
      />

      <CodeNextStep main={main} areas={data.areas} exam={data.exam} testId="cert-next-step" />

      <StatStrip
        label={L('Your progress', 'Tiến độ của bạn')}
        testId="cert-progress"
        items={[
          {
            label: L('Lessons read', 'Bài đã đọc'),
            value: `${read}/${data.areas.length}`,
          },
          {
            label: L('Questions right', 'Câu đã làm đúng'),
            value: `${data.mastered}/${data.totalQuestions}`,
          },
          {
            label: L('Best mock exam', 'Thi thử tốt nhất'),
            value: best === null ? L('not taken yet', 'chưa thi') : `${best}%`,
            tone: best === null ? undefined : best >= data.exam.passPercent ? 'success' : 'warning',
          },
        ]}
      />

      <section aria-labelledby="cert-areas-title">
        <h2 id="cert-areas-title" className="mb-2 text-body-lg font-semibold">
          {L('Exam topics', 'Các chủ đề của đề thi')}
        </h2>
        {/* Mỗi chủ đề một hàng: số, tên, tiến độ, Đọc bài và Luyện tập là nút thường (không còn 11 nút tô đầy) */}
        <Card padding="none" className="divide-y divide-line">
          {data.areas.map((a, i) => (
            <div
              key={a.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
              data-testid={`cert-area-${a.id}`}
            >
              <div className="flex min-w-48 flex-1 items-center gap-3">
                <span
                  className={cx(
                    'flex size-7 shrink-0 items-center justify-center rounded-full text-caption font-semibold',
                    a.lessonRead ? 'bg-success/15 text-success' : 'bg-surface-3 text-text',
                  )}
                  aria-hidden
                >
                  {a.lessonRead ? <CheckCircle2 className="size-4" /> : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="leading-snug font-semibold">{a.title}</div>
                  {a.titleEn !== a.title && <div className="truncate text-caption text-muted">{a.titleEn}</div>}
                </div>
              </div>
              <div className="flex w-44 shrink-0 items-center gap-2 text-caption text-muted tabular-nums">
                <ProgressBar
                  value={a.correct}
                  max={a.questions || 1}
                  className="h-1.5 flex-1"
                  tone={a.accuracy !== null && a.accuracy >= pass ? 'success' : undefined}
                />
                <span className="whitespace-nowrap">
                  {a.correct}/{a.questions}
                </span>
                {a.accuracy !== null && <Badge tone="neutral">{Math.round(a.accuracy * 100)}%</Badge>}
              </div>
              <div className="flex shrink-0 gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<BookOpen className="size-4" />}
                  onClick={() => navigate(`/code/cert/learn/${a.id}`)}
                  data-testid={`cert-lesson-${a.id}`}
                  aria-label={L(`Read lesson: ${a.title}`, `Đọc bài: ${a.title}`)}
                >
                  {L('Read', 'Đọc bài')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Dumbbell className="size-4" />}
                  onClick={() => navigate(`/code/cert/practice/${a.id}`)}
                  disabled={!a.questions}
                  title={a.questions ? undefined : L('No questions in this area yet', 'Chủ đề này chưa có câu hỏi')}
                  data-testid={`cert-practice-${a.id}`}
                  aria-label={L(`Practise: ${a.title}`, `Luyện tập: ${a.title}`)}
                >
                  {L('Practice', 'Luyện tập')}
                </Button>
              </div>
            </div>
          ))}
        </Card>
      </section>

      {data.mocks.length > 0 && (
        <section>
          <h2 className="mb-2 text-body-lg font-semibold">{L('Mock exams', 'Các lần thi thử')}</h2>
          <Card className="divide-y divide-line" padding="none">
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
                <span className="ml-auto text-caption text-muted">{fmt.dateTime(m.createdAt)}</span>
              </button>
            ))}
          </Card>
        </section>
      )}

      {/* Thông tin kỳ thi rút thành một dòng ở cuối trang (PLAN 5.1), cùng nguồn câu hỏi */}
      <footer className="space-y-1 text-caption text-muted" data-testid="cert-exam-info">
        <p>
          {L(
            `${data.exam.code}: ${data.exam.questions} questions · ${data.exam.minutes} minutes · pass from ${data.exam.passPercent}%.`,
            `Kỳ thi ${data.exam.code}: ${data.exam.questions} câu trắc nghiệm · ${data.exam.minutes} phút · đạt từ ${data.exam.passPercent}%.`,
          )}{' '}
          <button
            type="button"
            className="inline-flex items-center gap-1 text-accent hover:underline"
            onClick={() => void api('app:openExternal', { url: data.exam.url }).catch(() => undefined)}
          >
            {L('Official exam page', 'Trang chính thức của Oracle')} <ExternalLink className="size-3" />
          </button>
        </p>
        <p>{L(data.source, CERT_SOURCE_VI)}</p>
      </footer>
    </div>
  )
}
