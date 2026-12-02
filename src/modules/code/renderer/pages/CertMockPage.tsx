// Timed mock exam like 1Z0-830: 50 questions spread over the topic areas, 120 minutes, move freely between
// questions, flag some for review, submit (or the time runs out) – then the scored review.
import { ArrowLeft, ArrowRight, Clock, Flag, Send } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, ConfirmDialog, cx } from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError } from '@/lib/api'
import { useApp } from '@/lib/store'
import { CERT_EXAM, type CertMockView } from '../../shared/cert'
import { CertQuestionCard } from '../components/CertQuestion'
import { notifyCodeProgress } from '../components/CodeLevel'

const fmt = (s: number) =>
  `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

export default function CertMockPage() {
  const L = useL()
  const navigate = useNavigate()
  const pushReward = useApp((s) => s.pushReward)
  const [mock, setMock] = useState<CertMockView | null>(null)
  const [answers, setAnswers] = useState<Record<string, number[]>>({})
  const [flags, setFlags] = useState<Set<string>>(new Set())
  const [i, setI] = useState(0)
  const [left, setLeft] = useState(0)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const started = useRef(0)
  const submitted = useRef(false)

  const start = async () => {
    setBusy(true)
    setErr(null)
    try {
      const m = await api('code:certMock')
      setMock(m)
      setAnswers({})
      setFlags(new Set())
      setI(0)
      setLeft(m.minutes * 60)
      started.current = Date.now()
      submitted.current = false
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(false)
    }
  }

  const submit = useCallback(async () => {
    if (!mock || submitted.current) return
    submitted.current = true
    setBusy(true)
    try {
      const res = await api('code:certSubmitMock', {
        mockId: mock.mockId,
        ids: mock.questions.map((q) => q.id),
        answers,
        seconds: Math.round((Date.now() - started.current) / 1000),
      })
      if (res.xp > 0) {
        pushReward({ xpGained: res.xp, levelUp: null, questsCompleted: [], achievementsUnlocked: [] })
        notifyCodeProgress()
      }
      navigate(`/code/cert/result/${res.attemptId}`, { replace: true })
    } catch (e) {
      submitted.current = false
      setErr(toApiError(e).message)
      setBusy(false)
    }
  }, [mock, answers, navigate, pushReward])

  // countdown; at zero the exam is handed in automatically
  useEffect(() => {
    if (!mock) return
    const t = setInterval(() => {
      const rest = mock.minutes * 60 - Math.floor((Date.now() - started.current) / 1000)
      setLeft(Math.max(0, rest))
    }, 1000)
    return () => clearInterval(t)
  }, [mock])
  useEffect(() => {
    if (mock && left === 0 && started.current) void submit()
  }, [left, mock, submit])

  if (!mock)
    return (
      <div className="mx-auto max-w-2xl space-y-4" data-testid="page-code-cert-mock">
        <Button
          variant="ghost"
          size="sm"
          icon={<ArrowLeft className="size-4" />}
          onClick={() => navigate('/code/cert')}
        >
          {L('Certification', 'Chứng chỉ')}
        </Button>
        <Card className="space-y-3">
          <h1 className="font-display text-2xl font-semibold">
            {L('Mock exam', 'Thi thử')} {CERT_EXAM.code}
          </h1>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            <li>
              {L(
                `${CERT_EXAM.questions} questions from every topic area, ${CERT_EXAM.minutes} minutes.`,
                `${CERT_EXAM.questions} câu từ mọi chủ đề, làm trong ${CERT_EXAM.minutes} phút.`,
              )}
            </li>
            <li>
              {L(
                `You pass with ${CERT_EXAM.passPercent}% or more, as in the real exam.`,
                `Đạt khi đúng từ ${CERT_EXAM.passPercent}% trở lên, như kỳ thi thật.`,
              )}
            </li>
            <li>
              {L(
                'Move freely between questions and flag the ones to check again. Answers show only after you hand in.',
                'Chuyển qua lại giữa các câu, đánh dấu câu cần xem lại. Đáp án chỉ hiện sau khi nộp bài.',
              )}
            </li>
            <li>{L('When the time is up, the exam is handed in automatically.', 'Hết giờ, bài tự động được nộp.')}</li>
          </ul>
          <Button variant="primary" loading={busy} onClick={() => void start()} data-testid="cert-mock-begin">
            {L('Start the exam', 'Bắt đầu làm bài')}
          </Button>
          {err && <p className="text-sm text-danger">{err}</p>}
        </Card>
      </div>
    )

  const q = mock.questions[i]
  const done = mock.questions.filter((x) => (answers[x.id]?.length ?? 0) === x.choose).length
  const toggleFlag = (id: string) =>
    setFlags((f) => {
      const n = new Set(f)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  return (
    <div className="mx-auto max-w-6xl space-y-4" data-testid="page-code-cert-mock">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-xl font-semibold">
          {L('Mock exam', 'Thi thử')} {CERT_EXAM.code}
        </h1>
        <span
          className={cx(
            'flex items-center gap-1.5 rounded-full px-3 py-1 font-code text-sm',
            left < 600 ? 'bg-danger/15 text-danger' : 'bg-surface-3',
          )}
          data-testid="cert-timer"
        >
          <Clock className="size-4" /> {fmt(left)}
        </span>
        <span className="text-sm text-muted">
          {done}/{mock.questions.length} {L('answered', 'đã trả lời')}
        </span>
        <Button
          className="ml-auto"
          variant="primary"
          icon={<Send className="size-4" />}
          loading={busy}
          onClick={() => setConfirm(true)}
          data-testid="cert-mock-submit"
        >
          {L('Hand in', 'Nộp bài')}
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
        <Card>
          {q && (
            <>
              <CertQuestionCard
                q={q}
                number={i + 1}
                total={mock.questions.length}
                selected={answers[q.id] ?? []}
                onSelect={(next) => setAnswers((a) => ({ ...a, [q.id]: next }))}
              />
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<ArrowLeft className="size-4" />}
                  disabled={i === 0}
                  onClick={() => setI((x) => x - 1)}
                >
                  {L('Previous', 'Câu trước')}
                </Button>
                <Button
                  size="sm"
                  variant={flags.has(q.id) ? 'primary' : 'ghost'}
                  icon={<Flag className="size-4" />}
                  onClick={() => toggleFlag(q.id)}
                  data-testid="cert-flag"
                >
                  {flags.has(q.id) ? L('Flagged', 'Đã đánh dấu') : L('Flag for review', 'Đánh dấu xem lại')}
                </Button>
                <Button
                  size="sm"
                  className="ml-auto"
                  disabled={i >= mock.questions.length - 1}
                  onClick={() => setI((x) => x + 1)}
                  data-testid="cert-mock-next"
                >
                  {L('Next', 'Câu sau')} <ArrowRight className="size-4" />
                </Button>
              </div>
            </>
          )}
        </Card>
        <Card className="h-fit">
          <div className="mb-2 text-xs font-semibold text-muted">{L('Questions', 'Danh sách câu')}</div>
          <div className="grid grid-cols-5 gap-1.5" data-testid="cert-navigator">
            {mock.questions.map((x, j) => {
              const answered = (answers[x.id]?.length ?? 0) === x.choose
              return (
                <button
                  key={x.id}
                  type="button"
                  onClick={() => setI(j)}
                  className={cx(
                    'relative h-8 rounded-md border text-xs font-semibold',
                    j === i ? 'border-accent ring-2 ring-accent/40' : 'border-line',
                    answered ? 'bg-accent/15 text-accent' : 'bg-surface',
                  )}
                  aria-label={`${L('Question', 'Câu')} ${j + 1}`}
                >
                  {j + 1}
                  {flags.has(x.id) && <Flag className="absolute -top-1 -right-1 size-3 text-warning" />}
                </button>
              )
            })}
          </div>
        </Card>
      </div>

      {err && <p className="text-sm text-danger">{err}</p>}
      <ConfirmDialog
        open={confirm}
        title={L('Hand in the exam?', 'Nộp bài thi?')}
        body={
          done < mock.questions.length
            ? L(
                `${mock.questions.length - done} questions are still unanswered and will count as wrong.`,
                `Còn ${mock.questions.length - done} câu chưa trả lời, sẽ bị tính là sai.`,
              )
            : L('All questions answered.', 'Bạn đã trả lời hết các câu.')
        }
        confirmLabel={L('Hand in', 'Nộp bài')}
        onConfirm={() => {
          setConfirm(false)
          void submit()
        }}
        onCancel={() => setConfirm(false)}
      />
    </div>
  )
}
