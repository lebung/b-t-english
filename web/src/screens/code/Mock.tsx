// Thi thử Java 1Z0-830: 50 câu chia theo mảng như đề thật, 120 phút, chấm khi nộp (như desktop)
import { ChevronLeft, ChevronRight, Flag, Grid3x3, Send, Timer, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { CERT_AREAS, CERT_EXAM } from '@modules/code/shared/cert'
import { usePageTitle } from '../../components/Page'
import { Button, Card, Empty, ProgressBar, Sheet, cx } from '../../components/ui'
import { BY_ID, pickMock, submitMockRows } from '../../lib/cert'
import { clock } from '../../lib/istqb'
import { useApp } from '../../store'
import { CertQuestionView, clearMock, loadMock, saveMock, toggleGiven, type MockRun } from './parts'

function Start() {
  const navigate = useNavigate()
  const userId = useApp((s) => s.userId)
  const [run, setRun] = useState(() => loadMock(userId))
  const [confirm, setConfirm] = useState(false)
  usePageTitle('Thi thử', { back: '/code/practice' })
  const begin = () => {
    if (!userId) return
    const qs = pickMock()
    saveMock(userId, {
      mockId: crypto.randomUUID(),
      ids: qs.map((q) => q.id),
      answers: {},
      marked: [],
      startedAt: new Date().toISOString(),
      durationSec: 0,
    })
    navigate('/code/mock/run')
  }
  return (
    <div className="space-y-3">
      <Card>
        <h3 className="font-display text-lg font-semibold">Đề thi thử {CERT_EXAM.code}</h3>
        <p className="mt-1 text-sm text-muted">
          {CERT_EXAM.questions} câu, {CERT_EXAM.minutes} phút, đạt từ {CERT_EXAM.passPercent}%. Số câu mỗi mảng theo tỷ
          lệ của đề thật; chỉ chấm khi nộp. Có thể thoát giữa chừng và làm tiếp sau (đồng hồ dừng khi thoát).
        </p>
        <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-caption text-muted">
          {CERT_AREAS.map((a) => (
            <li key={a.id} className="flex justify-between gap-2">
              <span className="truncate">{a.title}</span>
              <span className="font-mono">{a.mock}</span>
            </li>
          ))}
        </ul>
      </Card>
      {run ? (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setConfirm(true)}>
            Huỷ bài
          </Button>
          <Button variant="primary" onClick={() => navigate('/code/mock/run')}>
            Làm tiếp ({Object.values(run.answers).filter((x) => x.length).length}/{run.ids.length})
          </Button>
        </div>
      ) : (
        <Button variant="primary" size="lg" className="w-full" icon={<Timer className="size-5" />} onClick={begin}>
          Bắt đầu thi thử
        </Button>
      )}
      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Huỷ bài thi thử?">
        <p className="text-sm text-muted">Bài chưa nộp sẽ bị xoá và không tính vào kết quả.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={() => setConfirm(false)}>Giữ lại</Button>
          <Button
            variant="danger"
            onClick={() => {
              if (userId) clearMock(userId)
              setRun(null)
              setConfirm(false)
            }}
          >
            Huỷ bài
          </Button>
        </div>
      </Sheet>
    </div>
  )
}

function Runner() {
  const navigate = useNavigate()
  const userId = useApp((s) => s.userId)
  const commit = useApp((s) => s.commit)
  const [run, setRun] = useState<MockRun | null>(() => loadMock(userId))
  const [i, setI] = useState(0)
  const [grid, setGrid] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [, setTick] = useState(0)
  const base = useRef(run?.durationSec ?? 0)
  const since = useRef(Date.now())
  const done = useRef(false)
  const runRef = useRef(run)
  runRef.current = run

  const elapsed = () =>
    base.current + (document.visibilityState === 'visible' ? (Date.now() - since.current) / 1000 : 0)

  const persist = useCallback(
    (r: MockRun) => {
      if (!userId || done.current) return
      setRun(r)
      saveMock(userId, r)
    },
    [userId],
  )

  const save = useCallback(() => {
    const r = runRef.current
    if (r) persist({ ...r, durationSec: Math.round(elapsed()) })
  }, [persist])

  const submit = useCallback(() => {
    const r = runRef.current
    if (!r || !userId || done.current) return
    done.current = true
    const qs = r.ids.map((id) => BY_ID.get(id)).filter((q): q is NonNullable<typeof q> => !!q)
    const out = submitMockRows(r.mockId, qs, r.answers, Math.min(elapsed(), CERT_EXAM.minutes * 60), new Date(), () =>
      crypto.randomUUID(),
    )
    commit(out.rows)
    clearMock(userId)
    navigate(`/code/result/${encodeURIComponent(out.rows[0]!.row_key)}`, { replace: true })
  }, [commit, navigate, userId])

  useEffect(() => {
    const t = window.setInterval(() => {
      setTick((x) => x + 1)
      if (elapsed() >= CERT_EXAM.minutes * 60) submit()
    }, 1000)
    return () => window.clearInterval(t)
  }, [submit])

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        base.current += (Date.now() - since.current) / 1000
        since.current = Date.now()
        save()
      } else since.current = Date.now()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [save])

  useEffect(() => () => save(), [save])

  if (!run)
    return (
      <Empty
        action={
          <Link to="/code/mock" className="font-semibold text-accent">
            Bắt đầu thi thử
          </Link>
        }
      >
        Không có bài thi thử nào đang làm.
      </Empty>
    )

  const q = BY_ID.get(run.ids[i]!)
  const total = run.ids.length
  const answered = run.ids.filter((id) => run.answers[id]?.length).length
  const remaining = CERT_EXAM.minutes * 60 - elapsed()
  const marked = run.marked.includes(run.ids[i]!)
  const go = (n: number) => n >= 0 && n < total && setI(n)

  return (
    <div className="flex min-h-full flex-col">
      <div className="sticky -top-3 z-[5] -mx-4 -mt-3 border-b border-line bg-bg/95 px-4 pb-2 pt-2.5 backdrop-blur">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">
            Câu {i + 1}/{total}
          </span>
          <span className="text-caption text-muted">· đã làm {answered}</span>
          <span className="flex-1" />
          <span
            className={cx(
              'inline-flex items-center gap-1 rounded-control px-2 py-1 font-mono text-sm',
              remaining < 600 ? 'bg-danger/15 text-danger' : 'bg-surface-2',
            )}
          >
            <Timer className="size-4" />
            {clock(remaining)}
          </span>
          <button
            onClick={() => setGrid(true)}
            aria-label="Danh sách câu"
            className="inline-flex size-10 items-center justify-center rounded-control text-muted active:bg-surface-2"
          >
            <Grid3x3 className="size-5" />
          </button>
        </div>
        <ProgressBar value={answered / total} className="mt-2" />
      </div>

      <div className="flex-1 pt-3">
        {q ? (
          <CertQuestionView
            q={q}
            given={run.answers[q.id] ?? []}
            onToggle={(n) =>
              persist({ ...run, answers: { ...run.answers, [q.id]: toggleGiven(q, run.answers[q.id] ?? [], n) } })
            }
          />
        ) : (
          <Empty>Câu hỏi này không còn trong ngân hàng.</Empty>
        )}
      </div>

      <div className="sticky bottom-0 -mx-4 mt-4 grid grid-cols-[auto_1fr_auto] items-center gap-2 border-t border-line bg-layer px-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
        <Button aria-label="Câu trước" className="w-12 px-0" disabled={i === 0} onClick={() => go(i - 1)}>
          <ChevronLeft className="size-5" />
        </Button>
        <Button
          variant="ghost"
          icon={<Flag className="size-4" />}
          className={marked ? '!bg-warning/15 !text-warning' : ''}
          onClick={() =>
            persist({
              ...run,
              marked: marked ? run.marked.filter((x) => x !== run.ids[i]) : [...run.marked, run.ids[i]!],
            })
          }
        >
          {marked ? 'Đã đánh dấu' : 'Đánh dấu'}
        </Button>
        {i < total - 1 ? (
          <Button aria-label="Câu sau" variant="primary" className="w-12 px-0" onClick={() => go(i + 1)}>
            <ChevronRight className="size-5" />
          </Button>
        ) : (
          <Button variant="primary" icon={<Send className="size-4" />} onClick={() => setConfirm(true)}>
            Nộp
          </Button>
        )}
      </div>

      <Sheet open={grid} onClose={() => setGrid(false)} title={`${answered}/${total} câu đã làm`}>
        <div className="grid grid-cols-6 gap-2">
          {run.ids.map((id, n) => (
            <button
              key={id}
              onClick={() => {
                go(n)
                setGrid(false)
              }}
              className={cx(
                'relative h-11 rounded-control border text-sm font-semibold',
                n === i ? 'border-accent ring-2 ring-accent/40' : 'border-line',
                run.answers[id]?.length ? 'bg-accent/15 text-accent' : 'bg-surface text-muted',
              )}
            >
              {n + 1}
              {run.marked.includes(id) && <Flag className="absolute right-1 top-1 size-3 text-warning" />}
            </button>
          ))}
        </div>
        <Button
          variant="primary"
          className="mt-4 w-full"
          icon={<Send className="size-4" />}
          onClick={() => {
            setGrid(false)
            setConfirm(true)
          }}
        >
          Nộp bài
        </Button>
      </Sheet>

      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Nộp bài thi thử?">
        <p className="text-sm text-muted">
          Đã trả lời {answered}/{total} câu.
          {total - answered > 0 && (
            <span className="text-warning"> Còn {total - answered} câu trống (tính là sai).</span>
          )}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={() => setConfirm(false)}>Làm tiếp</Button>
          <Button variant="primary" onClick={submit}>
            Nộp bài
          </Button>
        </div>
      </Sheet>
    </div>
  )
}

export default function CodeMock() {
  const { pathname } = useLocation()
  return pathname.endsWith('/run') ? <Runner /> : <Start />
}
