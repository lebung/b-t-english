// Lịch sử & Phân tích OCP (máy tính): các lượt thi thử, độ đúng theo mảng, mở lại kết quả cũ và lối luyện mảng yếu
import { NAMES } from '@shared/names'
import { BarChart3, ChevronRight, FileCheck2, Target, Timer } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { StatStrip } from '@/components/learning'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingBlock,
  PageHeader,
  ProgressBar,
  Section,
  StretchedButton,
} from '@/components/ui'
import { useFormat, useL } from '@/i18n'
import { useApi } from '@/lib/api'

const formatClock = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds))
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

// Trang Lịch sử & Phân tích chứng chỉ Java OCP (/code/history)
export default function CertHistoryPage() {
  const L = useL()
  const fmt = useFormat()
  const navigate = useNavigate()
  const { data, error, loading, reload } = useApi('code:certOverview', undefined, [])

  if (error) return <ErrorState error={error} onRetry={reload} />
  if (loading || !data) return <LoadingBlock rows={6} />

  const passPct = data.exam.passPercent
  const passRatio = passPct / 100
  const best = data.mocks.reduce<number | null>((m, x) => (m === null || x.percent > m ? x.percent : m), null)
  const avg = data.mocks.length ? Math.round(data.mocks.reduce((s, x) => s + x.percent, 0) / data.mocks.length) : null
  const answeredTotal = data.areas.reduce((s, a) => s + a.answered, 0)
  const weakest = [...data.areas]
    .filter((a) => a.accuracy !== null && a.accuracy < passRatio && a.questions > 0)
    .sort((a, b) => (a.accuracy ?? 0) - (b.accuracy ?? 0))[0]

  return (
    <div data-testid="page-code-history">
      <PageHeader
        icon={<BarChart3 />}
        title={L(NAMES.code.historyAnalytics.en, NAMES.code.historyAnalytics.vi)}
        subtitle={L(
          `OCP ${data.exam.code} mock exam attempts and accuracy by topic area.`,
          `Các lượt thi thử OCP ${data.exam.code} và độ đúng theo từng mảng.`,
        )}
        actions={
          data.mocks.length > 0 && (
            <Button
              icon={<FileCheck2 className="size-4" />}
              onClick={() => navigate('/code/cert/mock')}
              data-testid="code-history-new-mock"
            >
              {L('New mock exam', 'Thi thử lần mới')}
            </Button>
          )
        }
      />

      {data.mocks.length > 0 && (
        <div className="mb-6">
          <StatStrip
            label={L('Mock exam summary', 'Tóm tắt thi thử')}
            testId="code-history-stats"
            items={[
              { label: L('Attempts', 'Số lượt thi'), value: data.mocks.length },
              {
                label: L('Best score', 'Điểm cao nhất'),
                value: best === null ? '—' : `${best}%`,
                tone: best === null ? undefined : best >= passPct ? 'success' : 'warning',
              },
              {
                label: L('Average', 'Trung bình'),
                value: avg === null ? '—' : `${avg}%`,
              },
              { label: L('Pass mark', 'Ngưỡng đạt'), value: `${passPct}%` },
            ]}
          />
        </div>
      )}

      <Section title={L('Mock exams', 'Thi thử OCP')}>
        {data.mocks.length === 0 ? (
          <EmptyState
            icon={<Timer />}
            title={L('No mock exams yet', 'Chưa có bài thi thử nào')}
            body={L(
              'Take a mock exam to see your score, date and topic breakdown here.',
              'Làm một bài thi thử để xem điểm, ngày làm và độ đúng theo từng mảng ở đây.',
            )}
            action={
              <Button
                variant="primary"
                icon={<FileCheck2 className="size-4" />}
                onClick={() => navigate('/code/cert/mock')}
                data-testid="code-history-first-mock"
              >
                {L('Take your first mock exam', 'Làm bài thi thử đầu tiên')}
              </Button>
            }
          />
        ) : (
          <Card padding="none" className="divide-y divide-line" data-testid="code-history-mocks">
            {data.mocks.map((m) => (
              <div
                key={m.attemptId}
                className="relative flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2"
                data-testid="code-history-mock-row"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-body font-semibold">
                    <StretchedButton onClick={() => navigate(`/code/cert/result/${m.attemptId}`)}>
                      {L(
                        `${m.correct}/${m.total} questions · ${m.passed ? 'Pass' : 'Not passed'}`,
                        `${m.correct}/${m.total} câu · ${m.passed ? 'Đạt' : 'Chưa đạt'}`,
                      )}
                    </StretchedButton>
                  </div>
                  <div className="mt-0.5 text-caption text-muted tabular-nums">
                    {fmt.dateTime(m.createdAt)} · {formatClock(m.seconds)}
                  </div>
                </div>
                <Badge tone={m.passed ? 'success' : 'danger'} className="shrink-0 tabular-nums">
                  {m.percent}%
                </Badge>
                <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />
              </div>
            ))}
          </Card>
        )}
      </Section>

      <Section
        title={L('Practice by topic', 'Luyện theo mảng')}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-caption text-muted tabular-nums">
              {L(
                `${answeredTotal}/${data.totalQuestions} questions answered`,
                `Đã làm ${answeredTotal}/${data.totalQuestions} câu`,
              )}
            </span>
            {weakest && (
              <Button
                size="sm"
                variant="ghost"
                icon={<Target className="size-4" />}
                onClick={() => navigate(`/code/cert/practice/${weakest.id}`)}
                data-testid="code-history-practice-weak"
              >
                {L('Practise weakest area', 'Luyện mảng yếu nhất')}
              </Button>
            )}
          </div>
        }
      >
        <Card padding="none" className="divide-y divide-line" data-testid="code-history-areas">
          {data.areas.map((a) => (
            <div
              key={a.id}
              className="relative flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-surface-2"
              data-testid={`code-history-area-${a.id}`}
            >
              <div className="min-w-48 flex-1">
                <div className="text-body font-semibold">
                  <StretchedButton onClick={() => navigate(`/code/cert/practice/${a.id}`)} disabled={a.questions === 0}>
                    {L(a.titleEn, a.title)}
                  </StretchedButton>
                </div>
                <ProgressBar
                  value={a.answered}
                  max={Math.max(1, a.questions)}
                  className="mt-1.5 h-1.5"
                  tone={a.accuracy !== null && a.accuracy >= passRatio ? 'success' : 'accent'}
                />
                <div className="mt-1 text-caption text-muted tabular-nums">
                  {a.answered
                    ? L(
                        `${a.answered}/${a.questions} answered · ${a.correct} correct`,
                        `${a.answered}/${a.questions} câu đã làm · đúng ${a.correct}`,
                      )
                    : L(`${a.questions} questions not started`, `${a.questions} câu chưa làm`)}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {a.accuracy === null ? (
                  <Badge tone="neutral">{L('Not started', 'Chưa làm')}</Badge>
                ) : (
                  <Badge tone={a.accuracy >= passRatio ? 'success' : 'warning'} className="tabular-nums">
                    {L(`${Math.round(a.accuracy * 100)}% right`, `${Math.round(a.accuracy * 100)}% đúng`)}
                  </Badge>
                )}
                <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />
              </div>
            </div>
          ))}
        </Card>
        <p className="mt-3 text-caption text-muted">
          {L(
            `The bar shows questions answered; accuracy uses the latest answer for each question, passing from ${passPct}%.`,
            `Thanh là số câu đã làm; tỷ lệ đúng tính theo lần trả lời gần nhất của mỗi câu, đạt từ ${passPct}%.`,
          )}
        </p>
      </Section>
    </div>
  )
}
