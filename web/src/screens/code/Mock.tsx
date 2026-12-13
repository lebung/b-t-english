// Thi thử Java 1Z0-830: 50 câu chia theo mảng như đề thật, 120 phút, chấm khi nộp (như desktop)
import { CornerDownRight, Timer, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { CERT_AREAS, CERT_EXAM } from '@modules/code/shared/cert'
import { ExamBar, ExamHeader, QuestionNavigator, SubmitSheet, useExamSwipe } from '../../components/ExamKit'
import { canGoBack, ExitDialog, FocusLayout } from '../../components/Focus'
import { usePageTitle } from '../../components/Page'
import { ActionBar, Button, Card, ConfirmDialog, Empty } from '../../components/ui'
import { BY_ID, pickMock, submitMockRows } from '../../lib/cert'
import { clock } from '../../lib/istqb'
import { scrollMainToTop } from '../../lib/scroll'
import { useApp } from '../../store'
import { CertQuestionView, clearMock, loadMock, saveMock, toggleGiven, useNoteTrack, type MockRun } from './parts'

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
        <h3 className="font-display text-body-lg font-semibold">Đề thi thử {CERT_EXAM.code}</h3>
        <p className="mt-1 text-body text-muted">
          {CERT_EXAM.questions} câu, {CERT_EXAM.minutes} phút, đạt từ {CERT_EXAM.passPercent}%. Số câu mỗi mảng theo tỷ
          lệ của đề thật; chỉ chấm khi nộp. Có thể thoát giữa chừng và làm tiếp sau (đồng hồ dừng khi thoát).
        </p>
        {/* Một cột, tên mảng xuống dòng khi dài (không cắt chữ), số câu canh phải */}
        <ul className="mt-3 divide-y divide-line text-body" data-testid="code-mock-areas">
          {CERT_AREAS.map((a) => (
            <li key={a.id} className="flex items-baseline justify-between gap-3 py-1.5">
              <span className="min-w-0 break-words">{a.title}</span>
              <span className="shrink-0 font-mono tabular-nums text-muted">{a.mock} câu</span>
            </li>
          ))}
        </ul>
      </Card>
      {/* Nút chính luôn thấy trên thanh đáy như Luyện tập (duyệt GĐ5: 11 hàng mảng đẩy "Làm tiếp" khỏi màn đầu ở 320) */}
      <ActionBar className={run ? 'grid grid-cols-2' : 'block'}>
        {run ? (
          <>
            <Button icon={<Trash2 className="size-4" />} onClick={() => setConfirm(true)}>
              Hủy bài
            </Button>
            <Button variant="primary" onClick={() => navigate('/code/mock/run')}>
              Làm tiếp ({Object.values(run.answers).filter((x) => x.length).length}/{run.ids.length})
            </Button>
          </>
        ) : (
          <Button variant="primary" className="w-full" icon={<Timer className="size-5" />} onClick={begin}>
            Bắt đầu thi thử
          </Button>
        )}
      </ActionBar>
      <ConfirmDialog
        open={confirm}
        title="Hủy bài thi thử?"
        body="Bài chưa nộp sẽ bị xóa và không tính vào kết quả."
        cancelLabel="Tiếp tục làm bài"
        confirmLabel="Xóa bài làm"
        danger
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          if (userId) clearMock(userId)
          setRun(null)
          setConfirm(false)
        }}
      />
    </div>
  )
}

function Runner() {
  useNoteTrack('cert')
  const navigate = useNavigate()
  const userId = useApp((s) => s.userId)
  const commit = useApp((s) => s.commit)
  const [run, setRun] = useState<MockRun | null>(() => loadMock(userId))
  // Làm tiếp: mở ở câu chưa trả lời đầu tiên (dạng bài lưu không đổi, không có vị trí câu)
  const [i, setI] = useState(() => {
    const r = loadMock(userId)
    const n = r ? r.ids.findIndex((id) => !r.answers[id]?.length) : 0
    return n < 0 ? 0 : n
  })
  const [grid, setGrid] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [exit, setExit] = useState(false)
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

  // Sang câu mới thì bắt đầu ở đầu câu (vùng cuộn là <main> của khung app)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) first.current = false
    else scrollMainToTop()
  }, [i])

  const goRef = useRef<(n: number) => void>(() => undefined)
  const swipe = useExamSwipe((d) => goRef.current(i + d))

  if (!run)
    return (
      <FocusLayout title={`Thi thử ${CERT_EXAM.code}`} back="/code/mock">
        <Empty
          action={
            <Link to="/code/mock" className="font-semibold text-accent">
              Bắt đầu thi thử
            </Link>
          }
        >
          Không có bài thi thử nào đang làm.
        </Empty>
      </FocusLayout>
    )

  const q = BY_ID.get(run.ids[i]!)
  const total = run.ids.length
  const answered = run.ids.filter((id) => run.answers[id]?.length).length
  // Như ISTQB: câu chỉ tính đã trả lời khi chọn đủ số phương án
  const unanswered = run.ids
    .map((id, n) => ((run.answers[id]?.length ?? 0) >= (BY_ID.get(id)?.answers.length ?? 1) ? -1 : n))
    .filter((n) => n >= 0)
  const markedList = run.ids.map((id, n) => (run.marked.includes(id) ? n : -1)).filter((n) => n >= 0)
  const nextOpen = unanswered.find((n) => n > i) ?? unanswered[0]
  const remaining = CERT_EXAM.minutes * 60 - elapsed()
  const marked = run.marked.includes(run.ids[i]!)
  const go = (n: number) => n >= 0 && n < total && n !== i && setI(n)
  goRef.current = go

  const saveAndExit = () => {
    setExit(false)
    save()
    if (canGoBack()) navigate(-1)
    else navigate('/code/mock', { replace: true })
  }
  const discard = () => {
    if (!userId) return
    setExit(false)
    done.current = true
    clearMock(userId)
    navigate('/code/mock', { replace: true })
  }

  return (
    <ExamHeader
      title={`Thi thử ${CERT_EXAM.code}`}
      seconds={remaining}
      countdown
      warnBelow={600}
      clock={clock}
      progress={answered / total}
      onExit={() => {
        save()
        setExit(true)
      }}
    >
      <div className="flex min-h-full flex-col" {...swipe} data-exam-body>
        <div className="flex-1 space-y-3">
          {q ? (
            <CertQuestionView
              q={q}
              given={run.answers[q.id] ?? []}
              onToggle={(n) =>
                persist({ ...run, answers: { ...run.answers, [q.id]: toggleGiven(q, run.answers[q.id] ?? [], n) } })
              }
            />
          ) : (
            <Empty
              title="Câu này không còn trong ngân hàng"
              description="Câu đã được bỏ khỏi bộ đề. Chuyển sang câu khác."
            />
          )}
          {q &&
            (run.answers[q.id]?.length ?? 0) >= q.answers.length &&
            nextOpen !== undefined &&
            nextOpen !== i + 1 &&
            nextOpen !== i && (
              <button
                type="button"
                onClick={() => go(nextOpen)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-1 text-body font-semibold text-accent active:bg-surface-2"
              >
                <CornerDownRight className="size-4" /> Tới câu chưa trả lời ({nextOpen + 1})
              </button>
            )}
        </div>

        {/* Thanh đáy chung với ISTQB (PLAN 5.2): Trước · Đánh dấu · "x/y" (lưới câu) · Câu sau, câu cuối "Nộp bài" */}
        <ExamBar
          index={i}
          total={total}
          marked={marked}
          onGo={go}
          onMark={() =>
            persist({
              ...run,
              marked: marked ? run.marked.filter((x) => x !== run.ids[i]) : [...run.marked, run.ids[i]!],
            })
          }
          onOpenGrid={() => setGrid(true)}
          onSubmit={() => setConfirm(true)}
        />

        <QuestionNavigator
          open={grid}
          onClose={() => setGrid(false)}
          items={run.ids.map((id) => ({ answered: !!run.answers[id]?.length, marked: run.marked.includes(id) }))}
          current={i}
          nextOpen={nextOpen}
          onPick={(n) => {
            go(n)
            setGrid(false)
          }}
          onSubmit={() => {
            setGrid(false)
            setConfirm(true)
          }}
        />

        <SubmitSheet
          open={confirm}
          onClose={() => setConfirm(false)}
          total={total}
          unanswered={unanswered}
          marked={markedList}
          onPick={(n) => {
            setConfirm(false)
            go(n)
          }}
          onSubmit={submit}
          note={`Sau khi nộp không sửa được nữa. Kết quả đồng bộ sang máy tính. Còn ${clock(remaining)}.`}
          idPrefix="code"
        />

        <ExitDialog open={exit} onContinue={() => setExit(false)} onSaveExit={saveAndExit} onDiscard={discard} />
      </div>
    </ExamHeader>
  )
}

export default function CodeMock() {
  const { pathname } = useLocation()
  return pathname.endsWith('/run') ? <Runner /> : <Start />
}
