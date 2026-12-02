// A scored mock exam: pass/fail against the real pass mark, the score per topic area, and every question again with
// the right answer and the explanation (all, or only the ones missed).
import { ArrowLeft, Award, Clock, FileCheck2, XCircle } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, Card, ErrorState, LoadingBlock, ProgressBar, cx } from '@/components/ui'
import { useL } from '@/i18n'
import { useApi } from '@/lib/api'
import { CERT_EXAM } from '../../shared/cert'
import { CertAiHelp } from '../components/CertAiHelp'
import { CertQuestionCard } from '../components/CertQuestion'

const mins = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function CertResultPage() {
  const { id = '0' } = useParams()
  const L = useL()
  const navigate = useNavigate()
  const { data, error, loading, reload } = useApi('code:certMockResult', { attemptId: Number(id) }, [id])
  const [onlyWrong, setOnlyWrong] = useState(true)

  if (error) return <ErrorState error={error} onRetry={reload} />
  if (loading || !data) return <LoadingBlock rows={6} />

  const review = onlyWrong ? data.review.filter((q) => !q.correct) : data.review

  return (
    <div className="mx-auto max-w-4xl space-y-4" data-testid="page-code-cert-result">
      <Button variant="ghost" size="sm" icon={<ArrowLeft className="size-4" />} onClick={() => navigate('/code/cert')}>
        {L('Certification', 'Chứng chỉ')}
      </Button>

      <Card className="flex flex-wrap items-center gap-5">
        {data.passed ? <Award className="size-12 text-success" /> : <XCircle className="size-12 text-warning" />}
        <div className="min-w-0 flex-1">
          <div className="font-display text-3xl font-semibold" data-testid="cert-result-percent">
            {data.percent}%
          </div>
          <div className={cx('text-sm font-semibold', data.passed ? 'text-success' : 'text-warning')}>
            {data.passed
              ? L(`Pass (${CERT_EXAM.passPercent}% needed)`, `Đạt (cần ${CERT_EXAM.passPercent}%)`)
              : L(`Not yet – ${CERT_EXAM.passPercent}% needed`, `Chưa đạt – cần ${CERT_EXAM.passPercent}%`)}
          </div>
          <div className="mt-1 flex flex-wrap gap-3 text-xs text-muted">
            <span>
              {data.correct}/{data.total} {L('correct', 'câu đúng')}
            </span>
            <span className="flex items-center gap-1">
              <Clock className="size-3.5" /> {mins(data.seconds)}
            </span>
            <span>{new Date(data.createdAt).toLocaleString()}</span>
          </div>
        </div>
        <Button variant="primary" icon={<FileCheck2 className="size-4" />} onClick={() => navigate('/code/cert/mock')}>
          {L('New mock exam', 'Thi thử lần mới')}
        </Button>
      </Card>

      <Card>
        <div className="mb-3 text-sm font-semibold">{L('By topic area', 'Theo chủ đề')}</div>
        <div className="space-y-2">
          {data.byArea.map((a) => {
            const share = a.total ? a.correct / a.total : 0
            return (
              <div key={a.id} className="grid grid-cols-[minmax(0,1fr)_120px_48px] items-center gap-3 text-sm">
                <button
                  type="button"
                  className="truncate text-left hover:text-accent"
                  onClick={() => navigate(`/code/cert/learn/${a.id}`)}
                >
                  {a.title}
                </button>
                <ProgressBar
                  value={a.correct}
                  max={a.total || 1}
                  className="h-1.5"
                  tone={share >= CERT_EXAM.passPercent / 100 ? 'success' : undefined}
                />
                <span className="text-right text-xs text-muted">
                  {a.correct}/{a.total}
                </span>
              </div>
            )
          })}
        </div>
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold tracking-wide text-faint uppercase">{L('Review', 'Xem lại bài')}</h2>
        <div className="ml-auto flex gap-1">
          <Button
            size="sm"
            variant={onlyWrong ? 'primary' : 'ghost'}
            onClick={() => setOnlyWrong(true)}
            data-testid="cert-review-wrong"
          >
            {L('Missed', 'Câu sai')} ({data.review.filter((q) => !q.correct).length})
          </Button>
          <Button
            size="sm"
            variant={onlyWrong ? 'ghost' : 'primary'}
            onClick={() => setOnlyWrong(false)}
            data-testid="cert-review-all"
          >
            {L('All', 'Tất cả')} ({data.review.length})
          </Button>
        </div>
      </div>
      {review.length === 0 ? (
        <Card className="text-center text-sm text-muted">
          {L('No missed questions – excellent!', 'Không sai câu nào – xuất sắc!')}
        </Card>
      ) : (
        review.map((q) => (
          <Card key={q.id}>
            <div className="mb-2">
              <Badge tone={q.correct ? 'success' : 'warning'}>
                {L('Question', 'Câu')} {data.review.indexOf(q) + 1}
              </Badge>
            </div>
            <CertQuestionCard
              q={q}
              selected={q.given}
              reveal={{ answers: q.answers, explanation: q.explanation, correct: q.correct }}
            />
            {!q.correct && data.aiAvailable && (
              <div className="mt-3">
                <CertAiHelp id={q.id} given={q.given} />
              </div>
            )}
          </Card>
        ))
      )}
    </div>
  )
}
