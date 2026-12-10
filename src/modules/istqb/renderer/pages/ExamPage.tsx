// Làm bài thi ở chế độ tập trung (PLAN 2.1): đếm ngược, đi lại tự do, đánh dấu xem lại, lưu từng đáp án ngay.
// Không hoạt ảnh để giữ tập trung. Thoát qua hộp thoại (Tiếp tục · Lưu và thoát · Hủy bài này)
import { ArrowLeft, ArrowRight, Clock, Flag, Send } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, ConfirmDialog, cx, ErrorState, Kbd, LoadingBlock } from '@/components/ui'
import { FocusLayout } from '@/components/learning'
import { api, toApiError } from '@/lib/api'
import type { ExamView } from '../../shared/types'
import { QuestionBody } from '../components/common'
import { kLabel } from '../labels'

// Định dạng số giây thành m:ss
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

// Danh sách số câu gọn: "3, 7, 12" hoặc "3, 7, 12 … (+5)"
const nums = (xs: number[], max = 12) =>
  xs.length <= max ? xs.join(', ') : `${xs.slice(0, max).join(', ')} … (+${xs.length - max})`

// Trang làm bài thi
export default function IstqbExamPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [exam, setExam] = useState<ExamView | null>(null)
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [given, setGiven] = useState<string[][]>([])
  const [marked, setMarked] = useState<boolean[]>([])
  const [i, setI] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [confirm, setConfirm] = useState<'submit' | null>(null)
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

  // Cộng thời gian đã dùng cho câu hiện tại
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

  // Hủy bài (từ hộp thoại Thoát): xóa lượt chưa nộp rồi về trang chủ ISTQB
  const discard = useCallback(async () => {
    if (!exam) return
    submitted.current = true
    try {
      await api('istqb:discard', { attemptId: exam.attemptId })
      navigate('/istqb', { replace: true })
    } catch (e) {
      submitted.current = false
      setErr(toApiError(e).message)
    }
  }, [exam, navigate])

  useEffect(() => {
    if (exam && left === 0) void submit()
  }, [exam, left, submit])

  const q = exam?.questions[i]
  const sel = given[i] ?? []
  const go = (j: number) => {
    void save(i, sel, marked[i] ?? false)
    setI(j)
  }
  const toggle = (key: string) => {
    if (!q) return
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

  // Phím tắt: A–D hoặc 1–4 chọn phương án, ←/→ đổi câu, F đánh dấu. Bỏ qua khi đang gõ hoặc có hộp thoại
  const keys = useRef({ toggle, go, toggleMark, i, total: 0, options: [] as string[], blocked: false })
  useEffect(() => {
    keys.current = {
      toggle,
      go,
      toggleMark,
      i,
      total: exam?.questions.length ?? 0,
      options: q?.options.map((o) => o.key) ?? [],
      blocked: !!confirm || busy,
    }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = keys.current
      if (k.blocked || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      const t = e.target as HTMLElement | null
      if (t?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return
      if (document.querySelector('[role="dialog"]')) return
      const key = e.key.toLowerCase()
      const byNum = /^[1-9]$/.test(key) ? k.options[Number(key) - 1] : undefined
      const opt = k.options.includes(key) ? key : byNum
      if (opt) {
        e.preventDefault()
        k.toggle(opt)
      } else if (e.key === 'ArrowRight' && k.i < k.total - 1) {
        e.preventDefault()
        k.go(k.i + 1)
      } else if (e.key === 'ArrowLeft' && k.i > 0) {
        e.preventDefault()
        k.go(k.i - 1)
      } else if (key === 'f') {
        e.preventDefault()
        k.toggleMark()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Đang tải hoặc lỗi: khung tập trung vẫn có nút Thoát (chưa có gì để lưu nên đi luôn)
  if (loadErr || !exam || !q)
    return (
      <FocusLayout title="Bài thi" exit={{ to: '/istqb', confirm: false }} testId="page-istqb-exam-loading">
        {loadErr ? <ErrorState error={loadErr} /> : <LoadingBlock rows={4} />}
      </FocusLayout>
    )
  const total = exam.questions.length
  const isDone = (j: number) => (given[j]?.length ?? 0) === exam.questions[j]!.select
  const answered = exam.questions.filter((_, j) => isDone(j)).length
  const unanswered = exam.questions.map((_, j) => j).filter((j) => !isDone(j))
  const markedList = marked.map((m, j) => (m ? j : -1)).filter((j) => j >= 0)
  const low = left < 300
  const nextOpen = unanswered.find((j) => j > i) ?? unanswered[0]
  const last = i >= total - 1

  return (
    <FocusLayout
      testId="page-istqb-exam"
      title={exam.title}
      scrollKey={i}
      progress={{ value: answered / total, label: 'Số câu đã trả lời', now: answered, max: total }}
      status={
        <>
          <span
            className={cx(
              'flex items-center gap-1.5 rounded-full px-3 py-1 font-code text-body font-semibold tabular-nums',
              low ? 'bg-danger/15 text-danger' : 'bg-surface-3',
            )}
            data-testid="istqb-timer"
            role="timer"
            aria-label={`Còn ${fmt(left)}`}
          >
            <Clock className="size-4" /> {fmt(left)}
          </span>
          <span className="text-body text-muted tabular-nums max-[700px]:hidden" data-testid="istqb-answered">
            <b className="text-text">{answered}</b>/{total} đã trả lời
          </span>
        </>
      }
      action={
        <Button
          icon={<Send className="size-4" />}
          loading={busy}
          onClick={() => setConfirm('submit')}
          data-testid="istqb-submit"
        >
          Nộp bài
        </Button>
      }
      exit={{
        to: '/istqb',
        onSave: () => save(i, sel, marked[i] ?? false),
        onDiscard: discard,
      }}
      footer={
        <>
          <Button icon={<ArrowLeft className="size-4" />} disabled={i === 0} onClick={() => go(i - 1)}>
            Câu trước
          </Button>
          <Button
            variant="ghost"
            className={cx(marked[i] && 'bg-warning/15 text-warning hover:bg-warning/25 hover:text-warning')}
            icon={<Flag className="size-4" />}
            onClick={toggleMark}
            aria-pressed={!!marked[i]}
            data-testid="istqb-mark"
          >
            {marked[i] ? 'Đã đánh dấu' : 'Đánh dấu xem lại'}
          </Button>
          <p className="mx-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-caption text-muted max-[1100px]:hidden">
            <span>
              <Kbd>A</Kbd>–<Kbd>{(q.options[q.options.length - 1]?.key ?? 'd').toUpperCase()}</Kbd> chọn
            </span>
            <span>
              <Kbd>←</Kbd> <Kbd>→</Kbd> đổi câu
            </span>
            <span>
              <Kbd>F</Kbd> đánh dấu
            </span>
            <span>Đáp án được lưu ngay khi chọn.</span>
          </p>
          {last ? (
            <Button
              variant="primary"
              className="ml-auto"
              icon={<Send className="size-4" />}
              loading={busy}
              onClick={() => setConfirm('submit')}
              data-testid="istqb-submit-last"
            >
              Nộp bài
            </Button>
          ) : (
            <Button variant="primary" className="ml-auto" onClick={() => go(i + 1)} data-testid="istqb-next">
              Câu sau <ArrowRight className="size-4" />
            </Button>
          )}
        </>
      }
      aside={
        <div className="rounded-card border border-line bg-surface p-4 shadow-card">
          <div className="mb-3 flex items-baseline justify-between">
            <span className="text-body font-semibold">Danh sách câu</span>
            <span className="text-caption text-muted tabular-nums">đạt từ {exam.passScore} câu</span>
          </div>
          <div className="grid grid-cols-5 gap-x-1.5 gap-y-1" data-testid="istqb-navigator">
            {exam.questions.map((x, j) => (
              <button
                key={j}
                type="button"
                onClick={() => go(j)}
                className={cx(
                  'relative h-9 rounded-control border text-caption font-semibold tabular-nums transition-colors',
                  j === i ? 'border-accent ring-2 ring-accent/40' : 'border-line hover:border-line-strong',
                  (given[j]?.length ?? 0) === x.select ? 'bg-accent/15 text-accent' : 'bg-surface text-muted',
                )}
                aria-label={`Câu ${j + 1}${isDone(j) ? ', đã trả lời' : ', chưa trả lời'}${marked[j] ? ', đánh dấu xem lại' : ''}`}
                aria-current={j === i ? 'step' : undefined}
              >
                {j + 1}
                {marked[j] && (
                  <Flag className="absolute -top-1.5 -right-1.5 size-3.5 fill-warning text-warning" aria-hidden />
                )}
              </button>
            ))}
          </div>
          <div className="mt-4 space-y-1.5 border-t border-line pt-3 text-caption text-muted">
            <div className="flex items-center gap-2">
              <span className="size-3 rounded-control border border-accent/40 bg-accent/15" /> Đã trả lời
              <span className="ml-auto tabular-nums">{answered}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="size-3 rounded-control border border-line bg-surface" /> Chưa trả lời
              <span className="ml-auto tabular-nums">{unanswered.length}</span>
            </div>
            <div className="flex items-center gap-2">
              <Flag className="size-3.5 fill-warning text-warning" /> Đánh dấu xem lại
              <span className="ml-auto tabular-nums">{markedList.length}</span>
            </div>
          </div>
          {nextOpen !== undefined && nextOpen !== i && (
            <Button size="sm" variant="ghost" className="mt-3 w-full" onClick={() => go(nextOpen)}>
              Tới câu chưa trả lời ({nextOpen + 1})
            </Button>
          )}
        </div>
      }
    >
      <section
        className="min-w-0 rounded-card border border-line bg-surface p-6 shadow-card"
        aria-label={`Câu ${i + 1}`}
      >
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="font-display text-subtitle font-semibold tabular-nums">
            Câu {i + 1}
            <span className="text-body-lg font-normal text-faint">/{total}</span>
          </span>
          <Badge tone="info">{kLabel(q.k)}</Badge>
          <Badge>{q.lo}</Badge>
          {marked[i] && (
            <Badge tone="warning">
              <Flag className="size-3.5" /> Đang đánh dấu
            </Badge>
          )}
          <span className={cx('ml-auto text-caption', q.official ? 'text-info' : 'text-faint')}>{q.originLabel}</span>
        </div>
        <QuestionBody
          translatable
          fixedLang={exam.examLang ?? 'en'}
          stem={q.stem}
          options={q.options}
          select={q.select}
          selected={sel}
          onToggle={toggle}
          size="lg"
        />
      </section>
      {err && <p className="mt-3 text-body text-danger">{err}</p>}

      <ConfirmDialog
        open={confirm === 'submit'}
        title="Nộp bài thi?"
        body={
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-control bg-surface-2 p-2">
                <div className="font-display text-subtitle font-semibold text-text tabular-nums">{answered}</div>
                <div className="text-caption">đã trả lời</div>
              </div>
              <div className={cx('rounded-control p-2', unanswered.length ? 'bg-danger/10' : 'bg-surface-2')}>
                <div
                  className={cx(
                    'font-display text-subtitle font-semibold tabular-nums',
                    unanswered.length ? 'text-danger' : 'text-text',
                  )}
                >
                  {unanswered.length}
                </div>
                <div className="text-caption">chưa trả lời</div>
              </div>
              <div className={cx('rounded-control p-2', markedList.length ? 'bg-warning/10' : 'bg-surface-2')}>
                <div
                  className={cx(
                    'font-display text-subtitle font-semibold tabular-nums',
                    markedList.length ? 'text-warning' : 'text-text',
                  )}
                >
                  {markedList.length}
                </div>
                <div className="text-caption">đánh dấu</div>
              </div>
            </div>
            {unanswered.length > 0 ? (
              <p>
                Câu chưa trả lời ({nums(unanswered.map((j) => j + 1))}) sẽ bị tính là sai.
                {markedList.length > 0 && ` Câu đang đánh dấu: ${nums(markedList.map((j) => j + 1))}.`}
              </p>
            ) : (
              <p>
                Bạn đã trả lời hết các câu.
                {markedList.length > 0 && ` Còn ${markedList.length} câu đang đánh dấu xem lại.`}
              </p>
            )}
            <p>Sau khi nộp, bài làm được lưu vĩnh viễn và không sửa được. Còn {fmt(left)}.</p>
          </div>
        }
        confirmLabel="Nộp bài"
        onConfirm={() => {
          setConfirm(null)
          void save(i, sel, marked[i] ?? false).then(submit)
        }}
        onCancel={() => setConfirm(null)}
      />
    </FocusLayout>
  )
}
