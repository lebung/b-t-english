// Luyện chứng chỉ: 10 câu của một mảng (hoặc trộn), kiểm tra từng câu và xem giải thích ngay
import { ArrowRight, RotateCcw, Trophy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Button, Card, EmptyState, ErrorState, LoadingBlock, PageHeader, ProgressBar } from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { useApp } from '@/lib/store'
import { CERT_AREAS, type CertAreaId, type CertChecked } from '../../shared/cert'
import { CertAiHelp } from '../components/CertAiHelp'
import { CertQuestionCard } from '../components/CertQuestion'
import { notifyCodeProgress } from '../components/CodeLevel'

const COUNT = 10

// Trang luyện từng câu của một mảng
export default function CertPracticePage() {
  const { area = 'all' } = useParams()
  const L = useL()
  const navigate = useNavigate()
  const pushReward = useApp((s) => s.pushReward)
  const areaId = area === 'all' ? null : (area as CertAreaId)
  const [round, setRound] = useState(0)
  const { data, error, loading, reload } = useApi('code:certPractice', { area: areaId, count: COUNT }, [area, round])
  const [i, setI] = useState(0)
  const [selected, setSelected] = useState<number[]>([])
  const [checked, setChecked] = useState<(CertChecked & { aiAvailable: boolean }) | null>(null)
  const [results, setResults] = useState<boolean[]>([])
  const [busy, setBusy] = useState(false)
  const [checkError, setCheckError] = useState<string | null>(null)

  useEffect(() => {
    setI(0)
    setSelected([])
    setChecked(null)
    setResults([])
  }, [area, round])

  if (error) return <ErrorState error={error} onRetry={reload} />
  if (loading || !data) return <LoadingBlock rows={6} />
  const title = areaId
    ? (CERT_AREAS.find((a) => a.id === areaId)?.title ?? areaId)
    : L('Mixed practice', 'Luyện ngẫu nhiên')
  if (!data.length)
    return (
      <EmptyState
        title={L('No questions yet', 'Chưa có câu hỏi')}
        body={L('This area has no questions yet.', 'Chủ đề này chưa có câu hỏi.')}
        action={
          <Button variant="primary" onClick={() => navigate('/code/cert')}>
            {L('Back to the list', 'Về danh sách')}
          </Button>
        }
      />
    )

  const q = data[i]
  const finished = i >= data.length
  const score = results.filter(Boolean).length

  // Kiểm tra đáp án đã chọn
  const check = async () => {
    if (!q || !selected.length) return
    setBusy(true)
    setCheckError(null)
    try {
      const res = await api('code:certCheck', { id: q.id, given: selected })
      setChecked(res)
      setResults((r) => [...r, res.correct])
      if (res.xp > 0) {
        pushReward({ xpGained: res.xp, levelUp: null, questsCompleted: [], achievementsUnlocked: [] })
        notifyCodeProgress()
      }
    } catch (e) {
      setCheckError(toApiError(e).message)
    } finally {
      setBusy(false)
    }
  }
  // Sang câu kế tiếp
  const next = () => {
    setI((x) => x + 1)
    setSelected([])
    setChecked(null)
  }

  return (
    <div className="max-w-page-reading space-y-4" data-testid="page-code-cert-practice">
      <PageHeader
        size="detail"
        back={{ to: '/code/cert', label: L('Certification', 'Chứng chỉ') }}
        title={title}
        actions={
          <span className="text-body text-muted">
            {score}/{results.length} {L('correct', 'đúng')}
          </span>
        }
      />
      <ProgressBar value={Math.min(i + (checked ? 1 : 0), data.length)} max={data.length} />

      {finished ? (
        <Card className="space-y-3 text-center" data-testid="cert-practice-done">
          <Trophy className="mx-auto size-10 text-warning" />
          <div className="font-display text-2xl font-semibold">
            {score}/{data.length}
          </div>
          <p className="text-body text-muted">
            {score / data.length >= 0.68
              ? L('Above the pass mark – well done.', 'Trên mức đạt của kỳ thi – làm tốt lắm.')
              : L(
                  'Read the explanations again, then try another round.',
                  'Đọc lại phần giải thích rồi luyện thêm lượt nữa.',
                )}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              variant="primary"
              icon={<RotateCcw className="size-4" />}
              onClick={() => setRound((r) => r + 1)}
              data-testid="cert-practice-again"
            >
              {L('Another round', 'Luyện lượt mới')}
            </Button>
            {areaId && (
              <Button onClick={() => navigate(`/code/cert/learn/${areaId}`)}>
                {L('Back to the lesson', 'Xem lại bài học')}
              </Button>
            )}
          </div>
        </Card>
      ) : q ? (
        <Card>
          <CertQuestionCard
            q={q}
            number={i + 1}
            total={data.length}
            selected={selected}
            onSelect={setSelected}
            reveal={
              checked ? { answers: checked.answers, explanation: checked.explanation, correct: checked.correct } : null
            }
          />
          <div className="mt-4 flex justify-end gap-2">
            {checked ? (
              <Button variant="primary" icon={<ArrowRight className="size-4" />} onClick={next} data-testid="cert-next">
                {i + 1 < data.length ? L('Next question', 'Câu tiếp') : L('See the result', 'Xem kết quả')}
              </Button>
            ) : (
              <Button
                variant="primary"
                loading={busy}
                disabled={selected.length !== q.choose}
                onClick={() => void check()}
                data-testid="cert-check"
              >
                {L('Check', 'Kiểm tra')}
              </Button>
            )}
          </div>
          {checked && !checked.correct && checked.aiAvailable && (
            <div className="mt-3">
              <CertAiHelp key={checked.id} id={checked.id} given={checked.given} />
            </div>
          )}
          {checkError && (
            <div className="mt-2">
              <ErrorState compact error={checkError} />
            </div>
          )}
        </Card>
      ) : null}
    </div>
  )
}
