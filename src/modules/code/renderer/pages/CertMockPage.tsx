// Timed mock exam like 1Z0-830: 50 questions spread over the topic areas, 120 minutes, move freely between
// questions, flag some for review, submit (or the time runs out) – then the scored review. The exam in progress is
// kept in localStorage, so closing the app (or a crash) does not lose it; the clock keeps running meanwhile.
import { ArrowLeft, ArrowRight, Clock, Flag, History, Send } from 'lucide-react'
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

const RUN_KEY = 'lq.code.certMock.v1'

interface SavedRun {
  mock: CertMockView
  answers: Record<string, number[]>
  flags: string[]
  i: number
  /** Date.now() when the exam started. */
  started: number
}

function loadRun(): SavedRun | null {
  try {
    const raw = localStorage.getItem(RUN_KEY)
    if (!raw) return null
    const r = JSON.parse(raw) as SavedRun
    return r?.mock?.mockId && Array.isArray(r.mock.questions) && typeof r.started === 'number' ? r : null
  } catch {
    return null
  }
}

function saveRun(r: SavedRun | null) {
  try {
    if (r) localStorage.setItem(RUN_KEY, JSON.stringify(r))
    else localStorage.removeItem(RUN_KEY)
  } catch {
    // storage full or disabled: the exam still works, only resuming after a restart does not
  }
}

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
  const [saved, setSaved] = useState<SavedRun | null>(() => loadRun())

  const start = async () => {
    setBusy(true)
    setErr(null)
    try {
      const m = await api('code:certMock')
      saveRun(null)
      setSaved(null)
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

  const resume = (r: SavedRun) => {
    started.current = r.started
    submitted.current = false
    setAnswers(r.answers ?? {})
    setFlags(new Set(r.flags ?? []))
    setI(Math.min(Math.max(0, r.i ?? 0), r.mock.questions.length - 1))
    setLeft(Math.max(0, r.mock.minutes * 60 - Math.floor((Date.now() - r.started) / 1000)))
    setSaved(null)
    setMock(r.mock)
  }

  // keep the exam in progress, so it survives closing the app
  useEffect(() => {
    if (mock && !submitted.current) saveRun({ mock, answers, flags: [...flags], i, started: started.current })
  }, [mock, answers, flags, i])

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
      saveRun(null)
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
          {saved && (
            <div
              className="flex flex-wrap items-center gap-3 rounded-xl border border-warning/40 bg-warning/5 p-3"
              data-testid="cert-mock-saved"
            >
              <History className="size-5 shrink-0 text-warning" />
              <div className="min-w-0 flex-1 text-sm">
                <div className="font-semibold">{L('An exam in progress', 'Có bài thi đang làm dở')}</div>
                <div className="text-xs text-muted">
                  {(() => {
                    const rest = Math.max(0, saved.mock.minutes * 60 - Math.floor((Date.now() - saved.started) / 1000))
                    const answered = saved.mock.questions.filter(
                      (x) => (saved.answers[x.id]?.length ?? 0) === x.choose,
                    ).length
                    return rest > 0
                      ? L(
                          `${answered}/${saved.mock.questions.length} answered, ${Math.ceil(rest / 60)} minutes left.`,
                          `Đã trả lời ${answered}/${saved.mock.questions.length} câu, còn ${Math.ceil(rest / 60)} phút.`,
                        )
                      : L(
                          `${answered}/${saved.mock.questions.length} answered; the time is up, so it will be handed in.`,
                          `Đã trả lời ${answered}/${saved.mock.questions.length} câu; đã hết giờ nên bài sẽ được nộp.`,
                        )
                  })()}
                </div>
              </div>
              <Button size="sm" variant="primary" onClick={() => resume(saved)} data-testid="cert-mock-resume">
                {L('Continue', 'Làm tiếp')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  saveRun(null)
                  setSaved(null)
                }}
              >
                {L('Discard', 'Bỏ bài này')}
              </Button>
            </div>
          )}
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
