// Kết quả một bài thi thử OCP theo mẫu màn kết quả (PLAN 4.6, 5.2), cùng cách trình bày với kết quả ISTQB:
// vòng điểm có vạch ngưỡng 68%, "34/50" lớn, còn thiếu mấy câu, so với lần trước, đúng/sai/bỏ trống;
// nút chính "Xem lại n câu sai" trong màn đầu; điểm theo mảng có vạch ngưỡng; xem lại từng câu có lưới nhảy câu.
import { FileCheck2, ListChecks, Target } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  BackLink,
  Badge,
  Button,
  ErrorState,
  FilterChips,
  LoadingBlock,
  Card,
  Meter,
  Panel,
  ScoreRing,
  cx,
  toneForPct,
} from '@/components/ui'
import { REVIEW_TEXT, ReviewNavigator, type ReviewState } from '@/components/learning'
import { useFormat, useL } from '@/i18n'
import { useApi } from '@/lib/api'
import { CERT_EXAM, type CertMockResult } from '../../shared/cert'
import { previousMock } from '../certRuns'
import { CertAiHelp } from '../components/CertAiHelp'
import { CertQuestionCard } from '../components/CertQuestion'
import { scrollBehavior } from '@/lib/motion'

const mins = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

type ReviewItem = CertMockResult['review'][number]
// Màu số điểm giữa vòng, cùng tông với vòng (dưới ngưỡng đỏ/vàng, đạt xanh)
const SCORE_TEXT: Record<string, string> = {
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  info: 'text-info',
  accent: 'text-accent',
  neutral: 'text-text',
}
const stateOf = (q: ReviewItem): ReviewState => (q.correct ? 'correct' : q.given.length ? 'wrong' : 'skipped')

// Trang kết quả bài thi thử
export default function CertResultPage() {
  const { id = '0' } = useParams()
  const L = useL()
  const fmt = useFormat()
  const navigate = useNavigate()
  const { data, error, loading, reload } = useApi('code:certMockResult', { attemptId: Number(id) }, [id])
  const overview = useApi('code:certOverview', undefined, [])
  const [filter, setFilter] = useState<'wrong' | 'all'>('wrong')
  const [current, setCurrent] = useState<number | null>(null)
  const reviewRef = useRef<HTMLElement>(null)

  const prev = useMemo(
    () => (data && overview.data ? previousMock(overview.data.mocks, data) : undefined),
    [data, overview.data],
  )

  if (error) return <ErrorState backTo="/code/cert" error={error} onRetry={reload} />
  if (loading || !data) return <LoadingBlock rows={6} />

  const passCount = Math.ceil((data.total * CERT_EXAM.passPercent) / 100)
  const states = data.review.map(stateOf)
  const wrongN = states.filter((s) => s === 'wrong').length
  const skippedN = states.filter((s) => s === 'skipped').length
  const notOk = wrongN + skippedN
  const missing = Math.max(0, passCount - data.correct)
  const items = data.review.map((q, j) => ({ q, j })).filter(({ q }) => filter === 'all' || !q.correct)
  const weakest = [...data.byArea]
    .filter((a) => a.total > 0)
    .sort((a, b) => a.correct / a.total - b.correct / b.total)[0]

  // Mở phần xem lại ở câu sai đầu tiên
  const reviewWrong = () => {
    setFilter(notOk ? 'wrong' : 'all')
    reviewRef.current?.scrollIntoView({ block: 'start' })
  }
  // Nhảy tới một câu trong danh sách xem lại (bỏ lọc nếu câu đó đang bị ẩn)
  const goTo = (j: number) => {
    if (filter === 'wrong' && data.review[j]?.correct) setFilter('all')
    setCurrent(j)
    requestAnimationFrame(() =>
      document.getElementById(`cert-review-${j}`)?.scrollIntoView({ block: 'start', behavior: scrollBehavior() }),
    )
  }

  const diff = prev ? data.correct - prev.correct : null

  return (
    <div className="space-y-6" data-testid="page-code-cert-result">
      <BackLink to="/code/cert" label={L('Certification', 'Chứng chỉ')} className="mb-2" />

      <Card as="section" padding="lg">
        <div className="flex flex-wrap items-center gap-6">
          <ScoreRing pct={data.percent} size={148} threshold={CERT_EXAM.passPercent}>
            <span
              className={cx(
                'font-display text-title font-semibold tabular-nums',
                SCORE_TEXT[toneForPct(data.percent, CERT_EXAM.passPercent)],
              )}
              data-testid="cert-result-percent"
            >
              {data.correct}/{data.total}
            </span>
            <span className="text-caption text-muted tabular-nums">{data.percent}%</span>
          </ScoreRing>
          <div className="min-w-64 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={data.passed ? 'success' : 'warning'}>
                {data.passed ? L('Pass', 'Đạt') : L('Not yet', 'Chưa đạt')}
              </Badge>
              <span className="text-caption text-muted">
                {L('Handed in', 'Nộp lúc')} {fmt.dateTime(data.createdAt)} · {L('time', 'thời gian')}{' '}
                {mins(data.seconds)} / {CERT_EXAM.minutes} {L('min', 'phút')}
              </span>
            </div>
            <h1 className="font-display text-subtitle font-semibold">
              {L('Mock exam', 'Thi thử')} {CERT_EXAM.code}
            </h1>
            {diff !== null && prev && (
              <p
                className={cx(
                  'text-body font-medium',
                  diff > 0 ? 'text-success' : diff < 0 ? 'text-warning' : 'text-muted',
                )}
                data-testid="cert-result-compare"
              >
                {diff > 0
                  ? L(
                      `${diff} more right than last time (${prev.correct}/${prev.total}).`,
                      `Hơn lần trước ${diff} câu (${prev.correct}/${prev.total}).`,
                    )
                  : diff < 0
                    ? L(
                        `${-diff} fewer right than last time (${prev.correct}/${prev.total}).`,
                        `Kém lần trước ${-diff} câu (${prev.correct}/${prev.total}).`,
                      )
                    : L(
                        `Same as last time (${prev.correct}/${prev.total}).`,
                        `Bằng lần trước (${prev.correct}/${prev.total}).`,
                      )}
              </p>
            )}
            <p className="text-body" data-testid="cert-result-comment">
              {data.passed
                ? L(
                    `Above the pass mark (${passCount}/${data.total}) by ${data.correct - passCount} questions.`,
                    `Vượt ngưỡng đạt (${passCount}/${data.total}) ${data.correct - passCount} câu.`,
                  )
                : L(
                    `You need ${passCount}/${data.total} to pass – ${missing} more.`,
                    `Cần ${passCount}/${data.total} câu để đạt – còn thiếu ${missing} câu.`,
                  )}
              {weakest &&
                weakest.correct < weakest.total &&
                L(
                  ` Weakest area: ${weakest.title} (${weakest.correct}/${weakest.total}).`,
                  ` Mảng yếu nhất: ${weakest.title} (${weakest.correct}/${weakest.total}).`,
                )}
            </p>
            <div className="flex flex-wrap gap-x-4 text-caption text-muted tabular-nums">
              <span>
                <span className="mr-1 inline-block size-2 rounded-full bg-success" aria-hidden />
                {REVIEW_TEXT.correct} {data.correct}
              </span>
              <span>
                <span className="mr-1 inline-block size-2 rounded-full bg-danger" aria-hidden />
                {REVIEW_TEXT.wrong} {wrongN}
              </span>
              <span>
                <span className="mr-1 inline-block size-2 rounded-full bg-surface-3" aria-hidden />
                {REVIEW_TEXT.skipped} {skippedN}
              </span>
            </div>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <Button
            variant="primary"
            icon={<ListChecks className="size-4" />}
            onClick={reviewWrong}
            data-testid="cert-review-wrong"
          >
            {notOk ? REVIEW_TEXT.reviewWrong(notOk) : REVIEW_TEXT.reviewAll}
          </Button>
          {weakest && weakest.correct < weakest.total && (
            <Button
              icon={<Target className="size-4" />}
              onClick={() => navigate(`/code/cert/practice/${weakest.id}`)}
              title={weakest.title}
              data-testid="cert-result-practice-weak"
            >
              {L('Practise the weakest area', 'Luyện mảng yếu nhất')}
            </Button>
          )}
          <Button variant="ghost" icon={<FileCheck2 className="size-4" />} onClick={() => navigate('/code/cert/mock')}>
            {L('New mock exam', 'Thi thử lần mới')}
          </Button>
        </div>
      </Card>

      <Panel
        title={L('By topic area', 'Theo chủ đề')}
        subtitle={L(
          `The line marks the ${CERT_EXAM.passPercent}% pass mark. Click an area to open its lesson.`,
          `Vạch dọc là mức đạt ${CERT_EXAM.passPercent}%. Bấm một mảng để mở bài học.`,
        )}
        testId="cert-result-areas"
      >
        <div className="space-y-0.5">
          {data.byArea.map((a) => (
            <Meter
              key={a.id}
              wide
              label={a.title}
              value={a.total ? Math.round((a.correct / a.total) * 100) : null}
              detail={`${a.correct}/${a.total}`}
              threshold={CERT_EXAM.passPercent}
              title={a.title}
              onClick={() => navigate(`/code/cert/learn/${a.id}`)}
            />
          ))}
        </div>
      </Panel>

      <section ref={reviewRef} aria-labelledby="cert-review-title" className="scroll-mt-4">
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <h2 id="cert-review-title" className="mr-auto shrink-0 text-body-lg font-semibold whitespace-nowrap">
            {L('Review each question', 'Xem lại từng câu')}
          </h2>
          <FilterChips
            value={filter}
            onChange={setFilter}
            label={L('Filter the review', 'Lọc câu xem lại')}
            items={[
              {
                value: 'wrong',
                label: L('Wrong/blank', 'Sai/bỏ trống'),
                count: notOk,
                testId: 'cert-review-filter-wrong',
              },
              { value: 'all', label: L('All', 'Tất cả'), count: data.review.length, testId: 'cert-review-all' },
            ]}
          />
        </div>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_15rem] xl:items-start">
          <ReviewNavigator
            items={states.map((state) => ({ state }))}
            current={current}
            onGo={goTo}
            testIdPrefix="cert"
            className="xl:sticky xl:top-4 xl:order-2"
          />
          <div className="min-w-0 space-y-3 xl:order-1" data-testid="cert-review-list">
            {items.length === 0 ? (
              <p className="rounded-card border border-dashed border-line p-6 text-center text-body text-muted">
                {L('No missed questions – excellent!', 'Không sai câu nào – xuất sắc!')}
              </p>
            ) : (
              items.map(({ q, j }) => (
                <article
                  key={q.id}
                  id={`cert-review-${j}`}
                  className={cx(
                    'scroll-mt-4 rounded-card border bg-surface p-5 shadow-card',
                    current === j ? 'border-accent' : 'border-line',
                  )}
                >
                  <CertQuestionCard
                    q={q}
                    number={j + 1}
                    total={data.total}
                    selected={q.given}
                    reveal={{ answers: q.answers, explanation: q.explanation, correct: q.correct }}
                  />
                  {!q.correct && data.aiAvailable && (
                    <div className="mt-3">
                      <CertAiHelp id={q.id} given={q.given} />
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
