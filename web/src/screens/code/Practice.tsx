// Luyện câu hỏi Java theo mảng (PLAN UX 5.2): chọn số câu và mảng, nút "Bắt đầu 10 câu · <mảng>" trên ActionBar.
// Lượt luyện chạy ở chế độ tập trung bằng bộ làm bài chung với ISTQB (ExamKit): Kiểm tra từng câu kèm giải thích,
// Bỏ qua, đánh dấu, lưới câu; lượt lưu trên máy (lq.cert.practice.<user>) để "Làm tiếp" sau khi đổi tab.
// Kết thúc: trang tổng kết có thẻ điểm, "Xem lại N câu sai" và xem lại từng câu.
import { ListChecks, RotateCcw, Shuffle, Target, Timer } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { CERT_AREAS, CERT_EXAM, type CertAreaId } from '@modules/code/shared/cert'
import { RESULT_TEXT } from '@shared/istqbResult'
import { ExamBar, ExamHeader, QuestionNavigator, SubmitSheet, useExamSwipe } from '../../components/ExamKit'
import { canGoBack, ExitDialog, FocusLayout } from '../../components/Focus'
import { useSyncStatus } from '../../components/SyncStatus'
import {
  ActionBar,
  Button,
  buttonClass,
  Card,
  Chip,
  ConfirmDialog,
  cx,
  Empty,
  ListCard,
  RowLink,
  SectionTitle,
  Segmented,
} from '../../components/ui'
import { BY_ID, checkRows, pickPractice } from '../../lib/cert'
import { clock } from '../../lib/istqb'
import { scrollMainToTop } from '../../lib/scroll'
import { useApp } from '../../store'
import { CertAiHelp } from './CertAiHelp'
import {
  areaTitle,
  CertQuestionView,
  CertReview,
  CertScoreCard,
  clearPractice,
  loadMock,
  loadPractice,
  savePractice,
  toggleGiven,
  useCert,
  useNoteTrack,
  type CertReviewItem,
  type PracticeRun,
} from './parts'

const COUNTS = ['5', '10', '20', '30'] as const

// Lối vào thi thử (không còn là tab riêng): một hàng liên kết như các lối vào khác, không phải thẻ mời thứ hai
function MockEntry({ running, last }: { running: boolean; last: number | null }) {
  return (
    <ListCard>
      <RowLink to="/code/mock">
        <span className="flex items-center gap-3" data-testid="code-mock-entry">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
            <Timer className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-body font-semibold">
              {running ? 'Làm tiếp bài thi thử' : `Thi thử ${CERT_EXAM.code}`}
            </span>
            <span className="block text-caption text-muted">
              {CERT_EXAM.questions} câu · {CERT_EXAM.minutes} phút · đạt từ {CERT_EXAM.passPercent}%
              {last !== null ? ` · lần trước ${last}%` : ''}
            </span>
          </span>
        </span>
      </RowLink>
    </ListCard>
  )
}

/** Lượt mới: chọn câu theo mảng và lưu trên máy (ghi đè lượt cũ). */
function useStartPractice() {
  const navigate = useNavigate()
  const userId = useApp((s) => s.userId)
  const { state } = useCert()
  return (area: CertAreaId | '', count: number, replace = false) => {
    if (!userId) return
    const qs = pickPractice(state, area || null, count)
    savePractice(userId, {
      id: crypto.randomUUID(),
      area,
      ids: qs.map((q) => q.id),
      answers: {},
      results: {},
      marked: [],
      xp: 0,
      index: 0,
      durationSec: 0,
      startedAt: new Date().toISOString(),
    })
    navigate('/code/practice/run', { replace })
  }
}

function Start() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const userId = useApp((s) => s.userId)
  const { areas, mocks } = useCert()
  const startPractice = useStartPractice()
  const [area, setArea] = useState<CertAreaId | ''>(() => {
    const a = params.get('area')
    return CERT_AREAS.some((x) => x.id === a) ? (a as CertAreaId) : ''
  })
  const [count, setCount] = useState<string>('10')
  const [run, setRun] = useState(() => loadPractice(userId))
  const [ask, setAsk] = useState(false)
  const open = run && !run.finishedAt ? run : null
  const checked = open ? open.ids.filter((id) => id in open.results).length : 0
  const label = `Bắt đầu ${count} câu · ${areaTitle(area)}`
  const start = () => (open ? setAsk(true) : startPractice(area, Number(count)))

  return (
    <div className="space-y-3">
      <MockEntry running={!!loadMock(userId)} last={mocks[0]?.percent ?? null} />
      <Card>
        <h3 className="font-semibold">Số câu</h3>
        <div className="mt-2">
          <Segmented
            value={count}
            onChange={setCount}
            label="Số câu"
            options={COUNTS.map((n) => ({ value: n, label: `${n} câu` }))}
          />
        </div>
        <h3 className="mt-4 font-semibold">Chọn mảng</h3>
        <p className="mt-0.5 text-body text-muted">
          Câu chưa làm ra trước, rồi câu sai lần trước, rồi phần còn lại. Mỗi câu chấm ngay và có giải thích.
        </p>
        <div className="mt-3 space-y-1.5" role="radiogroup" aria-label="Mảng luyện">
          {[{ id: '' as const, title: 'Tất cả các mảng', answered: 0, questions: 0, accuracy: null }, ...areas].map(
            (a) => {
              const active = area === a.id
              return (
                <button
                  key={a.id || 'all'}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setArea(a.id)}
                  className={cx(
                    'flex min-h-11 w-full items-center gap-2 rounded-control border px-3 py-1.5 text-left text-body',
                    active ? 'border-accent bg-accent/10 font-semibold text-accent' : 'border-line active:bg-surface-2',
                  )}
                >
                  {/* Tên mảng xuống dòng khi dài, không cắt chữ (p-code-11) */}
                  <span className="min-w-0 flex-1 break-words">{a.title}</span>
                  {a.id && (
                    <span className="shrink-0 font-mono text-caption text-muted">
                      {a.answered}/{a.questions}
                      {a.accuracy !== null ? ` · ${Math.round(a.accuracy * 100)}%` : ''}
                    </span>
                  )}
                </button>
              )
            },
          )}
        </div>
      </Card>

      {/* Nút bắt đầu luôn thấy trên thanh đáy và ghi rõ lựa chọn (PLAN 5.2). Có lượt dở: "Làm tiếp" là nút chính */}
      <ActionBar className={open ? 'grid grid-cols-2' : 'block'}>
        {open ? (
          <>
            <Button icon={<Shuffle className="size-4" />} onClick={start} data-testid="code-practice-start">
              Lượt mới
            </Button>
            <Button variant="primary" onClick={() => navigate('/code/practice/run')} data-testid="code-practice-resume">
              Làm tiếp ({checked}/{open.ids.length})
            </Button>
          </>
        ) : (
          <Button
            variant="primary"
            className="w-full min-w-0"
            icon={<Target className="size-4" />}
            onClick={start}
            data-testid="code-practice-start"
          >
            <span className="min-w-0 truncate">{label}</span>
          </Button>
        )}
      </ActionBar>

      <ConfirmDialog
        open={ask}
        title="Bỏ lượt luyện đang dở?"
        body={`Lượt "${open ? areaTitle(open.area) : ''}" còn ${open ? open.ids.length - checked : 0} câu chưa làm. Câu đã kiểm tra vẫn được tính vào tiến độ.`}
        cancelLabel="Quay lại"
        confirmLabel={label}
        onCancel={() => setAsk(false)}
        onConfirm={() => {
          setAsk(false)
          setRun(null)
          startPractice(area, Number(count))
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
  const { state } = useCert()
  const [run, setRun] = useState<PracticeRun | null>(() => {
    const r = loadPractice(userId)
    return r && !r.finishedAt ? r : null
  })
  const [grid, setGrid] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [exit, setExit] = useState(false)
  const [, setTick] = useState(0)
  const base = useRef(run?.durationSec ?? 0)
  const since = useRef(Date.now())
  const ended = useRef(false)
  const runRef = useRef(run)
  runRef.current = run

  const elapsed = () =>
    base.current + (document.visibilityState === 'visible' ? (Date.now() - since.current) / 1000 : 0)

  const persist = useCallback(
    (r: PracticeRun) => {
      if (!userId || ended.current) return
      setRun(r)
      savePractice(userId, r)
    },
    [userId],
  )
  const save = useCallback(() => {
    const r = runRef.current
    if (r) persist({ ...r, durationSec: Math.round(elapsed()) })
  }, [persist])

  useEffect(() => {
    const t = window.setInterval(() => setTick((x) => x + 1), 1000)
    return () => window.clearInterval(t)
  }, [])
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
  // Rời màn (đổi tab, quay lại): lưu lượt để làm tiếp
  useEffect(() => () => save(), [save])

  const index = run?.index ?? 0
  const first = useRef(true)
  useEffect(() => {
    if (first.current) first.current = false
    else scrollMainToTop()
  }, [index])

  // Vừa bấm "Kiểm tra": cuộn tới phần giải thích
  const resultRef = useRef<HTMLDivElement>(null)
  const toResult = useRef(false)
  useEffect(() => {
    if (!toResult.current || !resultRef.current) return
    toResult.current = false
    resultRef.current.scrollIntoView({ block: 'nearest' })
  })

  const goRef = useRef<(i: number) => void>(() => undefined)
  const swipe = useExamSwipe((d) => goRef.current(index + d))

  if (!run)
    return (
      <FocusLayout title="Luyện tập" back="/code/practice">
        <Empty
          action={
            <Link to="/code/practice" className="font-semibold text-accent">
              Chọn mảng để luyện
            </Link>
          }
        >
          Không có lượt luyện nào đang làm.
        </Empty>
      </FocusLayout>
    )

  const total = run.ids.length
  const id = run.ids[index]!
  const q = BY_ID.get(id)
  const given = run.answers[id] ?? []
  const revealed = id in run.results
  const checkedCount = run.ids.filter((x) => x in run.results).length
  const correct = run.ids.filter((x) => run.results[x]).length
  const unchecked = run.ids.map((x, i) => (x in run.results ? -1 : i)).filter((i) => i >= 0)
  const markedList = run.ids.map((x, i) => (run.marked.includes(x) ? i : -1)).filter((i) => i >= 0)
  const nextOpen = unchecked.find((i) => i > index) ?? unchecked[0]
  const marked = run.marked.includes(id)

  const go = (i: number) => {
    if (i < 0 || i >= total || i === index) return
    persist({ ...run, index: i })
  }
  goRef.current = go

  const check = () => {
    if (!q) return
    const r = checkRows(state, q, given, new Date(), () => crypto.randomUUID())
    commit(r.rows)
    toResult.current = true
    persist({
      ...run,
      answers: { ...run.answers, [id]: r.given },
      results: { ...run.results, [id]: r.correct },
      xp: run.xp + r.xp,
    })
  }

  const finish = () => {
    if (!userId) return
    ended.current = true
    savePractice(userId, { ...run, durationSec: Math.round(elapsed()), finishedAt: new Date().toISOString() })
    navigate('/code/practice/result', { replace: true })
  }

  const saveAndExit = () => {
    setExit(false)
    save()
    if (canGoBack()) navigate(-1)
    else navigate('/code/practice', { replace: true })
  }
  const discard = () => {
    if (!userId) return
    setExit(false)
    ended.current = true
    clearPractice(userId)
    navigate('/code/practice', { replace: true })
  }

  return (
    <ExamHeader
      title={`Luyện tập · ${areaTitle(run.area)}`}
      seconds={elapsed()}
      countdown={false}
      clock={clock}
      progress={checkedCount / total}
      onExit={() => {
        save()
        setExit(true)
      }}
    >
      <div className="flex min-h-full flex-col" {...swipe} data-exam-body>
        <div className="flex-1 space-y-3">
          <p className="text-caption text-muted" data-testid="code-practice-score">
            {checkedCount ? `Đúng ${correct}/${checkedCount} câu đã kiểm tra` : 'Chọn đáp án rồi bấm Kiểm tra'}
          </p>
          {q ? (
            <CertQuestionView
              key={id}
              q={q}
              given={given}
              checked={revealed}
              onToggle={(i) => persist({ ...run, answers: { ...run.answers, [id]: toggleGiven(q, given, i) } })}
            />
          ) : (
            <Empty
              title="Câu này không còn trong ngân hàng"
              description="Câu đã được bỏ khỏi bộ đề. Chuyển sang câu khác."
            />
          )}
          <div ref={resultRef} className="scroll-mb-4">
            {q && revealed && !run.results[id] && <CertAiHelp key={id} q={q} given={given} />}
          </div>
        </div>

        <ExamBar
          index={index}
          total={total}
          marked={marked}
          onGo={go}
          onMark={() => persist({ ...run, marked: marked ? run.marked.filter((x) => x !== id) : [...run.marked, id] })}
          onOpenGrid={() => setGrid(true)}
          onSubmit={() => (unchecked.length ? setConfirm(true) : finish())}
          check={{ pending: !revealed, ready: !!q && given.length === q.answers.length, onCheck: check }}
        />

        <QuestionNavigator
          open={grid}
          onClose={() => setGrid(false)}
          items={run.ids.map((x) => ({ answered: x in run.results, marked: run.marked.includes(x) }))}
          current={index}
          nextOpen={nextOpen}
          onPick={(i) => {
            go(i)
            setGrid(false)
          }}
          onSubmit={() => {
            setGrid(false)
            if (unchecked.length) setConfirm(true)
            else finish()
          }}
        />

        <SubmitSheet
          open={confirm}
          onClose={() => setConfirm(false)}
          total={total}
          unanswered={unchecked}
          marked={markedList}
          unansweredLabel="Câu chưa kiểm tra (không tính vào lượt) – chạm để quay lại:"
          onPick={(i) => {
            setConfirm(false)
            go(i)
          }}
          onSubmit={finish}
          note="Câu đã kiểm tra đã được lưu vào tiến độ."
          idPrefix="code-practice"
        />

        <ExitDialog
          open={exit}
          onContinue={() => setExit(false)}
          onSaveExit={saveAndExit}
          onDiscard={discard}
          discardMessage="Lượt luyện này sẽ bị xóa. Các câu đã kiểm tra vẫn được tính vào tiến độ."
        />
      </div>
    </ExamHeader>
  )
}

// Tổng kết lượt luyện: thẻ điểm, "Xem lại N câu sai", xem lại từng câu, Bước tiếp theo
function Summary() {
  const userId = useApp((s) => s.userId)
  const sync = useSyncStatus()
  const startPractice = useStartPractice()
  const [run] = useState(() => loadPractice(userId))
  const [jump, setJump] = useState<{ i: number; n: number } | null>(null)
  if (!run?.finishedAt)
    return (
      <Empty
        action={
          <Link to="/code/practice" className="font-semibold text-accent">
            Chọn mảng để luyện
          </Link>
        }
      >
        Không có lượt luyện nào vừa xong.
      </Empty>
    )
  const items: CertReviewItem[] = run.ids
    .map((id) => BY_ID.get(id))
    .filter((q): q is NonNullable<typeof q> => !!q)
    .map((q) => ({
      q,
      given: run.answers[q.id] ?? [],
      state: !(q.id in run.results) ? 'skipped' : run.results[q.id] ? 'correct' : 'wrong',
      marked: run.marked.includes(q.id),
    }))
  const correct = items.filter((x) => x.state === 'correct').length
  const wrong = items.filter((x) => x.state === 'wrong').length
  const skipped = items.length - correct - wrong
  const notCorrect = wrong + skipped
  const firstWrong = items.findIndex((x) => x.state !== 'correct')
  const synced = sync.kind === 'ok' || sync.kind === 'syncing'
  const summary =
    `Đúng ${correct}/${items.length}` +
    // Cùng cách đếm với nút "Xem lại N câu sai": câu bỏ qua tính là sai, như ISTQB (duyệt GĐ5)
    (notCorrect ? ` · ${notCorrect} câu sai cần xem lại` : ' · không có câu sai.') +
    (notCorrect && skipped ? ` (gồm ${skipped} câu bỏ qua).` : notCorrect ? '.' : '')
  const again = () => startPractice(run.area, run.ids.length, true)

  return (
    <div className="space-y-3">
      <CertScoreCard
        correct={correct}
        wrong={wrong}
        skipped={skipped}
        summary={summary}
        chips={
          <>
            <Chip tone="accent">{areaTitle(run.area)}</Chip>
            {run.durationSec > 0 && <Chip>{clock(run.durationSec)}</Chip>}
            {run.xp > 0 && <Chip tone="success">+{run.xp} XP</Chip>}
          </>
        }
      >
        <p className="mt-2 text-caption text-muted" data-testid="code-practice-sync">
          {synced ? 'Đã lưu và đồng bộ với máy tính.' : 'Đã lưu trên máy, sẽ gửi khi có mạng.'}
        </p>
        {notCorrect > 0 ? (
          <Button
            variant="primary"
            className="mt-3 w-full"
            icon={<ListChecks className="size-4" />}
            onClick={() => setJump({ i: firstWrong, n: Date.now() })}
            data-testid="code-review-wrong"
          >
            {RESULT_TEXT.reviewWrong(notCorrect)}
          </Button>
        ) : (
          <Button
            variant="primary"
            className="mt-3 w-full"
            icon={<RotateCcw className="size-4" />}
            onClick={again}
            data-testid="code-practice-again"
          >
            Lượt mới · {run.ids.length} câu
          </Button>
        )}
      </CertScoreCard>

      <SectionTitle>{RESULT_TEXT.reviewTitle}</SectionTitle>
      <CertReview items={items} jump={jump} aiHelp={(it) => <CertAiHelp q={it.q} given={it.given} />} />

      <SectionTitle>{RESULT_TEXT.nextTitle}</SectionTitle>
      <div className="grid grid-cols-2 gap-2" data-testid="code-practice-next">
        <Link to="/code/practice" className={buttonClass('secondary')}>
          Đổi mảng
        </Link>
        {notCorrect > 0 ? (
          <Button icon={<RotateCcw className="size-4" />} onClick={again} data-testid="code-practice-again">
            Lượt mới
          </Button>
        ) : (
          <Link to="/code/mock" className={buttonClass('secondary')}>
            Thi thử
          </Link>
        )}
      </div>
    </div>
  )
}

export default function CodePractice() {
  const { pathname } = useLocation()
  if (pathname.endsWith('/run')) return <Runner />
  if (pathname.endsWith('/result')) return <Summary />
  return <Start />
}
