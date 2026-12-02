// The exam runner: countdown, free navigation, "mark for review", every answer saved at once with the time spent on
// the question (so a closed app resumes where it stopped). Keys stay in main until the attempt is handed in.
import { ArrowLeft, ArrowRight, Clock, Flag, Send, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, Card, ConfirmDialog, cx, ErrorState, LoadingBlock } from '@/components/ui'
import { api, toApiError } from '@/lib/api'
import type { ExamView } from '../../shared/types'
import { QuestionBody } from '../components/common'

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function IstqbExamPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [exam, setExam] = useState<ExamView | null>(null)
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [given, setGiven] = useState<string[][]>([])
  const [marked, setMarked] = useState<boolean[]>([])
  const [i, setI] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [confirm, setConfirm] = useState<'submit' | 'discard' | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const base = useRef({ elapsed: 0, at: Date.now() })
  const qTime = useRef<number[]>([])
  const qStart = useRef(Date.now())
  const submitted = useRef(false)

  useEffect(() => {
    api('istqb:exam', { attemptId: id })
      .then((v) => {
        setExam(v)
        setGiven(v.questions.map((q) => q.given))
        setMarked(v.questions.map((q) => q.marked))
        qTime.current = v.questions.map((q) => q.timeSec)
        base.current = { elapsed: v.elapsedSec, at: Date.now() }
        qStart.current = Date.now()
      })
      .catch((e) => {
        const ae = toApiError(e)
        if (ae.code === 'submitted') navigate(`/istqb/result/${id}`, { replace: true })
        else setLoadErr(ae.message)
      })
  }, [id, navigate])

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const elapsed = Math.round(base.current.elapsed + (now - base.current.at) / 1000)
  const left = exam ? Math.max(0, exam.minutes * 60 - elapsed) : 0

  /** Adds the time spent on the current question since it was opened. */
  const flushTime = (index: number) => {
    const spent = (Date.now() - qStart.current) / 1000
    qStart.current = Date.now()
    qTime.current[index] = (qTime.current[index] ?? 0) + spent
    return Math.round(qTime.current[index] ?? 0)
  }

  const save = useCallback(
    async (index: number, nextGiven: string[], nextMarked: boolean) => {
      if (!exam || submitted.current) return
      const timeSec = flushTime(index)
      try {
        await api('istqb:answer', {
          attemptId: exam.attemptId,
          index,
          given: nextGiven,
          marked: nextMarked,
          timeSec,
          elapsedSec: Math.round(base.current.elapsed + (Date.now() - base.current.at) / 1000),
        })
      } catch (e) {
        setErr(toApiError(e).message)
      }
    },
    [exam],
  )

  const submit = useCallback(async () => {
    if (!exam || submitted.current) return
    submitted.current = true
    setBusy(true)
    try {
      await api('istqb:submit', {
        attemptId: exam.attemptId,
        elapsedSec: Math.round(base.current.elapsed + (Date.now() - base.current.at) / 1000),
      })
      navigate(`/istqb/result/${exam.attemptId}`, { replace: true })
    } catch (e) {
      submitted.current = false
      setErr(toApiError(e).message)
      setBusy(false)
    }
  }, [exam, navigate])

  useEffect(() => {
    if (exam && left === 0) void submit()
  }, [exam, left, submit])

  if (loadErr) return <ErrorState error={loadErr} />
  if (!exam) return <LoadingBlock rows={4} />
  const q = exam.questions[i]!
  const sel = given[i] ?? []
  const answered = given.filter((g, j) => g.length === exam.questions[j]!.select).length

  const go = (j: number) => {
    void save(i, sel, marked[i] ?? false)
    setI(j)
  }
  const toggle = (key: string) => {
    let next: string[]
    if (q.select === 1) next = sel.includes(key) ? [] : [key]
    else next = sel.includes(key) ? sel.filter((k) => k !== key) : sel.length < q.select ? [...sel, key] : sel
    setGiven((g) => g.map((x, j) => (j === i ? next : x)))
    void save(i, next, marked[i] ?? false)
  }
  const toggleMark = () => {
    const m = !(marked[i] ?? false)
    setMarked((x) => x.map((v, j) => (j === i ? m : v)))
    void save(i, sel, m)
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4" data-testid="page-istqb-exam">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-xl font-semibold">{exam.title}</h1>
        <span
          className={cx(
            'flex items-center gap-1.5 rounded-full px-3 py-1 font-code text-sm',
            left < 300 ? 'bg-danger/15 text-danger' : 'bg-surface-3',
          )}
          data-testid="istqb-timer"
        >
          <Clock className="size-4" /> {fmt(left)}
        </span>
        <span className="text-sm text-muted">
          {answered}/{exam.questions.length} đã trả lời · đạt từ {exam.passScore} câu
        </span>
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setConfirm('discard')}>
            Hủy bài
          </Button>
          <Button
            variant="primary"
            icon={<Send className="size-4" />}
            loading={busy}
            onClick={() => setConfirm('submit')}
            data-testid="istqb-submit"
          >
            Nộp bài
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_240px]">
        <Card>
          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted">
            <span className="font-semibold text-text">
              Câu {i + 1}/{exam.questions.length}
            </span>
            <Badge>K{q.k}</Badge>
            <Badge>{q.lo}</Badge>
            <span className={cx(q.official && 'text-info')}>{q.originLabel}</span>
          </div>
          <QuestionBody stem={q.stem} options={q.options} select={q.select} selected={sel} onToggle={toggle} />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              icon={<ArrowLeft className="size-4" />}
              disabled={i === 0}
              onClick={() => go(i - 1)}
            >
              Câu trước
            </Button>
            <Button
              size="sm"
              variant={marked[i] ? 'primary' : 'ghost'}
              icon={<Flag className="size-4" />}
              onClick={toggleMark}
              data-testid="istqb-mark"
            >
              {marked[i] ? 'Đã đánh dấu' : 'Đánh dấu xem lại'}
            </Button>
            <Button
              size="sm"
              className="ml-auto"
              disabled={i >= exam.questions.length - 1}
              onClick={() => go(i + 1)}
              data-testid="istqb-next"
            >
              Câu sau <ArrowRight className="size-4" />
            </Button>
          </div>
        </Card>
        <Card className="h-fit">
          <div className="mb-2 text-xs font-semibold text-muted">Danh sách câu</div>
          <div className="grid grid-cols-5 gap-1.5" data-testid="istqb-navigator">
            {exam.questions.map((x, j) => (
              <button
                key={j}
                type="button"
                onClick={() => go(j)}
                className={cx(
                  'relative h-8 rounded-md border text-xs font-semibold',
                  j === i ? 'border-accent ring-2 ring-accent/40' : 'border-line',
                  (given[j]?.length ?? 0) === x.select ? 'bg-accent/15 text-accent' : 'bg-surface',
                )}
                aria-label={`Câu ${j + 1}`}
              >
                {j + 1}
                {marked[j] && <Flag className="absolute -top-1 -right-1 size-3 text-warning" />}
              </button>
            ))}
          </div>
        </Card>
      </div>
      {err && <p className="text-sm text-danger">{err}</p>}

      <ConfirmDialog
        open={confirm === 'submit'}
        title="Nộp bài thi?"
        body={
          answered < exam.questions.length
            ? `Còn ${exam.questions.length - answered} câu chưa trả lời, sẽ bị tính là sai. ${marked.filter(Boolean).length} câu đang đánh dấu xem lại.`
            : 'Bạn đã trả lời hết các câu. Sau khi nộp, bài làm được lưu vĩnh viễn và không sửa được.'
        }
        confirmLabel="Nộp bài"
        onConfirm={() => {
          setConfirm(null)
          void save(i, sel, marked[i] ?? false).then(submit)
        }}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'discard'}
        title="Hủy bài đang làm?"
        body="Bài chưa nộp sẽ bị xóa và không được tính vào lịch sử."
        confirmLabel="Hủy bài"
        onConfirm={() => {
          setConfirm(null)
          submitted.current = true
          void api('istqb:discard', { attemptId: exam.attemptId })
            .then(() => navigate('/istqb', { replace: true }))
            .catch((e) => {
              submitted.current = false
              setErr(toApiError(e).message)
            })
        }}
        onCancel={() => setConfirm(null)}
      />
    </div>
  )
}
